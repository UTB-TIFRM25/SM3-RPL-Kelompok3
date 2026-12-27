import io
import json
import threading
import time
from urllib.parse import parse_qs, urlsplit

import pytest

from app import areas
from app.areas import (
    AreaNotFound,
    AreaUnavailable,
    NominatimAreas,
    format_area,
    place_suggestions,
    suggest_places,
)
from tests.test_moderation import (  # noqa: F401
    anyio_backend,
    owner_client,
    owner_environment,
)


@pytest.mark.parametrize(
    ("address", "expected"),
    [
        (
            {
                "road": "Jalan Ir. H. Djuanda",
                "neighbourhood": "Simpang",
                "suburb": "Lebak Gede",
                "district": "Coblong",
                "city": "Kota Bandung",
            },
            "Lebak Gede, Coblong, Kota Bandung",
        ),
        (
            {"village": "Pondok Cina", "city_district": "Beji", "city": "Depok"},
            "Pondok Cina, Beji, Depok",
        ),
        (
            {"suburb": "Tembalang", "district": "Tembalang", "city": "Kota Semarang"},
            "Tembalang, Kota Semarang",
        ),
        (
            {"village": "Sukapura", "town": "Dayeuhkolot", "county": "Kabupaten Bandung"},
            "Sukapura, Dayeuhkolot, Kabupaten Bandung",
        ),
    ],
)
def test_area_goes_from_small_to_large(address, expected) -> None:
    assert format_area(address | {"country_code": "id"}) == expected


@pytest.mark.parametrize(
    "address", [{}, {"country_code": "id"}, {"country_code": "my", "city": "Johor Bahru"}]
)
def test_points_without_an_indonesian_area_are_refused(address) -> None:
    with pytest.raises(AreaNotFound):
        format_area(address)


def test_requests_are_paced_cached_and_identified(monkeypatch) -> None:
    calls = []

    def fake_urlopen(request, timeout):
        calls.append((time.monotonic(), request))
        body = {"address": {"suburb": f"S{len(calls)}", "country_code": "id"}}
        return io.BytesIO(json.dumps(body).encode())

    monkeypatch.setattr(areas, "urlopen", fake_urlopen)
    monkeypatch.setenv("NOMINATIM_URL", "https://maps.example/")
    lookup = NominatimAreas(interval=0.1)
    points = [(-6.9, 107.6), (-6.9, 107.6), (-6.90001, 107.6), (-6.91, 107.6), (-6.92, 107.6)]
    threads = [threading.Thread(target=lookup, args=point) for point in points]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    assert len(calls) == 3
    times = [moment for moment, _request in calls]
    assert all(later - earlier >= 0.1 for earlier, later in zip(times, times[1:], strict=False))
    url = urlsplit(calls[0][1].full_url)
    assert (url.netloc, url.path) == ("maps.example", "/reverse")
    assert parse_qs(url.query)["accept-language"] == ["id"]
    assert calls[0][1].get_header("User-agent") == "Kostara/1.0"


@pytest.mark.parametrize("answer", [TimeoutError(), io.BytesIO(b"<html>"), io.BytesIO(b"[]")])
def test_a_broken_service_is_reported_and_tried_again(monkeypatch, answer) -> None:
    def fake_urlopen(request, timeout):
        if isinstance(answer, Exception):
            raise answer
        return answer

    monkeypatch.setattr(areas, "urlopen", fake_urlopen)
    lookup = NominatimAreas(interval=0)
    with pytest.raises(AreaUnavailable):
        lookup(-6.9, 107.6)
    good = io.BytesIO(b'{"address": {"suburb": "Dago", "country_code": "id"}}')
    monkeypatch.setattr(areas, "urlopen", lambda request, timeout: good)
    assert lookup(-6.9, 107.6) == "Dago"


def feature(name, value, lat, lng, **details) -> dict:
    properties = {"name": name, "osm_key": "place", "osm_value": value, "countrycode": "ID"}
    return {"properties": properties | details, "geometry": {"coordinates": [lng, lat]}}


def test_suggestions_keep_distinct_indonesian_areas() -> None:
    bandung = {"city": "Bandung", "state": "Jawa Barat"}
    boundary = {"osm_key": "boundary", "city": "Bandung"}
    places = place_suggestions(
        [
            feature("Dago", "suburb", -6.875, 107.616, **bandung),
            feature("Dago", "administrative", -6.88, 107.62, **boundary),
            feature("Dago", "village", -6.406, 106.586, county="Kab Bogor", state="Jawa Barat"),
            feature("Dago Hilir", "hamlet", -6.39, 106.58),
            feature("RW 11 Dago", "administrative", -6.87, 107.61),
            feature("Dago Residence", "residential", -6.87, 107.61, osm_key="landuse"),
            feature("Dagang", "town", 3.1, 101.6, countrycode="MY"),
            feature("Bandung", "city", -6.9, 107.6, county="Lengkong", state="Jawa Barat"),
        ]
    )
    assert [(place["name"], place["detail"]) for place in places] == [
        ("Dago", "Bandung, Jawa Barat"),
        ("Dago", "Kab Bogor, Jawa Barat"),
        ("Bandung", "Jawa Barat"),
    ]
    assert (places[0]["lat"], places[0]["lng"]) == (-6.875, 107.616)


@pytest.mark.anyio
async def test_area_suggestions_endpoint(monkeypatch, owner_client) -> None:  # noqa: F811
    suggest_places.cache_clear()
    calls = []

    def fake_urlopen(request, timeout):
        calls.append(request.full_url)
        if "mati" in request.full_url:
            raise TimeoutError
        body = {"features": [feature("Dago", "suburb", -6.875, 107.616, city="Bandung")]}
        return io.BytesIO(json.dumps(body).encode())

    monkeypatch.setattr(areas, "urlopen", fake_urlopen)
    expected = {"name": "Dago", "detail": "Bandung", "lat": -6.875, "lng": 107.616}
    for text in ("dago", " DAGO "):
        found = await owner_client.get("/areas", params={"q": text})
        assert found.json() == {"data": [expected]}
    assert len(calls) == 1
    assert (await owner_client.get("/areas", params={"q": "da"})).status_code == 422
    assert (await owner_client.get("/areas", params={"q": "mati"})).status_code == 503
    codes = [
        (await owner_client.get("/areas", params={"q": "dago"})).status_code for _ in range(118)
    ]
    assert codes == [200] * 117 + [429]
    suggest_places.cache_clear()

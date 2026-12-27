import io
import json
import threading
import time
from urllib.parse import parse_qs, urlsplit

import pytest

from app import areas
from app.areas import AreaNotFound, AreaUnavailable, NominatimAreas, format_area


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

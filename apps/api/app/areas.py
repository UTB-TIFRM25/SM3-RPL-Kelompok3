"""Turn a map point into an area name with Nominatim, and typed text into places with Photon.

The public Nominatim server allows one request per second for the whole application and asks for
caching and an identifying User-Agent: https://operations.osmfoundation.org/policies/nominatim/
It forbids suggestions while typing. Photon is made for those: https://photon.komoot.io/
"""

import json
import os
import threading
import time
from collections import OrderedDict
from functools import lru_cache
from http.client import HTTPException as HTTPProtocolError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

DEFAULT_NOMINATIM_URL = "https://nominatim.openstreetmap.org"
DEFAULT_PHOTON_URL = "https://photon.komoot.io"
# From small to large. Cities and regencies in Indonesia fill different subsets of these.
AREA_KEYS = (
    "suburb",
    "village",
    "town",
    "municipality",
    "district",
    "city_district",
    "city",
    "county",
)


class AreaNotFound(Exception):
    pass


class AreaUnavailable(Exception):
    pass


def get_json(url: str, timeout: float) -> dict:
    user_agent = os.getenv("NOMINATIM_USER_AGENT") or "Kostara/1.0"
    try:
        with urlopen(Request(url, headers={"User-Agent": user_agent}), timeout=timeout) as response:
            answer = json.load(response)
    except (OSError, HTTPProtocolError, ValueError):
        raise AreaUnavailable from None
    if not isinstance(answer, dict):
        raise AreaUnavailable
    return answer


def format_area(address: dict[str, str]) -> str:
    if address.get("country_code") != "id":
        raise AreaNotFound
    names = dict.fromkeys(address[key] for key in AREA_KEYS if address.get(key))
    if not names:
        raise AreaNotFound
    return ", ".join(names)[:120]


class NominatimAreas:
    """shortcut: the pace is kept per process, share it if the API ever runs several workers."""

    def __init__(self, interval: float = 1.0) -> None:
        self.url = os.getenv("NOMINATIM_URL") or DEFAULT_NOMINATIM_URL
        self.interval = interval
        self._lock = threading.Lock()
        self._next_request = 0.0
        self._cache: OrderedDict[tuple[float, float], str] = OrderedDict()

    def __call__(self, latitude: float, longitude: float) -> str:
        point = (round(latitude, 4), round(longitude, 4))  # About 11 m.
        if area := self._cache.get(point):
            return area
        if not self._lock.acquire(timeout=5):
            raise AreaUnavailable
        try:
            if area := self._cache.get(point):
                return area
            time.sleep(max(0.0, self._next_request - time.monotonic()))
            try:
                address = self._fetch(point)
            finally:
                self._next_request = time.monotonic() + self.interval
            area = self._cache[point] = format_area(address)
            if len(self._cache) > 1000:
                self._cache.popitem(last=False)
            return area
        finally:
            self._lock.release()

    def _fetch(self, point: tuple[float, float]) -> dict[str, str]:
        query = urlencode(
            {
                "format": "jsonv2",
                "lat": point[0],
                "lon": point[1],
                "zoom": 16,
                "accept-language": "id",
            }
        )
        return get_json(f"{self.url.rstrip('/')}/reverse?{query}", timeout=5).get("address", {})


def place_suggestions(features: list[dict]) -> list[dict[str, object]]:
    places: list[dict[str, object]] = []
    for feature in features:
        details = feature["properties"]
        lng, lat = feature["geometry"]["coordinates"]
        name = details.get("name")
        is_area = details.get("osm_key") == "place" or details.get("osm_value") == "administrative"
        # Hamlets and neighbourhood units (RW) repeat the name of the area around them.
        if (
            not name
            or not is_area
            or details.get("osm_value") == "hamlet"
            or name.upper().startswith(("RW ", "RT "))
            or details.get("countrycode") != "ID"
        ):
            continue
        # The same area is often stored as both a point and a boundary.
        if any(
            place["name"] == name and abs(place["lat"] - lat) + abs(place["lng"] - lng) < 0.05
            for place in places
        ):
            continue
        city = details.get("city") or details.get("county")
        region = (None if details.get("osm_value") == "city" else city, details.get("state"))
        detail = ", ".join(dict.fromkeys(part for part in region if part and part != name))
        places.append({"name": name, "detail": detail, "lat": lat, "lng": lng})
    return places[:5]


@lru_cache(maxsize=1000)
def suggest_places(text: str) -> list[dict[str, object]]:
    query = urlencode(
        {
            "q": text,
            "limit": 15,
            "bbox": "94.9,-11.1,141.1,6.1",  # Indonesia
            "layer": ["locality", "district", "city", "county"],
        },
        doseq=True,
    )
    url = os.getenv("PHOTON_URL") or DEFAULT_PHOTON_URL
    answer = get_json(f"{url.rstrip('/')}/api/?{query}", timeout=3)
    try:
        return place_suggestions(answer["features"])
    except (KeyError, TypeError, ValueError):
        raise AreaUnavailable from None

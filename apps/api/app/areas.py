"""Turn a map point into an area name with Nominatim.

The public server allows one request per second for the whole application and asks for caching
and an identifying User-Agent: https://operations.osmfoundation.org/policies/nominatim/
"""

import json
import os
import threading
import time
from collections import OrderedDict
from http.client import HTTPException as HTTPProtocolError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

DEFAULT_NOMINATIM_URL = "https://nominatim.openstreetmap.org"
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
        self.user_agent = os.getenv("NOMINATIM_USER_AGENT") or "Kostara/1.0"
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
        request = Request(
            f"{self.url.rstrip('/')}/reverse?{query}", headers={"User-Agent": self.user_agent}
        )
        try:
            with urlopen(request, timeout=5) as response:
                return json.load(response).get("address", {})
        except (OSError, HTTPProtocolError, ValueError, AttributeError):
            raise AreaUnavailable from None

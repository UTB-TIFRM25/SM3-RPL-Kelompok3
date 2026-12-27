# ruff: noqa: F401, F811
import pytest
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.db.models import AuditEvent, Property
from tests.test_moderation import (
    anyio_backend,
    clients,
    owner_client,
    owner_environment,
    submitted_listing,
    version_of,
)
from tests.test_owner_listings import fake_area, property_payload

pytestmark = pytest.mark.anyio
EXACT = (-6.88512, 107.61378)
APPROXIMATE = {"lat": -6.885, "lng": 107.615, "is_exact": False}
NEARBY = {"lat": -6.885, "lng": 107.615}


async def approve(admin, property_id: int):
    return await admin.post(
        f"/admin/properties/{property_id}/approve",
        json={"version": await version_of(admin, property_id)},
    )


async def test_exact_location_is_only_sent_to_signed_in_users(clients) -> None:
    owner, admin = clients
    property_id = await submitted_listing(owner)
    approved = (await approve(admin, property_id)).json()
    assert (approved["latitude"], approved["longitude"]) == EXACT

    url = f"/properties/{property_id}"
    assert (await admin.get(url)).json()["location"] == {
        "lat": EXACT[0],
        "lng": EXACT[1],
        "is_exact": True,
    }
    signed_in_search = (await admin.get("/properties", params=NEARBY)).json()
    admin.cookies.clear()
    anonymous = await admin.get(url)
    assert anonymous.json()["location"] == APPROXIMATE
    search = await admin.get("/properties", params=NEARBY)
    assert search.json() == signed_in_search
    # Measured from the approximate location: the exact one is 135 m away.
    assert search.json()["data"][0]["distance_km"] == 0
    for text in (anonymous.text, search.text):
        assert "6.88512" not in text and "107.61378" not in text


async def test_radius_filter_and_nearest_order(clients, owner_environment) -> None:
    _owner, admin = clients
    points = {
        "Jauh": (-6.885, 107.67),  # 6.1 km
        "Dekat": (-6.895, 107.615),  # 1.1 km
        "Sedang": (-6.885, 107.635),  # 2.2 km
        "Tanpa titik": (None, None),
    }
    with Session(owner_environment[0]) as session:
        for name, (latitude, longitude) in points.items():
            session.add(
                Property(
                    name=name,
                    description="Kos",
                    area="Dago" if name != "Sedang" else "Cicaheum",
                    price_amount=1,
                    status="approved",
                    latitude=latitude,
                    longitude=longitude,
                )
            )
        session.commit()

    async def names(**params) -> list[str]:
        response = await admin.get("/properties", params=NEARBY | {"sort": "distance"} | params)
        assert response.status_code == 200
        body = response.json()
        assert body["pagination"]["total"] == len(body["data"])
        return [item["name"] for item in body["data"]]

    assert await names(radius_km=1) == []
    assert await names(radius_km=3) == ["Dekat", "Sedang"]
    assert await names(radius_km=10) == ["Dekat", "Sedang", "Jauh"]
    assert await names(radius_km=10, area="Dago") == ["Dekat", "Jauh"]
    assert await names() == ["Dekat", "Sedang", "Jauh", "Tanpa titik"]

    listing = (await admin.get("/properties", params=NEARBY | {"radius_km": 3})).json()["data"]
    assert {item["name"]: item["distance_km"] for item in listing} == {"Dekat": 1.1, "Sedang": 2.2}
    everything = (await admin.get("/properties")).json()["data"]
    assert len(everything) == 4 and all(item["distance_km"] is None for item in everything)


@pytest.mark.parametrize(
    "params",
    [
        {"lat": -6.9},
        {"lng": 107.6},
        {"radius_km": 3},
        {"sort": "distance"},
        NEARBY | {"radius_km": 2},
        NEARBY | {"radius_km": 10000},
        {"lat": 91, "lng": 107.6},
        {"lat": "nan", "lng": 107.6},
        {"lat": -6.9, "lng": "inf"},
    ],
)
async def test_invalid_distance_search_is_rejected(clients, params) -> None:
    assert (await clients[1].get("/properties", params=params)).status_code == 422


async def test_area_follows_the_point_and_cannot_be_typed(clients, owner_environment) -> None:
    owner, admin = clients
    for bad in ({"longitude": None}, {"latitude": -96}, {"latitude": 6.9}):
        refused = await owner.post("/owner/properties", json=property_payload() | bad)
        assert refused.status_code == 422
    unavailable = property_payload() | {"longitude": 100}
    assert (await owner.post("/owner/properties", json=unavailable)).status_code == 503
    assert (await owner.get("/owner/properties")).json() == []

    typed = property_payload() | {"area": "Ketikan"}
    created = (await owner.post("/owner/properties", json=typed)).json()
    assert created["area"] == "Lebak Gede, Coblong"
    url = f"/owner/properties/{created['id']}"
    assert (await owner.patch(url, json={"area": "Ketikan"})).json()["area"] == created["area"]

    room = {"room_type_id": created["room_types"][0]["id"], "label": "A1"}
    assert (await owner.post(f"{url}/rooms", json=room)).status_code == 201
    assert (await owner.post(f"{url}/submit-review")).status_code == 200
    assert (await approve(admin, created["id"])).status_code == 200
    # Saving other fields together with the same point must not look the area up again.
    owner_environment[1].state.area_lookup = None
    same_point = {"latitude": EXACT[0], "longitude": EXACT[1], "name": created["name"]}
    assert (await owner.patch(url, json=same_point)).json()["status"] == "approved"
    owner_environment[1].state.area_lookup = fake_area

    for refused_point in ({"latitude": None, "longitude": None}, {"latitude": 6.9}):
        assert (await owner.patch(url, json=refused_point)).status_code == 422
    assert (await owner.patch(url, json={"longitude": 100})).status_code == 503
    unchanged = (await owner.get(url)).json()
    assert (unchanged["status"], unchanged["area"]) == ("approved", created["area"])

    moved = (await owner.patch(url, json={"latitude": -6.91})).json()
    assert (moved["status"], moved["area"]) == ("pending_review", "Area -6.91")
    with Session(owner_environment[0]) as session:
        event = session.scalars(select(AuditEvent).order_by(AuditEvent.id.desc())).first()
        assert event.changed_fields == ["area", "latitude"]


async def test_area_lookup_is_for_owners_and_limited(clients) -> None:
    owner, admin = clients
    point = {"lat": EXACT[0], "lng": EXACT[1]}
    assert (await admin.get("/owner/area", params=point)).status_code == 403
    found = await owner.get("/owner/area", params=point)
    assert found.json() == {"area": "Lebak Gede, Coblong"}
    assert (await owner.get("/owner/area", params=point | {"lat": 6.9})).status_code == 422
    assert (await owner.get("/owner/area", params=point | {"lng": 100})).status_code == 503
    codes = [(await owner.get("/owner/area", params=point)).status_code for _ in range(28)]
    assert codes == [200] * 27 + [429]


async def test_old_listing_without_location_stays_public(clients, owner_environment) -> None:
    owner, admin = clients
    property_id = await submitted_listing(owner)
    assert (await approve(admin, property_id)).status_code == 200
    with Session(owner_environment[0]) as session:
        session.execute(update(Property).values(latitude=None, longitude=None))
        session.commit()

    assert (await admin.get(f"/properties/{property_id}")).json()["location"] is None
    assert len((await admin.get("/properties")).json()["data"]) == 1

    url = f"/owner/properties/{property_id}"
    room_type = (await owner.get(url)).json()["room_types"][0]
    room = {"room_type_id": room_type["id"], "label": "A2"}
    assert (await owner.post(f"{url}/rooms", json=room)).status_code == 201
    assert (await owner.get(url)).json()["status"] == "approved"

    edited = await owner.patch(url, json={"name": "Nama baru"})
    assert edited.json()["status"] == "pending_review"
    refused = await approve(admin, property_id)
    assert refused.status_code == 422 and "map location" in refused.json()["detail"]
    assert (await owner.patch(url, json={"latitude": -6.9})).status_code == 422
    pinned = await owner.patch(url, json={"latitude": -6.9, "longitude": 107.6})
    assert pinned.json()["area"] == "Area -6.9"
    assert (await approve(admin, property_id)).status_code == 200

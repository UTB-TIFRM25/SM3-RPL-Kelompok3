import pytest
from pydantic import ValidationError

from app.schemas import PropertyUpdate
from tests.test_moderation import (  # noqa: F401
    anyio_backend,
    clients,
    owner_client,
    owner_environment,
    submitted_listing,
    version_of,
)
from tests.test_owner_listings import property_payload


@pytest.mark.parametrize(
    "value", ["081234567890", "0812-3456-7890", "+62 812 3456 7890", "6281234567890"]
)
def test_phone_formats_are_normalized(value) -> None:
    assert PropertyUpdate(contact_phone=value).contact_phone == "6281234567890"


@pytest.mark.parametrize(
    "value", ["0221234567", "0812", "+14155550123", "08123abc4567", "٠٨١٢٣٤٥٦٧٨٩٠"]
)
def test_invalid_phone_is_rejected(value) -> None:
    with pytest.raises(ValidationError):
        PropertyUpdate(contact_phone=value)


@pytest.mark.anyio
async def test_contact_is_only_sent_to_signed_in_users(clients) -> None:  # noqa: F811
    owner, admin = clients
    property_id = await submitted_listing(owner)
    approved = await admin.post(
        f"/admin/properties/{property_id}/approve",
        json={"version": await version_of(admin, property_id)},
    )
    assert approved.json()["contact_phone"] == "6281234567890"

    signed_in = (await admin.get(f"/properties/{property_id}")).json()
    assert signed_in["contact_phone"] == "6281234567890"
    admin.cookies.clear()
    anonymous = await admin.get(f"/properties/{property_id}")
    assert anonymous.json()["contact_phone"] is None
    assert anonymous.json()["has_contact"] is True
    assert "6281234567890" not in anonymous.text + (await admin.get("/properties")).text

    url = f"/owner/properties/{property_id}"
    assert (await owner.patch(url, json={"contact_phone": ""})).status_code == 422
    changed = await owner.patch(url, json={"contact_phone": "085700001111"})
    assert (changed.json()["contact_phone"], changed.json()["status"]) == (
        "6285700001111",
        "pending_review",
    )


@pytest.mark.anyio
async def test_listing_without_contact_cannot_be_submitted(clients) -> None:  # noqa: F811
    owner, _admin = clients
    payload = property_payload() | {"contact_phone": None}
    created = (await owner.post("/owner/properties", json=payload)).json()
    url = f"/owner/properties/{created['id']}"
    room = {"room_type_id": created["room_types"][0]["id"], "label": "A1"}
    assert (await owner.post(f"{url}/rooms", json=room)).status_code == 201
    refused = await owner.post(f"{url}/submit-review")
    assert refused.status_code == 422
    assert "WhatsApp" in refused.json()["detail"]
    assert (await owner.patch(url, json={"contact_phone": "081234567890"})).status_code == 200
    assert (await owner.post(f"{url}/submit-review")).status_code == 200

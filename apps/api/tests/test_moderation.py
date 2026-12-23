import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.db.models import ModerationEvent, User
from tests.test_owner_listings import (  # noqa: F401
    login,
    owner_client,
    owner_environment,
    property_payload,
    valid_png,
)

pytestmark = pytest.mark.anyio


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
async def clients(owner_environment, owner_client):  # noqa: F811
    """Yield (owner, admin) clients that send their own CSRF token."""
    engine, app, _storage = owner_environment
    with Session(engine) as session:
        session.add(
            User(
                name="Admin",
                email="admin@example.com",
                password_hash=hash_password("valid-password-123"),
                role="admin",
                status="active",
            )
        )
        session.commit()
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
        headers={"Origin": "http://test"},
    ) as admin:
        owner_client.headers["X-CSRF-Token"] = await login(owner_client, "owner-a@example.com")
        admin.headers["X-CSRF-Token"] = await login(admin, "admin@example.com")
        yield owner_client, admin


async def submitted_listing(owner: httpx.AsyncClient) -> int:
    created = (await owner.post("/owner/properties", json=property_payload())).json()
    room = await owner.post(
        f"/owner/properties/{created['id']}/rooms",
        json={"room_type_id": created["room_types"][0]["id"], "label": "A1"},
    )
    assert room.status_code == 201
    submitted = await owner.post(f"/owner/properties/{created['id']}/submit-review")
    assert submitted.status_code == 200
    return created["id"]


async def version_of(admin: httpx.AsyncClient, property_id: int) -> int:
    return (await admin.get(f"/admin/properties/{property_id}")).json()["version"]


async def test_moderation_requires_admin_and_csrf(clients) -> None:
    owner, admin = clients
    property_id = await submitted_listing(owner)
    base = f"/admin/properties/{property_id}"
    body = {"version": await version_of(admin, property_id), "reason": "Alasan"}

    assert (await owner.get("/admin/properties")).status_code == 403
    assert (await owner.get(base)).status_code == 403
    for action in ("approve", "reject", "request-revision"):
        assert (await owner.post(f"{base}/{action}", json=body)).status_code == 403
        no_token = await admin.post(f"{base}/{action}", json=body, headers={"X-CSRF-Token": ""})
        assert no_token.status_code == 403

    owner.cookies.clear()
    assert (await owner.get("/admin/properties")).status_code == 401
    assert (await owner.get(base)).status_code == 401
    assert (await admin.get(base)).json()["status"] == "pending_review"


async def test_approve_publishes_and_take_down_hides_with_history(
    clients,
    owner_environment,  # noqa: F811
) -> None:
    owner, admin = clients
    property_id = await submitted_listing(owner)
    photo = await owner.post(
        f"/owner/properties/{property_id}/photos",
        content=valid_png(),
        headers={
            "Content-Type": "image/png",
            "X-Photo-Filename": "a.png",
            "X-Photo-Alt": "Kamar",
        },
    )
    assert photo.status_code == 201
    base = f"/admin/properties/{property_id}"

    queue = (await admin.get("/admin/properties")).json()
    assert queue["pagination"]["total"] == 1
    assert queue["data"][0]["owner_name"] == "Owner A"
    detail = (await admin.get(base)).json()
    assert detail["owner"] == {"name": "Owner A", "email": "owner-a@example.com"}
    assert detail["photos"][0]["url"].startswith("https://private.example/")
    assert (await owner.get(f"/properties/{property_id}")).status_code == 404

    approved = await admin.post(f"{base}/approve", json={"version": detail["version"]})
    assert approved.status_code == 200
    assert (await owner.get(f"/properties/{property_id}")).status_code == 200
    assert (await admin.get("/admin/properties")).json()["data"] == []
    listed = (await admin.get("/admin/properties", params={"status": "approved"})).json()
    assert [item["id"] for item in listed["data"]] == [property_id]

    taken_down = await admin.post(
        f"{base}/request-revision",
        json={"version": approved.json()["version"], "reason": "  Harga tidak sesuai  "},
    )
    assert taken_down.status_code == 200
    assert (await owner.get(f"/properties/{property_id}")).status_code == 404

    owner_view = (await owner.get(f"/owner/properties/{property_id}")).json()
    assert owner_view["status"] == "needs_revision"
    assert [
        (event["action"], event["from_status"], event["to_status"], event["reason"])
        for event in owner_view["moderation_history"]
    ] == [
        ("request_revision", "approved", "needs_revision", "Harga tidak sesuai"),
        ("approve", "pending_review", "approved", None),
    ]
    assert all("actor_name" not in event for event in owner_view["moderation_history"])
    assert (await admin.get(base)).json()["moderation_history"][0]["actor_name"] == "Admin"

    engine, _app, _storage = owner_environment
    with Session(engine) as session:
        events = session.scalars(select(ModerationEvent)).all()
        assert len(events) == 2
        assert all(event.actor_id and event.created_at for event in events)


@pytest.mark.parametrize(
    ("action", "status"), [("reject", "rejected"), ("request-revision", "needs_revision")]
)
async def test_objection_needs_reason_and_can_be_resubmitted(clients, action, status) -> None:
    owner, admin = clients
    property_id = await submitted_listing(owner)
    url = f"/admin/properties/{property_id}/{action}"
    version = await version_of(admin, property_id)

    for reason in (None, "   ", "x" * 501):
        refused = await admin.post(url, json={"version": version, "reason": reason})
        assert refused.status_code == 422
    assert (await admin.post(url, json={"version": version})).status_code == 422

    decided = await admin.post(url, json={"version": version, "reason": "Lengkapi alamat"})
    assert decided.json()["status"] == status
    assert (await owner.get(f"/properties/{property_id}")).status_code == 404
    resubmitted = await owner.post(f"/owner/properties/{property_id}/submit-review")
    assert resubmitted.json()["status"] == "pending_review"
    assert resubmitted.json()["moderation_history"][0]["reason"] == "Lengkapi alamat"


async def test_stale_or_duplicate_decision_is_a_conflict(clients) -> None:
    owner, admin = clients
    property_id = await submitted_listing(owner)
    base = f"/admin/properties/{property_id}"
    opened = await version_of(admin, property_id)

    edited = await owner.patch(f"/owner/properties/{property_id}", json={"name": "Nama baru"})
    assert edited.json()["status"] == "pending_review"
    assert (await admin.post(f"{base}/approve", json={"version": opened})).status_code == 409

    current = await version_of(admin, property_id)
    room_id = edited.json()["room_types"][0]["rooms"][0]["id"]
    # Inventory changes do not invalidate the review.
    room = await owner.patch(
        f"/owner/properties/{property_id}/rooms/{room_id}",
        json={"availability_status": "occupied"},
    )
    assert room.status_code == 200
    assert (await admin.post(f"{base}/approve", json={"version": current})).status_code == 200
    assert (await admin.post(f"{base}/approve", json={"version": current})).status_code == 409
    rejected = await admin.post(f"{base}/reject", json={"version": current, "reason": "Terlambat"})
    assert rejected.status_code == 409
    assert len((await admin.get(base)).json()["moderation_history"]) == 1


async def test_incomplete_listing_cannot_be_approved_and_drafts_stay_private(clients) -> None:
    owner, admin = clients
    property_id = await submitted_listing(owner)
    listing = (await owner.get(f"/owner/properties/{property_id}")).json()
    await owner.patch(
        f"/owner/properties/{property_id}/rooms/{listing['room_types'][0]['rooms'][0]['id']}",
        json={"availability_status": "retired"},
    )
    refused = await admin.post(
        f"/admin/properties/{property_id}/approve",
        json={"version": await version_of(admin, property_id)},
    )
    assert refused.status_code == 422

    draft = (await owner.post("/owner/properties", json=property_payload("Draft"))).json()
    assert (await admin.get(f"/admin/properties/{draft['id']}")).status_code == 404
    draft_list = await admin.get("/admin/properties", params={"status": "draft"})
    assert draft_list.status_code == 422

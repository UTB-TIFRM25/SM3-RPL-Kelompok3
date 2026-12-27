import io
import struct
import threading
import zlib
from collections.abc import AsyncIterator
from unittest.mock import Mock

import httpx
import pytest
from PIL import Image
from sqlalchemy import create_engine, select
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.areas import AreaNotFound, AreaUnavailable
from app.auth import _RATE_BUCKETS, hash_password
from app.db.base import Base
from app.db.models import AuditEvent, AuthSession, Facility, Property, PropertyPhoto, User
from app.main import create_app
from app.photo_validation import MAX_PHOTO_BYTES, InvalidPhoto, validate_photo
from app.storage import B2PhotoStorage


class MemoryStorage:
    def __init__(self) -> None:
        self.objects: dict[str, tuple[bytes, str]] = {}
        self.fail_put = False
        self.fail_delete = False

    def put(self, key: str, content: bytes, content_type: str) -> None:
        if self.fail_put:
            raise RuntimeError("unavailable")
        self.objects[key] = (content, content_type)

    def delete(self, key: str) -> None:
        if self.fail_delete:
            raise RuntimeError("unavailable")
        self.objects.pop(key, None)

    def read_url(self, key: str) -> str:
        return f"https://private.example/{key}?temporary=1"


def fake_area(latitude: float, longitude: float) -> str:
    if latitude > 0:
        raise AreaNotFound
    if longitude == 100:
        raise AreaUnavailable
    return "Lebak Gede, Coblong" if latitude == -6.88512 else f"Area {latitude}"


@pytest.fixture
def owner_environment(monkeypatch) -> tuple[object, object, MemoryStorage]:
    _RATE_BUCKETS.clear()
    monkeypatch.setenv("KOSTARA_ENV", "development")
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        session.add_all([Facility(id=1, name="Wi-Fi"), Facility(id=2, name="Parkir")])
        session.add_all(
            [
                User(
                    name="Owner A",
                    email="owner-a@example.com",
                    password_hash=hash_password("valid-password-123"),
                    role="owner",
                    status="active",
                ),
                User(
                    name="Owner B",
                    email="owner-b@example.com",
                    password_hash=hash_password("valid-password-123"),
                    role="owner",
                    status="active",
                ),
            ]
        )
        session.commit()
    storage = MemoryStorage()
    return engine, create_app(engine, storage, fake_area), storage


@pytest.fixture
async def owner_client(owner_environment) -> AsyncIterator[httpx.AsyncClient]:
    _engine, app, _storage = owner_environment
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
        headers={"Origin": "http://test"},
    ) as client:
        yield client


async def login(client: httpx.AsyncClient, email: str) -> str:
    response = await client.post(
        "/auth/login",
        json={"email": email, "password": "valid-password-123"},
    )
    assert response.status_code == 200
    return response.json()["csrf_token"]


def property_payload(name: str = "Rumah A") -> dict[str, object]:
    return {
        "name": name,
        "description": "Hunian dekat kampus",
        "address_text": "Jalan privat 12, Bandung",
        "contact_phone": "0812-3456-7890",
        "latitude": -6.88512,
        "longitude": 107.61378,
        "price_period": "month",
        "room_types": [{"name": "Standard", "price_amount": 1250000}],
        "facility_ids": [1],
    }


def valid_png() -> bytes:
    output = io.BytesIO()
    Image.new("RGB", (4, 3), color="green").save(output, format="PNG")
    return output.getvalue()


def valid_png_at_size(size: int) -> bytes:
    png = valid_png()
    chunk_type = b"npAD"
    payload = b"x" * (size - len(png) - 12)
    chunk = (
        struct.pack(">I", len(payload))
        + chunk_type
        + payload
        + struct.pack(">I", zlib.crc32(chunk_type + payload) & 0xFFFFFFFF)
    )
    return png[:-12] + chunk + png[-12:]


@pytest.mark.parametrize(
    ("image_format", "content_type", "filename"),
    [
        ("JPEG", "image/jpeg", "room.jpg"),
        ("PNG", "image/png", "room.png"),
        ("WEBP", "image/webp", "room.webp"),
    ],
)
def test_photo_validation_decodes_supported_formats(image_format, content_type, filename) -> None:
    output = io.BytesIO()
    Image.new("RGB", (4, 3), color="green").save(output, format=image_format)
    assert validate_photo(output.getvalue(), content_type, filename) == content_type


def test_photo_validation_rejects_mime_content_mismatch() -> None:
    with pytest.raises(InvalidPhoto, match="content does not match"):
        validate_photo(valid_png(), "image/jpeg", "room.jpg")


@pytest.mark.anyio
async def test_photo_upload_accepts_valid_png_at_max_size(owner_client, owner_environment) -> None:
    _engine, _app, storage = owner_environment
    content = valid_png_at_size(MAX_PHOTO_BYTES)
    assert len(content) == MAX_PHOTO_BYTES
    assert validate_photo(content, "image/png", "room.png") == "image/png"

    csrf = await login(owner_client, "owner-a@example.com")
    headers = {"X-CSRF-Token": csrf}
    created = await owner_client.post("/owner/properties", json=property_payload(), headers=headers)
    uploaded = await owner_client.post(
        f"/owner/properties/{created.json()['id']}/photos",
        content=content,
        headers={
            **headers,
            "Content-Type": "image/png",
            "X-Photo-Filename": "room.png",
        },
    )

    assert uploaded.status_code == 201
    assert next(iter(storage.objects.values())) == (content, "image/png")


@pytest.mark.anyio
async def test_owner_crud_is_scoped_and_inventory_does_not_trigger_review(
    owner_client, owner_environment
) -> None:
    engine, _app, _storage = owner_environment
    csrf = await login(owner_client, "owner-a@example.com")
    headers = {"X-CSRF-Token": csrf}
    invalid_name = await owner_client.post(
        "/owner/properties",
        json={**property_payload(), "name": " "},
        headers=headers,
    )
    empty_types = await owner_client.post(
        "/owner/properties",
        json={**property_payload(), "room_types": []},
        headers=headers,
    )
    negative_price = await owner_client.post(
        "/owner/properties",
        json={
            **property_payload(),
            "room_types": [{"name": "Standard", "price_amount": -1}],
        },
        headers=headers,
    )
    assert invalid_name.status_code == empty_types.status_code == negative_price.status_code == 422

    no_type = await owner_client.post(
        "/owner/properties", json=property_payload("No room type"), headers=headers
    )
    no_type_id = no_type.json()["id"]
    no_type_delete = await owner_client.delete(
        f"/owner/properties/{no_type_id}/room-types/{no_type.json()['room_types'][0]['id']}",
        headers=headers,
    )
    no_type_submit = await owner_client.post(
        f"/owner/properties/{no_type_id}/submit-review", headers=headers
    )
    assert no_type_delete.status_code == 204
    assert no_type_submit.status_code == 422

    created = await owner_client.post("/owner/properties", json=property_payload(), headers=headers)
    invalid_update = await owner_client.patch(
        f"/owner/properties/{created.json()['id']}",
        json={"name": " "},
        headers=headers,
    )
    assert invalid_update.status_code == 422
    assert created.status_code == 201
    property_id = created.json()["id"]
    room_type_id = created.json()["room_types"][0]["id"]

    submitted_without_room = await owner_client.post(
        f"/owner/properties/{property_id}/submit-review", headers=headers
    )
    assert submitted_without_room.status_code == 422

    room = await owner_client.post(
        f"/owner/properties/{property_id}/rooms",
        json={"room_type_id": room_type_id, "label": "A-01"},
        headers=headers,
    )
    assert room.status_code == 201
    room_id = room.json()["id"]
    submitted = await owner_client.post(
        f"/owner/properties/{property_id}/submit-review", headers=headers
    )
    assert submitted.status_code == 200
    assert submitted.json()["status"] == "pending_review"

    with Session(engine) as session:
        property_record = session.get(Property, property_id)
        assert property_record is not None
        property_record.status = "approved"
        previous_availability_time = property_record.last_availability_update_at
        session.commit()

    room_update = await owner_client.patch(
        f"/owner/properties/{property_id}/rooms/{room_id}",
        json={"availability_status": "occupied"},
        headers=headers,
    )
    assert room_update.status_code == 200
    with Session(engine) as session:
        property_record = session.get(Property, property_id)
        assert property_record is not None
        assert property_record.status == "approved"
        assert property_record.last_availability_update_at is not None
        assert property_record.last_availability_update_at >= previous_availability_time

    added_room = await owner_client.post(
        f"/owner/properties/{property_id}/rooms",
        json={"room_type_id": room_type_id, "label": "A-02"},
        headers=headers,
    )
    retired = await owner_client.patch(
        f"/owner/properties/{property_id}/rooms/{added_room.json()['id']}",
        json={"availability_status": "retired"},
        headers=headers,
    )
    assert retired.status_code == 200
    with Session(engine) as session:
        property_record = session.get(Property, property_id)
        assert property_record is not None
        assert property_record.status == "approved"
    public_detail = await owner_client.get(f"/properties/{property_id}")
    assert public_detail.json()["rooms"] == [
        {
            "name": "Standard",
            "price_amount": 1250000,
            "quantity_total": 1,
            "quantity_available": 0,
        }
    ]

    updated = await owner_client.patch(
        f"/owner/properties/{property_id}",
        json={"name": "Rumah A terbaru"},
        headers=headers,
    )
    assert updated.status_code == 200
    assert updated.json()["status"] == "pending_review"
    public_list = await owner_client.get("/properties")
    assert property_id not in {item["id"] for item in public_list.json()["data"]}
    assert (await owner_client.get(f"/properties/{property_id}")).status_code == 404

    with Session(engine) as session:
        owner_id = session.scalar(select(User.id).where(User.email == "owner-a@example.com"))
        event = session.scalar(
            select(AuditEvent)
            .where(AuditEvent.property_id == property_id)
            .order_by(AuditEvent.id.desc())
        )
        assert event is not None
        assert event.actor_id == owner_id
        assert event.property_id == property_id
        assert event.action == "property.updated"
        assert event.created_at is not None
        assert event.changed_fields == ["name"]
        assert "Rumah A terbaru" not in str(event.changed_fields)
        assert "valid-password-123" not in str(event.changed_fields)

    with Session(engine) as session:
        property_record = session.get(Property, property_id)
        assert property_record is not None
        property_record.status = "approved"
        session.commit()
    changed_type = await owner_client.patch(
        f"/owner/properties/{property_id}/room-types/{room_type_id}",
        json={"price_amount": 1350000},
        headers=headers,
    )
    assert changed_type.status_code == 200
    assert changed_type.json()["price_amount"] == 1350000
    assert changed_type.json()["id"] == room_type_id
    with Session(engine) as session:
        property_record = session.get(Property, property_id)
        assert property_record is not None
        assert property_record.status == "pending_review"
    assert (await owner_client.get(f"/properties/{property_id}")).status_code == 404

    await owner_client.post("/auth/logout", headers=headers)
    csrf_b = await login(owner_client, "owner-b@example.com")
    property_b_headers = {"X-CSRF-Token": csrf_b}
    cross_property = await owner_client.get(f"/owner/properties/{property_id}")
    cross_update = await owner_client.patch(
        f"/owner/properties/{property_id}",
        json={"name": "Tidak boleh"},
        headers=property_b_headers,
    )
    cross_room = await owner_client.patch(
        f"/owner/properties/{property_id}/rooms/{room_id}",
        json={"label": "B-01"},
        headers=property_b_headers,
    )
    cross_type = await owner_client.patch(
        f"/owner/properties/{property_id}/room-types/{room_type_id}",
        json={"price_amount": 1},
        headers=property_b_headers,
    )
    assert [
        cross_property.status_code,
        cross_update.status_code,
        cross_room.status_code,
        cross_type.status_code,
    ] == [404, 404, 404, 404]


@pytest.mark.anyio
async def test_owner_facilities_are_required_for_review_and_trigger_re_review(
    owner_client, owner_environment
) -> None:
    engine, _app, _storage = owner_environment
    assert (await owner_client.get("/owner/facilities")).status_code == 401
    headers = {"X-CSRF-Token": await login(owner_client, "owner-a@example.com")}
    catalog = await owner_client.get("/owner/facilities")
    assert [item["name"] for item in catalog.json()["data"]] == ["Parkir", "Wi-Fi"]

    unknown = await owner_client.post(
        "/owner/properties", json={**property_payload(), "facility_ids": [1, 99]}, headers=headers
    )
    assert unknown.status_code == 422
    created = await owner_client.post(
        "/owner/properties", json={**property_payload(), "facility_ids": []}, headers=headers
    )
    assert created.status_code == 201
    url = f"/owner/properties/{created.json()['id']}"
    await owner_client.post(
        f"{url}/rooms",
        json={"room_type_id": created.json()["room_types"][0]["id"], "label": "A-01"},
        headers=headers,
    )
    without_facility = await owner_client.post(f"{url}/submit-review", headers=headers)
    assert without_facility.status_code == 422
    assert "facility" in without_facility.json()["detail"]

    for invalid in (None, [99]):
        response = await owner_client.patch(url, json={"facility_ids": invalid}, headers=headers)
        assert response.status_code == 422
    selected = await owner_client.patch(url, json={"facility_ids": [2, 1, 1]}, headers=headers)
    assert [item["name"] for item in selected.json()["facilities"]] == ["Parkir", "Wi-Fi"]
    assert (await owner_client.post(f"{url}/submit-review", headers=headers)).status_code == 200

    with Session(engine) as session:
        session.get(Property, created.json()["id"]).status = "approved"
        session.commit()
    unchanged = await owner_client.patch(url, json={"facility_ids": [1, 2]}, headers=headers)
    assert unchanged.json()["status"] == "approved"
    filtered = await owner_client.get("/properties", params={"facility_ids": 2})
    assert [item["id"] for item in filtered.json()["data"]] == [created.json()["id"]]
    cleared = await owner_client.patch(
        url, json={"name": "Tidak tersimpan", "facility_ids": []}, headers=headers
    )
    assert cleared.status_code == 422
    assert (await owner_client.get(url)).json()["name"] == "Rumah A"
    changed = await owner_client.patch(url, json={"facility_ids": [1]}, headers=headers)
    assert changed.json()["status"] == "pending_review"
    with Session(engine) as session:
        event = session.scalar(select(AuditEvent).order_by(AuditEvent.id.desc()))
        assert event.changed_fields == ["facilities"]


@pytest.mark.anyio
async def test_owner_dashboard_is_active_account_scoped_and_displays_transitions(
    owner_client, owner_environment
) -> None:
    engine, _app, _storage = owner_environment
    csrf_a = await login(owner_client, "owner-a@example.com")
    headers_a = {"X-CSRF-Token": csrf_a}
    pending = await owner_client.post(
        "/owner/properties", json=property_payload("A pending"), headers=headers_a
    )
    pending_id = pending.json()["id"]
    type_id = pending.json()["room_types"][0]["id"]
    room = await owner_client.post(
        f"/owner/properties/{pending_id}/rooms",
        json={"room_type_id": type_id, "label": "A-01"},
        headers=headers_a,
    )
    submitted = await owner_client.post(
        f"/owner/properties/{pending_id}/submit-review", headers=headers_a
    )
    draft = await owner_client.post(
        "/owner/properties", json=property_payload("A draft"), headers=headers_a
    )
    assert room.status_code == 201
    assert submitted.json()["status"] == "pending_review"
    assert draft.status_code == 201
    dashboard_a = await owner_client.get("/owner/properties")
    assert dashboard_a.status_code == 200
    assert dashboard_a.headers["cache-control"] == "private, no-store"
    assert [(item["name"], item["status"]) for item in dashboard_a.json()] == [
        ("A pending", "pending_review"),
        ("A draft", "draft"),
    ]

    await owner_client.post("/auth/logout", headers=headers_a)
    csrf_b = await login(owner_client, "owner-b@example.com")
    created_b = await owner_client.post(
        "/owner/properties",
        json=property_payload("B listing"),
        headers={"X-CSRF-Token": csrf_b},
    )
    assert created_b.status_code == 201
    await owner_client.post("/auth/logout", headers={"X-CSRF-Token": csrf_b})
    await login(owner_client, "owner-a@example.com")
    dashboard_a_again = await owner_client.get("/owner/properties")
    assert {item["name"] for item in dashboard_a_again.json()} == {"A pending", "A draft"}

    with Session(engine) as session:
        owner = session.scalar(select(User).where(User.email == "owner-a@example.com"))
        assert owner is not None
        owner.status = "disabled"
        session.commit()
    inactive_dashboard = await owner_client.get("/owner/properties")
    assert inactive_dashboard.status_code == 401


@pytest.mark.anyio
async def test_nested_resources_cannot_cross_owner_property_boundaries(
    owner_client, owner_environment
) -> None:
    _engine, _app, storage = owner_environment
    csrf_a = await login(owner_client, "owner-a@example.com")
    headers_a = {"X-CSRF-Token": csrf_a}
    property_a = await owner_client.post(
        "/owner/properties", json=property_payload("Owner A"), headers=headers_a
    )
    property_a_id = property_a.json()["id"]
    type_a_id = property_a.json()["room_types"][0]["id"]
    room_a = await owner_client.post(
        f"/owner/properties/{property_a_id}/rooms",
        json={"room_type_id": type_a_id, "label": "A-01"},
        headers=headers_a,
    )
    photo_a = await owner_client.post(
        f"/owner/properties/{property_a_id}/photos",
        content=valid_png(),
        headers={
            **headers_a,
            "Content-Type": "image/png",
            "X-Photo-Filename": "room.png",
        },
    )
    assert room_a.status_code == photo_a.status_code == 201
    assert len(storage.objects) == 1

    await owner_client.post("/auth/logout", headers=headers_a)
    csrf_b = await login(owner_client, "owner-b@example.com")
    headers_b = {"X-CSRF-Token": csrf_b}
    property_b = await owner_client.post(
        "/owner/properties", json=property_payload("Owner B"), headers=headers_b
    )
    property_b_id = property_b.json()["id"]
    nested_room_type = await owner_client.patch(
        f"/owner/properties/{property_b_id}/room-types/{type_a_id}",
        json={"price_amount": 1},
        headers=headers_b,
    )
    nested_room = await owner_client.patch(
        f"/owner/properties/{property_b_id}/rooms/{room_a.json()['id']}",
        json={"label": "B-01"},
        headers=headers_b,
    )
    foreign_room_type = await owner_client.post(
        f"/owner/properties/{property_b_id}/rooms",
        json={"room_type_id": type_a_id, "label": "B-foreign"},
        headers=headers_b,
    )
    nested_photo = await owner_client.delete(
        f"/owner/properties/{property_b_id}/photos/{photo_a.json()['id']}",
        headers=headers_b,
    )
    foreign_upload = await owner_client.post(
        f"/owner/properties/{property_a_id}/photos",
        content=valid_png(),
        headers={
            **headers_b,
            "Content-Type": "image/png",
            "X-Photo-Filename": "room.png",
        },
    )
    assert [
        nested_room_type.status_code,
        nested_room.status_code,
        foreign_room_type.status_code,
        nested_photo.status_code,
        foreign_upload.status_code,
    ] == [404, 404, 404, 404, 404]
    assert len(storage.objects) == 1


@pytest.mark.anyio
async def test_photo_storage_and_failure_cleanup_run_outside_event_loop_thread(
    owner_client, owner_environment, monkeypatch
) -> None:
    _engine, _app, storage = owner_environment
    event_loop_thread = threading.get_ident()
    put_threads: list[int] = []
    delete_threads: list[int] = []
    original_put = storage.put
    original_delete = storage.delete

    def record_put(key: str, content: bytes, content_type: str) -> None:
        put_threads.append(threading.get_ident())
        original_put(key, content, content_type)

    def record_delete(key: str) -> None:
        delete_threads.append(threading.get_ident())
        original_delete(key)

    monkeypatch.setattr(storage, "put", record_put)
    monkeypatch.setattr(storage, "delete", record_delete)
    csrf = await login(owner_client, "owner-a@example.com")
    headers = {"X-CSRF-Token": csrf}
    created = await owner_client.post(
        "/owner/properties", json=property_payload(), headers=headers
    )
    original_commit = Session.commit

    def fail_photo_commit(session):
        if any(isinstance(record, PropertyPhoto) for record in session.new):
            raise RuntimeError("simulated database failure")
        return original_commit(session)

    monkeypatch.setattr(Session, "commit", fail_photo_commit)
    response = await owner_client.post(
        f"/owner/properties/{created.json()['id']}/photos",
        content=valid_png(),
        headers={
            **headers,
            "Content-Type": "image/png",
            "X-Photo-Filename": "room.png",
        },
    )

    assert response.status_code == 502
    assert put_threads and put_threads[0] != event_loop_thread
    assert delete_threads and delete_threads[0] != event_loop_thread
    assert storage.objects == {}


@pytest.mark.anyio
async def test_photo_validation_storage_failures_and_approved_read_urls(
    owner_client, owner_environment, monkeypatch, caplog
) -> None:
    engine, _app, storage = owner_environment
    locked_statements = []
    original_scalar = Session.scalar

    def capture_locked_statement(session, statement, *args, **kwargs):
        if getattr(statement, "_for_update_arg", None) is not None:
            locked_statements.append(statement)
        return original_scalar(session, statement, *args, **kwargs)

    monkeypatch.setattr(Session, "scalar", capture_locked_statement)
    csrf = await login(owner_client, "owner-a@example.com")
    headers = {"X-CSRF-Token": csrf}
    created = await owner_client.post("/owner/properties", json=property_payload(), headers=headers)
    property_id = created.json()["id"]
    photo_url = f"/owner/properties/{property_id}/photos"
    valid = valid_png()

    bad_extension = await owner_client.post(
        photo_url,
        content=valid,
        headers={
            **headers,
            "Content-Type": "image/png",
            "X-Photo-Filename": "room.jpg",
        },
    )
    invalid_content = await owner_client.post(
        photo_url,
        content=b"not an image",
        headers={
            **headers,
            "Content-Type": "image/png",
            "X-Photo-Filename": "room.png",
        },
    )
    assert bad_extension.status_code == invalid_content.status_code == 422
    oversized = await owner_client.post(
        photo_url,
        content=b"x" * (10 * 1024 * 1024 + 1),
        headers={
            **headers,
            "Content-Type": "image/png",
            "X-Photo-Filename": "room.png",
        },
    )
    assert oversized.status_code == 413
    assert storage.objects == {}

    storage.fail_put = True
    failed_upload = await owner_client.post(
        photo_url,
        content=valid,
        headers={
            **headers,
            "Content-Type": "image/png",
            "X-Photo-Filename": "room.png",
        },
    )
    assert failed_upload.status_code == 502
    assert "Photo storage upload failed (RuntimeError)" in caplog.text
    storage.fail_put = False
    assert property_id not in {
        item["id"] for item in (await owner_client.get("/properties")).json()["data"]
    }

    uploaded = await owner_client.post(
        photo_url,
        content=valid,
        headers={
            **headers,
            "Content-Type": "image/png",
            "X-Photo-Filename": "room.png",
            "X-Photo-Alt": "Kamar standar",
        },
    )
    assert uploaded.status_code == 201
    assert len(storage.objects) == 1
    assert any(
        "FOR UPDATE" in str(statement.compile(dialect=postgresql.dialect()))
        for statement in locked_statements
    )
    existing_keys = set(storage.objects)
    original_commit = Session.commit

    def fail_photo_commit(session):
        if any(isinstance(record, PropertyPhoto) for record in session.new):
            raise RuntimeError("simulated database failure")
        return original_commit(session)

    storage.fail_delete = True
    monkeypatch.setattr(Session, "commit", fail_photo_commit)
    failed_cleanup = await owner_client.post(
        photo_url,
        content=valid,
        headers={
            **headers,
            "Content-Type": "image/png",
            "X-Photo-Filename": "room.png",
        },
    )
    monkeypatch.setattr(Session, "commit", original_commit)
    assert failed_cleanup.status_code == 502
    assert "Photo upload cleanup failed (RuntimeError)" in caplog.text
    orphaned_keys = set(storage.objects) - existing_keys
    assert len(orphaned_keys) == 1
    storage.fail_delete = False
    storage.delete(orphaned_keys.pop())
    with Session(engine) as session:
        session.add_all(
            [
                PropertyPhoto(
                    property_id=property_id,
                    legacy_url=f"https://legacy.example/{index}.png",
                    alt_text="Legacy",
                    sort_order=-1 if index == 1 else index,
                )
                for index in range(1, 10)
            ]
        )
        property_record = session.get(Property, property_id)
        assert property_record is not None
        property_record.status = "approved"
        session.commit()

    over_photo_limit = await owner_client.post(
        photo_url,
        content=valid,
        headers={
            **headers,
            "Content-Type": "image/png",
            "X-Photo-Filename": "room.png",
        },
    )
    assert over_photo_limit.status_code == 422
    assert len(storage.objects) == 1
    owner_photos = (await owner_client.get(f"/owner/properties/{property_id}")).json()["photos"]
    legacy_photos = [photo for photo in owner_photos if not photo["available_in_storage"]]
    assert len(legacy_photos) == 9
    assert "legacy_url" not in str(owner_photos)
    assert all("url" not in photo for photo in owner_photos)
    public_list = await owner_client.get("/properties")
    public_item = next(item for item in public_list.json()["data"] if item["id"] == property_id)
    assert "temporary=1" in public_item["photo_url"]
    assert "legacy.example" not in public_list.text
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=_app), base_url="http://test"
    ) as anonymous:
        anon_detail = await anonymous.get(f"/properties/{property_id}")
    owner_detail = await owner_client.get(f"/properties/{property_id}")
    assert "temporary=1" in anon_detail.json()["photos"][0]["url"]
    assert "legacy.example" not in anon_detail.text
    assert anon_detail.json()["address_text"] is None
    assert owner_detail.json()["address_text"] == "Jalan privat 12, Bandung"
    assert owner_detail.headers["cache-control"] == "private, no-store"
    assert public_item["address_text"] is None
    storage.fail_delete = True
    deleted = await owner_client.delete(
        f"/owner/properties/{property_id}/photos/{uploaded.json()['id']}",
        headers=headers,
    )
    assert deleted.status_code == 204
    assert "Photo storage delete failed (RuntimeError)" in caplog.text
    assert (await owner_client.get(f"/properties/{property_id}")).status_code == 404

    with Session(engine) as session:
        assert (
            session.scalar(select(PropertyPhoto).where(PropertyPhoto.property_id == property_id))
            is not None
        )
        assert session.scalar(select(AuthSession).where(AuthSession.user_id == 1)) is not None
        property_record = session.get(Property, property_id)
        assert property_record is not None
        property_record.status = "approved"
        owner = session.scalar(select(User).where(User.email == "owner-a@example.com"))
        assert owner is not None
        owner.status = "disabled"
        session.commit()

    assert (await owner_client.get(f"/properties/{property_id}")).status_code == 404
    with Session(engine) as session:
        session.get(Property, property_id).owner_id = None
        session.commit()
    inactive_detail = await owner_client.get(f"/properties/{property_id}")
    assert inactive_detail.status_code == 200
    assert inactive_detail.json()["address_text"] is None
    assert inactive_detail.headers["cache-control"] == "private, no-store"


def test_b2_storage_uses_private_objects_and_temporary_signed_reads(monkeypatch) -> None:
    client = Mock()
    monkeypatch.setattr("app.storage.boto3.client", Mock(return_value=client))
    storage = B2PhotoStorage(
        "https://s3.us-west-004.backblazeb2.com",
        "kostara-private",
        "us-west-004",
        "test-access",
        "test-secret",
    )

    storage.put("properties/1/a.png", b"png", "image/png")
    client.put_object.assert_called_once_with(
        Bucket="kostara-private",
        Key="properties/1/a.png",
        Body=b"png",
        ContentType="image/png",
        ACL="private",
    )
    client.generate_presigned_url.return_value = "https://signed.example/image?expires=300"
    signed_url = storage.read_url("properties/1/a.png")
    assert signed_url.startswith("https://signed.example/")
    assert "test-access" not in signed_url
    assert "test-secret" not in signed_url
    client.generate_presigned_url.assert_called_once_with(
        "get_object",
        Params={"Bucket": "kostara-private", "Key": "properties/1/a.png"},
        ExpiresIn=300,
    )

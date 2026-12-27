from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session

from app.db.models import Facility, PropertyPhoto, Room, RoomType


def test_legacy_aggregates_backfill_to_deterministic_physical_units(tmp_path, monkeypatch) -> None:
    database_url = f"sqlite+pysqlite:///{tmp_path / 'legacy.sqlite3'}"
    monkeypatch.setenv("DATABASE_URL", database_url)
    config = Config(str(Path(__file__).parents[1] / "alembic.ini"))
    command.upgrade(config, "0003_identity_access")

    engine = create_engine(database_url)
    with engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO properties "
                "(name, description, area, address_text, price_amount, price_period, status) "
                "VALUES ('Legacy Home', 'Description', 'Dago', 'Private address', "
                "600000, 'day', 'approved')"
            )
        )
        connection.execute(
            text(
                "INSERT INTO properties "
                "(name, description, area, price_amount, price_period, status) "
                "VALUES ('No Rooms', 'Description', 'Ciumbuleuit', 425000, 'week', 'draft')"
            )
        )
        connection.execute(
            text(
                "INSERT INTO rooms (property_id, name, quantity_total, quantity_available) "
                "VALUES (1, 'Standard', 3, 1), (1, 'Deluxe', 2, 2)"
            )
        )
        connection.execute(
            text(
                "INSERT INTO property_photos (property_id, image_url, alt_text) "
                "VALUES (1, 'https://legacy.example/public.jpg', 'Legacy image'), "
                "(1, 'https://legacy.example/duplicate.jpg', 'Second legacy image')"
            )
        )

        connection.execute(text("INSERT INTO facilities (name) VALUES ('Wi-Fi')"))

    command.upgrade(config, "head")
    with Session(engine) as session:
        room_types = session.query(RoomType).filter_by(property_id=1).order_by(RoomType.id).all()
        rooms = session.query(Room).filter_by(property_id=1).order_by(Room.label).all()
        legacy_type = session.query(RoomType).filter_by(property_id=2).one()
        legacy_photos = session.query(PropertyPhoto).order_by(PropertyPhoto.id).all()
        facility_names = [facility.name for facility in session.query(Facility)]
        legacy_room_count = session.query(Room).filter_by(room_type_id=legacy_type.id).count()

    assert [(room_type.name, room_type.price_amount) for room_type in room_types] == [
        ("Standard", 600000),
        ("Deluxe", 600000),
    ]
    assert [room.label for room in rooms] == [
        "legacy-1-001",
        "legacy-1-002",
        "legacy-1-003",
        "legacy-2-001",
        "legacy-2-002",
    ]
    assert [room.availability_status for room in rooms] == [
        "available",
        "needs_reconciliation",
        "needs_reconciliation",
        "available",
        "available",
    ]
    assert len(facility_names) == len(set(facility_names)) == 10
    assert {"Wi-Fi", "AC", "Akses 24 jam"} <= set(facility_names)
    assert legacy_type.name == "Legacy"
    assert legacy_type.price_amount == 425000
    assert legacy_room_count == 0
    assert [photo.sort_order for photo in legacy_photos] == [0, 1]
    assert all(photo.storage_key is None for photo in legacy_photos)
    assert [photo.legacy_url for photo in legacy_photos] == [
        "https://legacy.example/public.jpg",
        "https://legacy.example/duplicate.jpg",
    ]

    with engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO audit_events (property_id, action, changed_fields) "
                "VALUES (1, 'property.updated', '[\"rooms\"]')"
            )
        )

    def snapshot() -> tuple[object, ...]:
        inspector = inspect(engine)
        schema = {
            table: [
                (column["name"], column["nullable"])
                for column in inspector.get_columns(table)
            ]
            for table in ("rooms", "room_types", "property_photos", "audit_events", "users")
        }
        with engine.connect() as connection:
            rooms = connection.execute(
                text(
                    "SELECT id, property_id, room_type_id, label, availability_status "
                    "FROM rooms ORDER BY id"
                )
            ).all()
            photos = connection.execute(
                text(
                    "SELECT id, property_id, legacy_url, storage_key, alt_text, sort_order "
                    "FROM property_photos ORDER BY id"
                )
            ).all()
            audit_events = connection.execute(
                text(
                    "SELECT id, actor_id, property_id, action, changed_fields "
                    "FROM audit_events ORDER BY id"
                )
            ).all()
            revision = connection.scalar(text("SELECT version_num FROM alembic_version"))
            tables = set(inspector.get_table_names())
        return schema, rooms, photos, audit_events, revision, tables

    before_downgrade = snapshot()
    with pytest.raises(RuntimeError, match="Restore from backup or apply a forward migration"):
        command.downgrade(config, "0003_identity_access")

    assert snapshot() == before_downgrade
    assert before_downgrade[4] == "0011_property_location"
    assert ("rejection_reason", True) in before_downgrade[0]["users"]
    user_checks = inspect(engine).get_check_constraints("users")
    assert any("'rejected'" in check["sqltext"] for check in user_checks)
    assert "rooms_aggregate" not in before_downgrade[5]
    assert {"moderation_events", "user_events"} <= before_downgrade[5]
    assert ("must_change_password", False) in before_downgrade[0]["users"]
    engine.dispose()

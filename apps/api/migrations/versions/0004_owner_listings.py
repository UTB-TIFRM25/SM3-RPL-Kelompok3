"""Model physical rooms, private photos, and owner audit events.

Revision ID: 0004_owner_listings
Revises: 0003_identity_access
Create Date: 2026-12-17
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004_owner_listings"
down_revision: str | None = "0003_identity_access"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    connection = op.get_bind()
    op.drop_index("ix_rooms_property_id", table_name="rooms")
    op.rename_table("rooms", "rooms_aggregate")
    op.create_table(
        "room_types",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("property_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("price_amount", sa.Integer(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("price_amount >= 0", name="ck_room_types_price_nonnegative"),
        sa.ForeignKeyConstraint(["property_id"], ["properties.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_room_types_property_id", "room_types", ["property_id"])
    op.create_table(
        "rooms",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("property_id", sa.Integer(), nullable=False),
        sa.Column("room_type_id", sa.Integer(), nullable=False),
        sa.Column("label", sa.String(length=100), nullable=False),
        sa.Column("availability_status", sa.String(length=24), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint(
            "availability_status IN ('available', 'occupied', 'maintenance', "
            "'needs_reconciliation', 'retired')",
            name="ck_rooms_availability_status",
        ),
        sa.ForeignKeyConstraint(["property_id"], ["properties.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["room_type_id"], ["room_types.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("property_id", "label", name="uq_rooms_property_label"),
    )
    op.create_index("ix_rooms_property_id", "rooms", ["property_id"])
    op.create_index("ix_rooms_room_type_id", "rooms", ["room_type_id"])

    next_type_id = (
        connection.scalar(sa.text("SELECT COALESCE(MAX(id), 0) FROM rooms_aggregate")) or 0
    ) + 1
    type_prices: dict[int, list[int]] = {}
    aggregate_rows = connection.execute(
        sa.text(
            "SELECT rooms_aggregate.id, rooms_aggregate.property_id, rooms_aggregate.name, "
            "rooms_aggregate.quantity_total, rooms_aggregate.quantity_available, "
            "properties.price_amount FROM rooms_aggregate "
            "JOIN properties ON properties.id = rooms_aggregate.property_id "
            "ORDER BY rooms_aggregate.id"
        )
    ).mappings()
    for aggregate in aggregate_rows:
        room_type_id = aggregate["id"]
        connection.execute(
            sa.text(
                "INSERT INTO room_types (id, property_id, name, price_amount) "
                "VALUES (:id, :property_id, :name, :price)"
            ),
            {
                "id": room_type_id,
                "property_id": aggregate["property_id"],
                "name": aggregate["name"],
                "price": aggregate["price_amount"],
            },
        )
        type_prices.setdefault(aggregate["property_id"], []).append(aggregate["price_amount"])
        for unit in range(1, aggregate["quantity_total"] + 1):
            connection.execute(
                sa.text(
                    "INSERT INTO rooms (property_id, room_type_id, label, availability_status) "
                    "VALUES (:property_id, :room_type_id, :label, :status)"
                ),
                {
                    "property_id": aggregate["property_id"],
                    "room_type_id": room_type_id,
                    "label": f"legacy-{room_type_id}-{unit:03d}",
                    "status": (
                        "available"
                        if unit <= aggregate["quantity_available"]
                        else "needs_reconciliation"
                    ),
                },
            )

    properties = connection.execute(
        sa.text("SELECT id, price_amount FROM properties ORDER BY id")
    ).mappings()
    for property_record in properties:
        property_id = property_record["id"]
        prices = type_prices.get(property_id)
        if prices:
            connection.execute(
                sa.text("UPDATE properties SET price_amount = :price WHERE id = :id"),
                {"price": min(prices), "id": property_id},
            )
            continue
        connection.execute(
            sa.text(
                "INSERT INTO room_types (id, property_id, name, price_amount) "
                "VALUES (:id, :property_id, 'Legacy', :price)"
            ),
            {
                "id": next_type_id,
                "property_id": property_id,
                "price": property_record["price_amount"],
            },
        )
        next_type_id += 1

    if connection.dialect.name == "postgresql":
        connection.execute(
            sa.text(
                "SELECT setval(pg_get_serial_sequence('room_types', 'id'), "
                "COALESCE((SELECT MAX(id) FROM room_types), 0) + 1, false)"
            )
        )

    op.drop_table("rooms_aggregate")
    with op.batch_alter_table("property_photos") as batch:
        batch.alter_column(
            "image_url",
            new_column_name="legacy_url",
            existing_type=sa.String(length=500),
            existing_nullable=False,
            nullable=True,
        )
        batch.add_column(sa.Column("storage_key", sa.String(length=500), nullable=True))
        batch.add_column(
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=False,
            )
        )
    photo_rows = connection.execute(
        sa.text("SELECT id, property_id FROM property_photos ORDER BY property_id, sort_order, id")
    ).mappings()
    photo_slots: dict[int, int] = {}
    for photo in photo_rows:
        property_id = photo["property_id"]
        connection.execute(
            sa.text("UPDATE property_photos SET sort_order = :slot WHERE id = :id"),
            {"slot": photo_slots.get(property_id, 0), "id": photo["id"]},
        )
        photo_slots[property_id] = photo_slots.get(property_id, 0) + 1
    op.create_index(
        "uq_property_photos_sort_order",
        "property_photos",
        ["property_id", "sort_order"],
        unique=True,
    )

    op.create_table(
        "audit_events",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.Column("property_id", sa.Integer(), nullable=False),
        sa.Column("action", sa.String(length=64), nullable=False),
        sa.Column("changed_fields", sa.JSON(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["property_id"], ["properties.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_audit_events_actor_id", "audit_events", ["actor_id"])
    op.create_index("ix_audit_events_property_id", "audit_events", ["property_id"])


def downgrade() -> None:
    raise RuntimeError(
        "Revision 0004_owner_listings cannot be downgraded without losing physical room, "
        "photo, and audit data. Restore from backup or apply a forward migration instead."
    )

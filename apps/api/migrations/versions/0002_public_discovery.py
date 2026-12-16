"""Add public property discovery schema.

Revision ID: 0002_public_discovery
Revises: 0001_initial
Create Date: 2026-12-16
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_public_discovery"
down_revision: str | None = "0001_initial"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "properties",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("area", sa.String(length=120), nullable=False),
        sa.Column("address_text", sa.String(length=240), nullable=True),
        sa.Column("price_amount", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(length=3), server_default="IDR", nullable=False),
        sa.Column("price_period", sa.String(length=8), server_default="month", nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("is_demo", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("last_availability_update_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint("price_amount >= 0", name="ck_properties_price_nonnegative"),
        sa.CheckConstraint(
            "price_period IN ('day', 'week', 'month')", name="ck_properties_price_period"
        ),
        sa.CheckConstraint(
            "status IN ('draft', 'pending_review', 'approved', 'rejected', "
            "'needs_revision', 'archived')",
            name="ck_properties_status",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_properties_status", "properties", ["status"])
    op.create_index("ix_properties_area", "properties", ["area"])
    op.create_index("ix_properties_public_updated", "properties", ["status", "updated_at", "id"])

    op.create_table(
        "facilities",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("name"),
    )

    op.create_table(
        "property_facilities",
        sa.Column("property_id", sa.Integer(), nullable=False),
        sa.Column("facility_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["facility_id"], ["facilities.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["property_id"], ["properties.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("property_id", "facility_id"),
    )
    op.create_index("ix_property_facilities_facility_id", "property_facilities", ["facility_id"])

    op.create_table(
        "rooms",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("property_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("quantity_total", sa.Integer(), nullable=False),
        sa.Column("quantity_available", sa.Integer(), nullable=False),
        sa.CheckConstraint("quantity_total >= 0", name="ck_rooms_quantity_total_nonnegative"),
        sa.CheckConstraint(
            "quantity_available >= 0", name="ck_rooms_quantity_available_nonnegative"
        ),
        sa.CheckConstraint(
            "quantity_available <= quantity_total", name="ck_rooms_quantity_available_lte_total"
        ),
        sa.ForeignKeyConstraint(["property_id"], ["properties.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_rooms_property_id", "rooms", ["property_id"])

    op.create_table(
        "property_photos",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("property_id", sa.Integer(), nullable=False),
        sa.Column("image_url", sa.String(length=500), nullable=False),
        sa.Column("alt_text", sa.String(length=240), nullable=False),
        sa.Column("sort_order", sa.Integer(), server_default="0", nullable=False),
        sa.ForeignKeyConstraint(["property_id"], ["properties.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_property_photos_property_id", "property_photos", ["property_id"])


def downgrade() -> None:
    op.drop_index("ix_property_photos_property_id", table_name="property_photos")
    op.drop_table("property_photos")
    op.drop_index("ix_rooms_property_id", table_name="rooms")
    op.drop_table("rooms")
    op.drop_index("ix_property_facilities_facility_id", table_name="property_facilities")
    op.drop_table("property_facilities")
    op.drop_table("facilities")
    op.drop_index("ix_properties_public_updated", table_name="properties")
    op.drop_index("ix_properties_area", table_name="properties")
    op.drop_index("ix_properties_status", table_name="properties")
    op.drop_table("properties")

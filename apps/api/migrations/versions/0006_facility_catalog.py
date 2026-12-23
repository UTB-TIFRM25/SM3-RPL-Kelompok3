"""Seed the fixed facility catalog.

Revision ID: 0006_facility_catalog
Revises: 0005_owner_rejection
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006_facility_catalog"
down_revision: str | None = "0005_owner_rejection"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

FACILITY_NAMES = (
    "Wi-Fi",
    "Parkir",
    "Furnished",
    "Kamar mandi dalam",
    "AC",
    "Dapur bersama",
    "Laundry",
    "Air panas",
    "CCTV",
    "Akses 24 jam",
)


def upgrade() -> None:
    facilities = sa.table("facilities", sa.column("name", sa.String))
    # Databases with demo listings already hold some of these names.
    existing = set(op.get_bind().scalars(sa.select(facilities.c.name)))
    missing = [{"name": name} for name in FACILITY_NAMES if name not in existing]
    if missing:
        op.bulk_insert(facilities, missing)


def downgrade() -> None:
    raise RuntimeError(
        "Revision 0006_facility_catalog cannot be downgraded safely. Restore from backup or apply "
        "a forward migration."
    )

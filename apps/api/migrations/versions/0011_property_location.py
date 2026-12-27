"""Store the map location of a listing.

Revision ID: 0011_property_location
Revises: 0010_account_deletion
Create Date: 2026-12-27
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0011_property_location"
down_revision: str | None = "0010_account_deletion"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("properties", sa.Column("latitude", sa.Double(), nullable=True))
    op.add_column("properties", sa.Column("longitude", sa.Double(), nullable=True))


def downgrade() -> None:
    raise RuntimeError(
        "Revision 0011_property_location cannot be downgraded safely. Restore from backup or "
        "apply a forward migration."
    )

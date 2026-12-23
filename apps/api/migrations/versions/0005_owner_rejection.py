"""Support owner rejection and resubmission.

Revision ID: 0005_owner_rejection
Revises: 0004_owner_listings
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005_owner_rejection"
down_revision: str | None = "0004_owner_listings"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_constraint("ck_users_status", type_="check")
        batch_op.create_check_constraint(
            "ck_users_status",
            "status IN ('active', 'pending_owner', 'rejected', 'disabled', 'locked')",
        )
        batch_op.add_column(sa.Column("rejection_reason", sa.String(length=500), nullable=True))


def downgrade() -> None:
    raise RuntimeError(
        "Revision 0005_owner_rejection cannot be downgraded safely. Restore from backup or apply "
        "a forward migration."
    )

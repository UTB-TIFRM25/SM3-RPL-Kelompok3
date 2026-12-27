"""Mark deleted accounts; the anonymised row keeps moderation and account history intact.

Revision ID: 0010_account_deletion
Revises: 0009_user_management
Create Date: 2026-12-27
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010_account_deletion"
down_revision: str | None = "0009_user_management"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("users", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    raise RuntimeError(
        "Revision 0010_account_deletion cannot be downgraded safely. Restore from backup or apply "
        "a forward migration."
    )

"""Require a password change after a reset and log admin actions on accounts.

Revision ID: 0009_user_management
Revises: 0008_property_contact
Create Date: 2026-12-27
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0009_user_management"
down_revision: str | None = "0008_property_contact"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("must_change_password", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.create_table(
        "user_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "actor_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column("action", sa.String(length=24), nullable=False),
        sa.Column("from_role", sa.String(length=16), nullable=True),
        sa.Column("to_role", sa.String(length=16), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_user_events_actor_id", "user_events", ["actor_id"])
    op.create_index("ix_user_events_user_id", "user_events", ["user_id"])


def downgrade() -> None:
    raise RuntimeError(
        "Revision 0009_user_management cannot be downgraded safely. Restore from backup or apply "
        "a forward migration."
    )

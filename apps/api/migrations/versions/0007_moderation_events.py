"""Record admin moderation decisions.

Revision ID: 0007_moderation_events
Revises: 0006_facility_catalog
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007_moderation_events"
down_revision: str | None = "0006_facility_catalog"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "moderation_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "property_id",
            sa.Integer(),
            sa.ForeignKey("properties.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "actor_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("action", sa.String(length=24), nullable=False),
        sa.Column("from_status", sa.String(length=24), nullable=False),
        sa.Column("to_status", sa.String(length=24), nullable=False),
        sa.Column("reason", sa.String(length=500), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.CheckConstraint(
            "action = 'approve' OR reason IS NOT NULL", name="ck_moderation_events_reason"
        ),
    )
    op.create_index("ix_moderation_events_property_id", "moderation_events", ["property_id"])
    op.create_index("ix_moderation_events_actor_id", "moderation_events", ["actor_id"])


def downgrade() -> None:
    raise RuntimeError(
        "Revision 0007_moderation_events cannot be downgraded safely. Restore from backup or apply "
        "a forward migration."
    )

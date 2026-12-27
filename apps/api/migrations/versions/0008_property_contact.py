"""Store one WhatsApp number per listing.

Revision ID: 0008_property_contact
Revises: 0007_moderation_events
Create Date: 2026-12-27
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0008_property_contact"
down_revision: str | None = "0007_moderation_events"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("properties", sa.Column("contact_phone", sa.String(length=16), nullable=True))


def downgrade() -> None:
    raise RuntimeError(
        "Revision 0008_property_contact cannot be downgraded safely. Restore from backup or apply "
        "a forward migration."
    )

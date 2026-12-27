import os
from pathlib import Path

from sqlalchemy import create_engine, select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.db.models import User
from app.main import create_app

OWNER_EMAIL = "spec030-owner-e2e@example.com"
OWNER_PASSWORD = "spec030-e2e-owner-password"
PENDING_OWNER_EMAIL = "spec040-pending-owner-e2e@example.com"
PENDING_OWNER_PASSWORD = "spec040-pending-e2e-owner-password"
RESUBMIT_OWNER_EMAIL = "spec040-resubmit-owner-e2e@example.com"
RESUBMIT_OWNER_PASSWORD = "spec040-resubmit-e2e-owner-password"
MODERATED_OWNER_EMAIL = "spec050-owner-e2e@example.com"
MODERATED_OWNER_PASSWORD = "spec050-e2e-owner-password"
ADMIN_EMAIL = "spec040-admin-e2e@example.com"
ADMIN_PASSWORD = "spec040-e2e-admin-password"


class MemoryPhotoStorage:
    def __init__(self) -> None:
        self.objects: dict[str, tuple[bytes, str]] = {}

    def put(self, key: str, content: bytes, content_type: str) -> None:
        self.objects[key] = (content, content_type)

    def delete(self, key: str) -> None:
        self.objects.pop(key, None)

    def read_url(self, key: str) -> str:
        return f"https://private.example/{key}?temporary=1"


def create_e2e_app():
    database_url = os.environ.get("DATABASE_URL", "")
    parsed_url = make_url(database_url)
    if (
        os.environ.get("KOSTARA_E2E_TEST") != "1"
        or os.environ.get("KOSTARA_ENV") != "development"
        or parsed_url.get_backend_name() != "sqlite"
        or Path(parsed_url.database or "").name != ".playwright-role-dashboards.sqlite3"
    ):
        raise RuntimeError("Playwright app requires its isolated role-dashboard SQLite database")

    engine = create_engine(database_url)
    with Session(engine) as session:
        e2e_users = [
            User(
                name="E2E Owner",
                email=OWNER_EMAIL,
                password_hash=hash_password(OWNER_PASSWORD),
                role="owner",
                status="active",
            ),
            User(
                name="E2E Pending Owner",
                email=PENDING_OWNER_EMAIL,
                password_hash=hash_password(PENDING_OWNER_PASSWORD),
                role="owner",
                status="pending_owner",
            ),
            User(
                name="E2E Resubmit Owner",
                email=RESUBMIT_OWNER_EMAIL,
                password_hash=hash_password(RESUBMIT_OWNER_PASSWORD),
                role="owner",
                status="pending_owner",
            ),
            User(
                name="E2E Moderated Owner",
                email=MODERATED_OWNER_EMAIL,
                password_hash=hash_password(MODERATED_OWNER_PASSWORD),
                role="owner",
                status="active",
            ),
            User(
                name="E2E Admin",
                email=ADMIN_EMAIL,
                password_hash=hash_password(ADMIN_PASSWORD),
                role="admin",
                status="active",
            ),
        ]
        existing_emails = set(session.scalars(select(User.email)).all())
        session.add_all(user for user in e2e_users if user.email not in existing_emails)
        session.commit()

    return create_app(engine, MemoryPhotoStorage(), lambda _lat, _lng: "Lebak Gede, Coblong")


app = create_e2e_app()

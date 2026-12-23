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
        os.environ.get("KOSTARA_E2E_TEST_OWNER") != "1"
        or os.environ.get("KOSTARA_ENV") != "development"
        or parsed_url.get_backend_name() != "sqlite"
        or Path(parsed_url.database or "").name != ".playwright-spec030.sqlite3"
    ):
        raise RuntimeError("Playwright app requires its isolated SPEC-030 SQLite database")

    engine = create_engine(database_url)
    with Session(engine) as session:
        if session.scalar(select(User.id).where(User.email == OWNER_EMAIL)) is None:
            session.add(
                User(
                    name="E2E Owner",
                    email=OWNER_EMAIL,
                    password_hash=hash_password(OWNER_PASSWORD),
                    role="owner",
                    status="active",
                )
            )
            session.commit()

    return create_app(engine, photo_storage=MemoryPhotoStorage())


app = create_e2e_app()

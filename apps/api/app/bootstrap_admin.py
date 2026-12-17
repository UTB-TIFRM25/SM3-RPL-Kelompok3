from __future__ import annotations

import argparse
import getpass
import os

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.db.models import User

DEFAULT_DATABASE_URL = "postgresql+psycopg://kostara:local-dev-only@127.0.0.1:5432/kostara"


def bootstrap_admin(name: str, email: str, password: str, database_url: str | None = None) -> None:
    normalized_email = TypeAdapter(EmailStr).validate_python(email).strip().lower()
    if len(password) < 12 or len(password) > 128:
        raise ValueError("Password must be between 12 and 128 characters")
    engine = create_engine(database_url or os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL))
    try:
        with Session(engine) as session:
            if session.scalar(select(User.id).where(User.role == "admin")) is not None:
                raise RuntimeError("An admin account already exists; bootstrap is one-time only")
            if session.scalar(select(User.id).where(User.email == normalized_email)) is not None:
                raise RuntimeError("Email already registered")
            session.add(
                User(
                    name=name.strip(),
                    email=normalized_email,
                    password_hash=hash_password(password),
                    role="admin",
                    status="active",
                )
            )
            session.commit()
    finally:
        engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description="Create the first Kostara admin account")
    parser.add_argument("--name", required=True)
    parser.add_argument("--email", required=True)
    arguments = parser.parse_args()

    password = getpass.getpass("Admin password (12-128 characters): ")
    confirmation = getpass.getpass("Confirm password: ")
    if password != confirmation:
        parser.error("Passwords do not match")
    try:
        bootstrap_admin(arguments.name, arguments.email, password)
    except (RuntimeError, ValueError, ValidationError) as error:
        parser.error(str(error))
    print("Initial admin account created.")


if __name__ == "__main__":
    main()

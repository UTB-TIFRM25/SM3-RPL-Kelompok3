from __future__ import annotations

import argparse
import getpass
import os

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import create_engine, select
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError, IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.db.models import User

LOCAL_POSTGRES_HOSTS = {"localhost", "127.0.0.1", "::1"}
ACCOUNT_ROLES = ("seeker", "owner")


def _local_database_url(database_url: str | None = None) -> str:
    if os.getenv("KOSTARA_ENV") != "development":
        raise RuntimeError("Account seeding is only allowed when KOSTARA_ENV=development")

    database_url = database_url or os.getenv("DATABASE_URL")
    if not database_url:
        raise ValueError("DATABASE_URL must be set to a local database")
    try:
        url = make_url(database_url)
    except ArgumentError:
        raise ValueError("DATABASE_URL is invalid") from None

    if url.get_backend_name() == "sqlite":
        if url.host or not url.database or url.database == ":memory:" or url.database.startswith(
            "file:"
        ):
            raise ValueError("Account seeding requires a local SQLite file")
    elif url.get_backend_name() == "postgresql":
        if (url.host or "").lower() not in LOCAL_POSTGRES_HOSTS:
            raise ValueError("Account seeding is only allowed on a local database")
    else:
        raise ValueError("Account seeding requires a local SQLite or PostgreSQL database")
    return database_url


def bootstrap_account(
    role: str, name: str, email: str, password: str, database_url: str | None = None
) -> None:
    local_database_url = _local_database_url(database_url)
    if role not in ACCOUNT_ROLES:
        raise ValueError("Role must be seeker or owner")

    cleaned_name = name.strip()
    if not cleaned_name or len(cleaned_name) > 120:
        raise ValueError("Name must be between 1 and 120 characters")
    normalized_email = TypeAdapter(EmailStr).validate_python(email).strip().lower()
    if len(password) < 12 or len(password) > 128:
        raise ValueError("Password must be between 12 and 128 characters")

    engine = create_engine(local_database_url)
    try:
        with Session(engine) as session:
            if session.scalar(select(User.id).where(User.email == normalized_email)) is not None:
                raise RuntimeError("Email already registered")
            session.add(
                User(
                    name=cleaned_name,
                    email=normalized_email,
                    password_hash=hash_password(password),
                    role=role,
                    status="active",
                )
            )
            try:
                session.commit()
            except IntegrityError as error:
                raise RuntimeError("Email already registered") from error
    finally:
        engine.dispose()


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Create an active Kostara account")
    parser.add_argument("--role", required=True, choices=ACCOUNT_ROLES)
    parser.add_argument("--name", required=True)
    parser.add_argument("--email", required=True)
    arguments = parser.parse_args(argv)

    try:
        database_url = _local_database_url()
    except (RuntimeError, ValueError) as error:
        parser.error(str(error))

    password = getpass.getpass("Account password (12-128 characters): ")
    confirmation = getpass.getpass("Confirm password: ")
    if password != confirmation:
        parser.error("Passwords do not match")
    try:
        bootstrap_account(arguments.role, arguments.name, arguments.email, password, database_url)
    except (RuntimeError, ValueError, ValidationError) as error:
        parser.error(str(error))
    except SQLAlchemyError:
        parser.error("Database operation failed")
    print(f"Active {arguments.role} account created.")


if __name__ == "__main__":
    main()

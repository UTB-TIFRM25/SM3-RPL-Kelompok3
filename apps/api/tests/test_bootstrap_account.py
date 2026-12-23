from __future__ import annotations

import getpass

import pytest
from pydantic import ValidationError
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.auth import verify_password
from app.bootstrap_account import _local_database_url, bootstrap_account, main
from app.db.base import Base
from app.db.models import User


def create_database(tmp_path) -> str:
    database_url = f"sqlite+pysqlite:///{tmp_path / 'accounts.sqlite3'}"
    engine = create_engine(database_url)
    Base.metadata.create_all(engine)
    engine.dispose()
    return database_url


@pytest.mark.parametrize("role", ["seeker", "owner"])
def test_bootstrap_creates_active_account(role, tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("KOSTARA_ENV", "development")
    database_url = create_database(tmp_path)

    bootstrap_account(
        role, " Test Account ", "TEST@example.com", "valid-password-123", database_url
    )

    engine = create_engine(database_url)
    with Session(engine) as session:
        account = session.scalar(select(User).where(User.email == "test@example.com"))
        assert account is not None
        assert account.name == "Test Account"
        assert account.role == role
        assert account.status == "active"
        assert verify_password("valid-password-123", account.password_hash)
    engine.dispose()


def test_cli_uses_hidden_password_and_confirmation_prompts(
    tmp_path, monkeypatch, capsys
) -> None:
    monkeypatch.setenv("KOSTARA_ENV", "development")
    database_url = create_database(tmp_path)
    monkeypatch.setenv("DATABASE_URL", database_url)
    prompts = []
    passwords = iter(["valid-password-123", "valid-password-123"])

    def hidden_prompt(prompt: str) -> str:
        prompts.append(prompt)
        return next(passwords)

    monkeypatch.setattr(getpass, "getpass", hidden_prompt)
    main(["--role", "owner", "--name", "Owner", "--email", "owner@example.com"])

    assert prompts == [
        "Account password (12-128 characters): ",
        "Confirm password: ",
    ]
    assert "valid-password-123" not in capsys.readouterr().out


def test_cli_rejects_mismatched_password_confirmation(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("KOSTARA_ENV", "development")
    monkeypatch.setenv("DATABASE_URL", create_database(tmp_path))
    passwords = iter(["valid-password-123", "different-password-123"])
    monkeypatch.setattr(getpass, "getpass", lambda _prompt: next(passwords))

    with pytest.raises(SystemExit, match="2"):
        main(["--role", "seeker", "--name", "Seeker", "--email", "seeker@example.com"])


@pytest.mark.parametrize(
    "database_url",
    [
        "postgresql+psycopg://user:secret@localhost:5432/kostara",
        "postgresql+psycopg://user:secret@127.0.0.1:5432/kostara",
        "postgresql+psycopg://user:secret@[::1]:5432/kostara",
    ],
)
def test_local_postgresql_hosts_are_allowed_without_connecting(database_url, monkeypatch) -> None:
    monkeypatch.setenv("KOSTARA_ENV", "development")

    assert _local_database_url(database_url) == database_url


@pytest.mark.parametrize("environment", [None, "production", "test"])
def test_bootstrap_requires_explicit_development_environment(
    environment, tmp_path, monkeypatch
) -> None:
    if environment is None:
        monkeypatch.delenv("KOSTARA_ENV", raising=False)
    else:
        monkeypatch.setenv("KOSTARA_ENV", environment)
    database_url = create_database(tmp_path)

    with pytest.raises(RuntimeError, match="KOSTARA_ENV=development"):
        bootstrap_account(
            "seeker", "Seeker", "seeker@example.com", "valid-password-123", database_url
        )


@pytest.mark.parametrize(
    ("environment", "database_url", "error"),
    [
        (None, "sqlite+pysqlite:///accounts.sqlite3", "KOSTARA_ENV=development"),
        ("production", "sqlite+pysqlite:///accounts.sqlite3", "KOSTARA_ENV=development"),
        ("development", "postgresql+psycopg://user:secret@remote.example/db", "local database"),
    ],
)
def test_cli_guards_environment_and_database_before_prompt(
    environment, database_url, error, monkeypatch, capsys
) -> None:
    if environment is None:
        monkeypatch.delenv("KOSTARA_ENV", raising=False)
    else:
        monkeypatch.setenv("KOSTARA_ENV", environment)
    monkeypatch.setenv("DATABASE_URL", database_url)
    monkeypatch.setattr(getpass, "getpass", lambda _prompt: pytest.fail("password prompt reached"))

    with pytest.raises(SystemExit, match="2"):
        main(["--role", "seeker", "--name", "Seeker", "--email", "seeker@example.com"])
    assert error in capsys.readouterr().err


@pytest.mark.parametrize(
    "database_url",
    [
        "postgresql+psycopg://user:secret@remote.example:5432/kostara",
        "postgresql+psycopg://user:secret@db:5432/kostara",
        "sqlite+pysqlite:///:memory:",
        "sqlite+pysqlite://",
        "mysql+pymysql://user:secret@localhost/kostara",
    ],
)
def test_bootstrap_rejects_nonlocal_or_nonfile_databases(
    database_url, monkeypatch
) -> None:
    monkeypatch.setenv("KOSTARA_ENV", "development")

    with pytest.raises(ValueError, match="local|SQLite"):
        bootstrap_account(
            "seeker", "Seeker", "seeker@example.com", "valid-password-123", database_url
        )


def test_duplicate_email_is_an_explicit_error(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("KOSTARA_ENV", "development")
    database_url = create_database(tmp_path)
    bootstrap_account("seeker", "First", "first@example.com", "valid-password-123", database_url)

    with pytest.raises(RuntimeError, match="Email already registered"):
        bootstrap_account(
            "owner", "Second", "FIRST@example.com", "valid-password-123", database_url
        )


@pytest.mark.parametrize("password", ["short-pass", "p" * 129])
def test_bootstrap_enforces_password_length(password, tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("KOSTARA_ENV", "development")
    database_url = create_database(tmp_path)

    with pytest.raises(ValueError, match="12 and 128"):
        bootstrap_account("owner", "Owner", "owner@example.com", password, database_url)


def test_bootstrap_rejects_admin_role(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("KOSTARA_ENV", "development")
    database_url = create_database(tmp_path)

    with pytest.raises(ValueError, match="seeker or owner"):
        bootstrap_account("admin", "Admin", "admin@example.com", "valid-password-123", database_url)


def test_bootstrap_rejects_invalid_email(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("KOSTARA_ENV", "development")
    database_url = create_database(tmp_path)

    with pytest.raises(ValidationError):
        bootstrap_account("owner", "Owner", "not-an-email", "valid-password-123", database_url)

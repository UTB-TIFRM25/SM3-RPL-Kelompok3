from __future__ import annotations

import hashlib
import secrets
import threading
import time
from collections import OrderedDict, deque
from datetime import UTC, datetime, timedelta
from typing import Literal
from urllib.parse import urlsplit

from fastapi import HTTPException, Request
from pwdlib import PasswordHash
from pydantic import BaseModel, EmailStr, Field, field_validator

from app.db.models import AuthSession, User

SESSION_COOKIE_NAME = "kostara_session"
SESSION_LIFETIME = timedelta(hours=12)
PASSWORD_HASHER = PasswordHash.recommended()
DUMMY_PASSWORD_HASH = PASSWORD_HASHER.hash("not-a-real-user-password")
_RATE_BUCKETS: OrderedDict[str, deque[float]] = OrderedDict()
_RATE_LOCK = threading.Lock()
_RATE_WINDOW_SECONDS = 60
_RATE_BUCKET_LIMIT = 10_000


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)
    role: Literal["seeker", "owner"] = "seeker"

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("name is required")
        return cleaned

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()


class RejectOwnerRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=500)

    @field_validator("reason")
    @classmethod
    def clean_reason(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ResubmitOwnerRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    current_password: str | None = Field(default=None, min_length=1, max_length=128)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("name is required")
        return cleaned

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()


class ProfileUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr | None = None
    current_password: str | None = Field(default=None, min_length=1, max_length=128)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("name is required")
        return cleaned

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str | None) -> str | None:
        return value.strip().lower() if value else None


class AccountCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    role: Literal["seeker", "owner", "admin"]

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("name is required")
        return cleaned

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower()


class AccountUpdate(AccountCreate):
    # Left out means unchanged; an explicit null is still refused.
    name: str = Field(default=None, min_length=1, max_length=120)
    email: EmailStr = None
    role: Literal["seeker", "owner", "admin"] = None
    status: Literal["active", "disabled"] = None


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)


def hash_password(password: str) -> str:
    return PASSWORD_HASHER.hash(password)


def temporary_password() -> str:
    # No look-alike characters: an admin may have to read this out loud.
    alphabet = "abcdefghjkmnpqrstuvwxyz23456789"
    return "-".join("".join(secrets.choice(alphabet) for _ in range(4)) for _ in range(4))


def verify_password(password: str, stored_hash: str | None) -> bool:
    if stored_hash is None:
        PASSWORD_HASHER.verify(password, DUMMY_PASSWORD_HASH)
        return False
    try:
        return PASSWORD_HASHER.verify(password, stored_hash)
    except (ValueError, TypeError):
        return False


def new_session(user: User) -> tuple[AuthSession, str, str]:
    raw_token = secrets.token_urlsafe(32)
    csrf_token = secrets.token_urlsafe(32)
    session = AuthSession(
        user_id=user.id,
        token_hash=hashlib.sha256(raw_token.encode()).hexdigest(),
        csrf_token=csrf_token,
        expires_at=datetime.now(UTC) + SESSION_LIFETIME,
    )
    return session, raw_token, csrf_token


def token_hash(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode()).hexdigest()


def enforce_rate_limit(scope: str, key: str, limit: int) -> None:
    now = time.monotonic()
    bucket_key = f"{scope}:{key}"
    with _RATE_LOCK:
        for old_key in list(_RATE_BUCKETS):
            timestamps = _RATE_BUCKETS[old_key]
            while timestamps and now - timestamps[0] >= _RATE_WINDOW_SECONDS:
                timestamps.popleft()
            if not timestamps:
                del _RATE_BUCKETS[old_key]
        if len(_RATE_BUCKETS) >= _RATE_BUCKET_LIMIT and bucket_key not in _RATE_BUCKETS:
            _RATE_BUCKETS.popitem(last=False)
        attempts = _RATE_BUCKETS.setdefault(bucket_key, deque())
        if len(attempts) >= limit:
            raise HTTPException(status_code=429, detail="Too many attempts. Try again later.")
        attempts.append(now)
        _RATE_BUCKETS.move_to_end(bucket_key)


def enforce_same_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    if not origin:
        raise HTTPException(status_code=403, detail="Request origin is not allowed")
    parsed = urlsplit(origin)
    expected_scheme = request.headers.get("x-forwarded-proto", request.url.scheme).split(",")[0]
    if (
        parsed.scheme != expected_scheme
        or parsed.netloc.casefold() != request.headers.get("host", "").casefold()
    ):
        raise HTTPException(status_code=403, detail="Request origin is not allowed")


def enforce_csrf(request: Request, csrf_token: str) -> None:
    enforce_same_origin(request)
    supplied = request.headers.get("x-csrf-token", "")
    if not supplied or not secrets.compare_digest(supplied, csrf_token):
        raise HTTPException(status_code=403, detail="CSRF token is invalid")


def cookie_is_secure() -> bool:
    import os

    return os.getenv("KOSTARA_ENV", "production") != "development"


def trusted_client_ip(request: Request) -> str:
    import os

    if os.getenv("KOSTARA_TRUST_PROXY", "false").lower() in {"1", "true", "yes"}:
        forwarded_for = request.headers.get("x-forwarded-for", "")
        if forwarded_for:
            return forwarded_for.split(",", 1)[0].strip() or "unknown"
    return request.client.host if request.client else "unknown"

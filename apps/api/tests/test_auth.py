from __future__ import annotations

from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.auth import _RATE_BUCKETS, _RATE_LOCK, SESSION_COOKIE_NAME, hash_password
from app.bootstrap_admin import bootstrap_admin
from app.db.base import Base
from app.db.models import AuthSession, Property, User
from app.main import create_app


@pytest.fixture
def auth_engine():
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    yield engine
    engine.dispose()


@pytest.fixture
async def auth_client(auth_engine, monkeypatch) -> AsyncIterator[httpx.AsyncClient]:
    monkeypatch.setenv("KOSTARA_ENV", "development")
    with _RATE_LOCK:
        _RATE_BUCKETS.clear()
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(auth_engine)),
        base_url="http://test",
        headers={"Origin": "http://test"},
    ) as client:
        yield client


async def register(client: httpx.AsyncClient, email: str, role: str = "seeker") -> httpx.Response:
    return await client.post(
        "/auth/register",
        json={
            "name": "Test Account",
            "email": email,
            "password": "valid-password-123",
            "role": role,
        },
    )


async def login(client: httpx.AsyncClient, email: str) -> httpx.Response:
    return await client.post("/auth/login", json={"email": email, "password": "valid-password-123"})


@pytest.mark.anyio
async def test_register_rejects_duplicate_and_never_accepts_admin(auth_client) -> None:
    created = await register(auth_client, "person@example.com")
    duplicate = await register(auth_client, "PERSON@example.com")
    admin = await register(auth_client, "admin@example.com", role="admin")
    weak_password = await auth_client.post(
        "/auth/register",
        json={"name": "Weak", "email": "weak@example.com", "password": "short"},
    )

    assert created.status_code == 201
    assert duplicate.status_code == 409
    assert admin.status_code == 422
    assert weak_password.status_code == 422
    assert created.json()["role"] == "seeker"


@pytest.mark.anyio
async def test_login_errors_do_not_enumerate_accounts(auth_client) -> None:
    await register(auth_client, "known@example.com")
    wrong_password = await auth_client.post(
        "/auth/login", json={"email": "known@example.com", "password": "wrong-password"}
    )
    unknown_email = await auth_client.post(
        "/auth/login", json={"email": "unknown@example.com", "password": "wrong-password"}
    )

    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()


@pytest.mark.anyio
async def test_session_cookie_csrf_and_logout_revoke_session(auth_client, auth_engine) -> None:
    await register(auth_client, "session@example.com")
    response = await login(auth_client, "session@example.com")
    raw_token = auth_client.cookies.get(SESSION_COOKIE_NAME)
    assert response.status_code == 200
    assert raw_token
    assert "httponly" in response.headers["set-cookie"].lower()

    with Session(auth_engine) as session:
        stored_session = session.scalar(select(AuthSession))
        assert stored_session is not None
        assert stored_session.token_hash != raw_token
        assert stored_session.csrf_token == response.json()["csrf_token"]

    profile = await auth_client.get("/users/me")
    csrf = await auth_client.get("/auth/csrf")
    blocked_update = await auth_client.patch("/users/me", json={"name": "Changed"})
    updated = await auth_client.patch(
        "/users/me",
        json={"name": "Changed"},
        headers={"X-CSRF-Token": csrf.json()["csrf_token"]},
    )
    blocked_logout = await auth_client.post("/auth/logout")
    logged_out = await auth_client.post(
        "/auth/logout", headers={"X-CSRF-Token": csrf.json()["csrf_token"]}
    )
    after_logout = await auth_client.get("/users/me")

    assert profile.status_code == 200
    assert blocked_update.status_code == 403
    assert updated.status_code == 200
    assert updated.json()["name"] == "Changed"
    assert blocked_logout.status_code == 403
    assert logged_out.status_code == 204
    assert after_logout.status_code == 401


@pytest.mark.anyio
async def test_anonymous_owner_pending_and_wrong_role_are_denied(auth_client) -> None:
    anonymous = await auth_client.get("/owner/properties")
    anonymous_admin_users = await auth_client.get(
        "/admin/users?role=owner&status=pending_owner"
    )
    anonymous_reject = await auth_client.post("/admin/users/1/reject-owner", json={})
    await register(auth_client, "seeker@example.com")
    seeker_login = await login(auth_client, "seeker@example.com")
    seeker_admin_users = await auth_client.get(
        "/admin/users?role=owner&status=pending_owner"
    )
    await auth_client.post(
        "/auth/logout",
        headers={"X-CSRF-Token": seeker_login.json()["csrf_token"]},
    )
    await register(auth_client, "pending@example.com", role="owner")
    await login(auth_client, "pending@example.com")
    pending_owner = await auth_client.get("/owner/properties")
    pending_owner_admin_users = await auth_client.get(
        "/admin/users?role=owner&status=pending_owner"
    )
    non_admin = await auth_client.post(
        "/admin/users/1/approve-owner",
        headers={"X-CSRF-Token": "irrelevant"},
    )
    non_admin_reject = await auth_client.post(
        "/admin/users/1/reject-owner",
        json={},
        headers={"X-CSRF-Token": "irrelevant"},
    )

    assert anonymous.status_code == 401
    assert anonymous_admin_users.status_code == 401
    assert anonymous_reject.status_code == 401
    assert seeker_admin_users.status_code == 403
    assert pending_owner.status_code == 403
    assert pending_owner_admin_users.status_code == 403
    assert non_admin.status_code == 403
    assert non_admin_reject.status_code == 403


@pytest.mark.anyio
async def test_owner_access_is_scoped_and_admin_can_approve_owner(auth_client, auth_engine) -> None:
    with Session(auth_engine) as session:
        owner_a = User(
            name="Owner A",
            email="owner-a@example.com",
            password_hash=hash_password("valid-password-123"),
            role="owner",
            status="active",
        )
        owner_b = User(
            name="Owner B",
            email="owner-b@example.com",
            password_hash=hash_password("valid-password-123"),
            role="owner",
            status="active",
        )
        pending = User(
            name="Pending Owner",
            email="pending-owner@example.com",
            password_hash=hash_password("valid-password-123"),
            role="owner",
            status="pending_owner",
        )
        admin = User(
            name="Admin",
            email="admin-user@example.com",
            password_hash=hash_password("valid-password-123"),
            role="admin",
            status="active",
        )
        session.add_all([owner_a, owner_b, pending, admin])
        session.flush()
        property_a = Property(
            owner_id=owner_a.id,
            name="Owner A listing",
            description="Private A",
            area="Dago",
            price_amount=1000000,
            status="draft",
        )
        property_b = Property(
            owner_id=owner_b.id,
            name="Owner B listing",
            description="Private B",
            area="Coblong",
            price_amount=1200000,
            status="draft",
        )
        owner_a_id = owner_a.id
        pending_id = pending.id
        session.add_all([property_a, property_b])
        session.flush()
        property_a_id = property_a.id
        property_b_id = property_b.id
        session.commit()

    owner_login = await login(auth_client, "owner-a@example.com")
    csrf_token = owner_login.json()["csrf_token"]
    own = await auth_client.get(f"/owner/properties/{property_a_id}")
    other = await auth_client.get(f"/owner/properties/{property_b_id}")
    own_list = await auth_client.get("/owner/properties")
    owner_admin_users = await auth_client.get(
        "/admin/users?role=owner&status=pending_owner"
    )
    denied_approval = await auth_client.post(
        f"/admin/users/{pending_id}/approve-owner",
        headers={"X-CSRF-Token": csrf_token},
    )

    assert own.status_code == 200
    assert own.json()["owner_id"] == owner_a_id
    assert other.status_code == 404
    assert own_list.json()[0]["id"] == property_a_id
    assert owner_admin_users.status_code == 403
    assert denied_approval.status_code == 403

    await auth_client.post("/auth/logout", headers={"X-CSRF-Token": csrf_token})
    admin_login = await login(auth_client, "admin-user@example.com")
    pending_queue = await auth_client.get("/admin/users?role=owner&status=pending_owner")
    approved = await auth_client.post(
        f"/admin/users/{pending_id}/approve-owner",
        headers={"X-CSRF-Token": admin_login.json()["csrf_token"]},
    )
    pending_queue_after_approval = await auth_client.get(
        "/admin/users?role=owner&status=pending_owner"
    )

    assert approved.status_code == 200
    assert approved.json()["status"] == "active"
    assert approved.headers["cache-control"] == "private, no-store"
    assert pending_queue.status_code == 200
    assert pending_queue.headers["cache-control"] == "private, no-store"
    assert pending_queue.json() == [
        {
            "id": pending_id,
            "name": "Pending Owner",
            "email": "pending-owner@example.com",
            "status": "pending_owner",
        }
    ]
    assert pending_queue_after_approval.status_code == 200
    assert pending_queue_after_approval.json() == []


@pytest.mark.anyio
async def test_admin_rejects_owner_and_owner_resubmits_profile_atomically(
    auth_client, auth_engine
) -> None:
    await register(auth_client, "pending-owner@example.com", role="owner")
    await register(auth_client, "already-used@example.com")
    with Session(auth_engine) as session:
        pending = session.scalar(select(User).where(User.email == "pending-owner@example.com"))
        assert pending is not None
        pending_id = pending.id
        session.add(
            User(
                name="Admin",
                email="reject-admin@example.com",
                password_hash=hash_password("valid-password-123"),
                role="admin",
                status="active",
            )
        )
        session.commit()

    admin_login = await login(auth_client, "reject-admin@example.com")
    csrf_token = admin_login.json()["csrf_token"]
    blocked_rejection = await auth_client.post(
        f"/admin/users/{pending_id}/reject-owner",
        json={},
    )
    rejected = await auth_client.post(
        f"/admin/users/{pending_id}/reject-owner",
        json={"reason": "Please update your account details."},
        headers={"X-CSRF-Token": csrf_token},
    )
    queue_after_rejection = await auth_client.get(
        "/admin/users?role=owner&status=pending_owner"
    )

    assert blocked_rejection.status_code == 403
    assert rejected.status_code == 200
    assert rejected.headers["cache-control"] == "private, no-store"
    assert rejected.json()["status"] == "rejected"
    assert rejected.json()["rejection_reason"] == "Please update your account details."
    assert queue_after_rejection.json() == []

    await auth_client.post("/auth/logout", headers={"X-CSRF-Token": csrf_token})
    owner_login = await login(auth_client, "pending-owner@example.com")
    owner_csrf = owner_login.json()["csrf_token"]
    profile = await auth_client.get("/users/me")
    denied_listings = await auth_client.get("/owner/properties")
    blocked_profile_patch = await auth_client.patch(
        "/users/me",
        json={"name": "Changed Outside Resubmit"},
        headers={"X-CSRF-Token": owner_csrf},
    )
    unchanged = await auth_client.post(
        "/owner/account/resubmit",
        json={"name": "Test Account", "email": "pending-owner@example.com"},
        headers={"X-CSRF-Token": owner_csrf},
    )
    blocked_resubmission = await auth_client.post(
        "/owner/account/resubmit",
        json={"name": "Updated Owner", "email": "pending-owner@example.com"},
    )
    wrong_password = await auth_client.post(
        "/owner/account/resubmit",
        json={
            "name": "Changed Name",
            "email": "new-owner@example.com",
            "current_password": "wrong-password",
        },
        headers={"X-CSRF-Token": owner_csrf},
    )
    duplicate_email = await auth_client.post(
        "/owner/account/resubmit",
        json={
            "name": "Changed Name",
            "email": "already-used@example.com",
            "current_password": "valid-password-123",
        },
        headers={"X-CSRF-Token": owner_csrf},
    )
    assert profile.status_code == 200
    assert profile.json()["status"] == "rejected"
    assert profile.json()["rejection_reason"] == "Please update your account details."
    assert denied_listings.status_code == 403
    assert blocked_profile_patch.status_code == 409
    assert unchanged.status_code == 422
    assert blocked_resubmission.status_code == 403
    assert wrong_password.status_code == 403
    assert duplicate_email.status_code == 409
    assert (await auth_client.get("/users/me")).json()["email"] == "pending-owner@example.com"

    resubmitted = await auth_client.post(
        "/owner/account/resubmit",
        json={
            "name": "Updated Owner",
            "email": "updated-owner@example.com",
            "current_password": "valid-password-123",
        },
        headers={"X-CSRF-Token": owner_csrf},
    )
    assert resubmitted.status_code == 200
    assert resubmitted.json()["status"] == "pending_owner"
    assert resubmitted.json()["name"] == "Updated Owner"
    assert resubmitted.json()["email"] == "updated-owner@example.com"
    assert "rejection_reason" not in resubmitted.json()

    await auth_client.post("/auth/logout", headers={"X-CSRF-Token": owner_csrf})
    await login(auth_client, "reject-admin@example.com")
    queue_after_resubmission = await auth_client.get(
        "/admin/users?role=owner&status=pending_owner"
    )
    assert queue_after_resubmission.json() == [
        {
            "id": pending_id,
            "name": "Updated Owner",
            "email": "updated-owner@example.com",
            "status": "pending_owner",
        }
    ]


@pytest.mark.anyio
async def test_owner_rejection_reason_is_optional_and_limited(auth_client, auth_engine) -> None:
    await register(auth_client, "optional-reason-owner@example.com", role="owner")
    with Session(auth_engine) as session:
        session.add(
            User(
                name="Admin",
                email="optional-reason-admin@example.com",
                password_hash=hash_password("valid-password-123"),
                role="admin",
                status="active",
            )
        )
        session.commit()
        owner = session.scalar(
            select(User).where(User.email == "optional-reason-owner@example.com")
        )
        assert owner is not None
        owner_id = owner.id

    admin_login = await login(auth_client, "optional-reason-admin@example.com")
    csrf = admin_login.json()["csrf_token"]
    too_long = await auth_client.post(
        f"/admin/users/{owner_id}/reject-owner",
        json={"reason": "x" * 501},
        headers={"X-CSRF-Token": csrf},
    )
    rejected = await auth_client.post(
        f"/admin/users/{owner_id}/reject-owner",
        json={},
        headers={"X-CSRF-Token": csrf},
    )

    assert too_long.status_code == 422
    assert rejected.status_code == 200
    assert rejected.json()["rejection_reason"] is None


@pytest.mark.anyio
async def test_login_attempts_are_rate_limited(auth_client) -> None:
    email = "limited@example.com"
    await register(auth_client, email)
    responses = [
        await auth_client.post("/auth/login", json={"email": email, "password": "incorrect"})
        for _ in range(6)
    ]

    assert [response.status_code for response in responses] == [401] * 5 + [429]


@pytest.mark.anyio
async def test_expired_session_is_rejected(auth_client, auth_engine) -> None:
    await register(auth_client, "expired@example.com")
    await login(auth_client, "expired@example.com")
    with Session(auth_engine) as session:
        auth_session = session.scalar(select(AuthSession))
        assert auth_session is not None
        auth_session.expires_at = datetime.now(UTC) - timedelta(seconds=1)
        session.commit()

    response = await auth_client.get("/users/me")
    assert response.status_code == 401
    with Session(auth_engine) as session:
        assert session.scalar(select(AuthSession)) is None


@pytest.mark.anyio
async def test_mutations_require_same_origin(auth_client) -> None:
    response = await auth_client.post(
        "/auth/register",
        headers={"Origin": "http://attacker.invalid"},
        json={"name": "Account", "email": "origin@example.com", "password": "valid-password-123"},
    )
    assert response.status_code == 403


@pytest.mark.anyio
async def test_register_rate_limit_is_separated_by_trusted_proxy_ip(
    auth_client, monkeypatch
) -> None:
    monkeypatch.setenv("KOSTARA_TRUST_PROXY", "true")
    responses = [
        await auth_client.post(
            "/auth/register",
            headers={"X-Forwarded-For": "203.0.113.10"},
            json={
                "name": "Limited",
                "email": f"limited-{index}@example.com",
                "password": "valid-password-123",
            },
        )
        for index in range(11)
    ]
    other_ip = await auth_client.post(
        "/auth/register",
        headers={"X-Forwarded-For": "203.0.113.11"},
        json={
            "name": "Other",
            "email": "other-ip@example.com",
            "password": "valid-password-123",
        },
    )

    assert [response.status_code for response in responses] == [201] * 10 + [429]
    assert other_ip.status_code == 201


def test_admin_bootstrap_is_one_time(tmp_path) -> None:
    database_url = f"sqlite+pysqlite:///{tmp_path / 'bootstrap.db'}"
    engine = create_engine(database_url)
    Base.metadata.create_all(engine)
    engine.dispose()

    bootstrap_admin("First Admin", "FIRST@example.com", "valid-password-123", database_url)
    with pytest.raises(RuntimeError, match="one-time only"):
        bootstrap_admin("Second Admin", "second@example.com", "valid-password-123", database_url)

    engine = create_engine(database_url)
    with Session(engine) as session:
        admins = session.scalars(select(User).where(User.role == "admin")).all()
        assert len(admins) == 1
        assert admins[0].email == "first@example.com"
    engine.dispose()


@pytest.mark.anyio
async def test_production_cookie_is_secure(auth_engine, monkeypatch) -> None:
    monkeypatch.setenv("KOSTARA_ENV", "production")
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(auth_engine)),
        base_url="https://test",
        headers={"Origin": "https://test"},
    ) as client:
        await client.post(
            "/auth/register",
            json={
                "name": "Secure Account",
                "email": "secure@example.com",
                "password": "valid-password-123",
            },
        )
        response = await client.post(
            "/auth/login",
            json={"email": "secure@example.com", "password": "valid-password-123"},
        )

    cookie = response.headers["set-cookie"].lower()
    assert response.status_code == 200
    assert "secure" in cookie
    assert "httponly" in cookie

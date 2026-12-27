import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import User, UserEvent
from tests.test_moderation import (  # noqa: F401
    anyio_backend,
    clients,
    owner_client,
    owner_environment,
    submitted_listing,
    version_of,
)

pytestmark = pytest.mark.anyio
OWNER_A, OWNER_B, ADMIN = 1, 2, 3
SEEKER = {"name": "Sari", "email": "Sari@Example.com", "role": "seeker"}


async def sign_in(app, email: str, password: str) -> httpx.AsyncClient:
    client = httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
        headers={"Origin": "http://test"},
    )
    response = await client.post("/auth/login", json={"email": email, "password": password})
    if response.status_code == 200:
        client.headers["X-CSRF-Token"] = response.json()["csrf_token"]
    return client


def owner_body(**changes) -> dict[str, object]:
    return {"name": "Owner A", "email": "owner-a@example.com", "role": "owner"} | changes


async def test_only_admins_search_and_filter_accounts(clients) -> None:  # noqa: F811
    owner, admin = clients
    assert (await owner.get("/admin/accounts")).status_code == 403
    for method, path in [
        ("POST", "/admin/accounts"),
        ("PATCH", f"/admin/accounts/{OWNER_B}"),
        ("POST", f"/admin/accounts/{OWNER_B}/reset-password"),
    ]:
        assert (await owner.request(method, path, json=SEEKER)).status_code == 403
        no_token = await admin.request(method, path, json=SEEKER, headers={"X-CSRF-Token": ""})
        assert no_token.status_code == 403

    everyone = await admin.get("/admin/accounts", params={"limit": 2})
    assert everyone.headers["cache-control"] == "private, no-store"
    assert [user["id"] for user in everyone.json()["data"]] == [ADMIN, OWNER_B]
    assert everyone.json()["pagination"] == {"page": 1, "limit": 2, "total": 3, "pages": 2}
    assert "password" not in str(everyone.json()).replace("must_change_password", "")
    found = (await admin.get("/admin/accounts", params={"q": "OWNER-a", "role": "admin"})).json()
    assert found["data"] == []
    assert found["role_counts"] == {"seeker": 0, "owner": 1, "admin": 0}
    assert (await admin.get("/admin/accounts", params={"q": "%"})).json()["data"] == []
    disabled = await admin.get("/admin/accounts", params={"status": "disabled"})
    assert disabled.json()["pagination"]["total"] == 0


async def test_temporary_password_must_be_replaced(clients, owner_environment) -> None:  # noqa: F811
    _owner, admin = clients
    engine, app, _storage = owner_environment
    created = await admin.post("/admin/accounts", json=SEEKER)
    assert created.status_code == 201
    password = created.json()["temporary_password"]
    assert created.json()["user"]["email"] == "sari@example.com"
    assert (await admin.post("/admin/accounts", json=SEEKER)).status_code == 409

    sari = await sign_in(app, "sari@example.com", password)
    assert (await sari.get("/users/me")).json()["must_change_password"] is True
    blocked = await sari.patch("/users/me", json={"name": "Sari B"})
    assert (blocked.status_code, blocked.json()["detail"]) == (403, "Password change required")
    changed = await sari.post(
        "/users/me/password",
        json={"current_password": password, "new_password": "password-milik-sari"},
    )
    assert changed.status_code == 204
    assert (await sari.patch("/users/me", json={"name": "Sari B"})).status_code == 200

    user_id = created.json()["user"]["id"]
    reset = await admin.post(f"/admin/accounts/{user_id}/reset-password")
    assert reset.json()["temporary_password"] != password
    assert (await sari.get("/users/me")).status_code == 401
    old = await sign_in(app, "sari@example.com", "password-milik-sari")
    assert (await old.get("/users/me")).status_code == 401
    new = await sign_in(app, "sari@example.com", reset.json()["temporary_password"])
    assert (await new.get("/users/me")).json()["must_change_password"] is True

    with Session(engine) as session:
        events = session.scalars(select(UserEvent).order_by(UserEvent.id)).all()
        assert [(event.actor_id, event.user_id, event.action) for event in events] == [
            (ADMIN, user_id, "created"),
            (ADMIN, user_id, "password_reset"),
        ]


async def test_temporary_password_hides_contact_details(clients) -> None:  # noqa: F811
    owner, admin = clients
    property_id = await submitted_listing(owner)
    await admin.post(
        f"/admin/properties/{property_id}/approve",
        json={"version": await version_of(admin, property_id)},
    )
    assert (await admin.get(f"/properties/{property_id}")).json()["contact_phone"]
    created = (await admin.post("/admin/accounts", json=SEEKER)).json()
    admin.cookies.clear()
    await admin.post(
        "/auth/login",
        json={"email": "sari@example.com", "password": created["temporary_password"]},
    )
    assert (await admin.get(f"/properties/{property_id}")).json()["contact_phone"] is None


async def test_access_changes_hide_and_restore_listings(clients, owner_environment) -> None:  # noqa: F811
    owner, admin = clients
    engine, _app, _storage = owner_environment
    property_id = await submitted_listing(owner)
    await admin.post(
        f"/admin/properties/{property_id}/approve",
        json={"version": await version_of(admin, property_id)},
    )
    url = f"/admin/accounts/{OWNER_A}"

    async def is_public() -> bool:
        detail = (await admin.get(f"/properties/{property_id}")).status_code == 200
        listed = (await admin.get("/properties")).json()["pagination"]["total"] == 1
        facilities = bool((await admin.get("/facilities")).json()["data"])
        assert detail == listed == facilities
        return detail

    assert await is_public()
    listed = (await admin.get("/admin/accounts", params={"q": "owner-a"})).json()["data"][0]
    assert listed["live_listings"] == 1
    assert (await admin.patch(url, json={"status": "disabled"})).status_code == 200
    assert (await owner.get("/users/me")).status_code == 401
    assert not await is_public()
    assert (await admin.patch(url, json=owner_body(status="active"))).status_code == 200
    assert await is_public()
    assert (await admin.patch(url, json=owner_body(role="seeker"))).status_code == 200
    assert not await is_public()
    assert (await admin.patch(url, json=owner_body())).status_code == 200
    assert await is_public()

    with Session(engine) as session:
        events = session.scalars(select(UserEvent).order_by(UserEvent.id)).all()
        assert [(event.action, event.from_role, event.to_role) for event in events] == [
            ("disabled", None, None),
            ("enabled", None, None),
            ("role_changed", "owner", "seeker"),
            ("role_changed", "seeker", "owner"),
        ]


async def test_account_rules(clients, owner_environment) -> None:  # noqa: F811
    _owner, admin = clients
    engine, _app, _storage = owner_environment
    own = f"/admin/accounts/{ADMIN}"
    assert (await admin.patch(own, json=SEEKER)).status_code == 409
    assert (await admin.post(f"{own}/reset-password")).status_code == 409
    assert (await admin.patch("/admin/accounts/99", json=SEEKER)).status_code == 404
    assert (await admin.patch(f"/admin/accounts/{OWNER_A}", json={"name": None})).status_code == 422
    url = f"/admin/accounts/{OWNER_A}"
    taken = await admin.patch(url, json=owner_body(email="owner-b@example.com"))
    assert (taken.status_code, taken.json()["detail"]) == (409, "Email already registered")

    with Session(engine) as session:
        waiting = session.get(User, OWNER_A)
        waiting.status, waiting.rejection_reason = "rejected", "Data kurang"
        session.commit()
    assert (await admin.patch(url, json=owner_body(status="disabled"))).status_code == 409
    assert (await admin.patch(url, json=owner_body(status="active"))).status_code == 409
    changed = await admin.patch(url, json=owner_body(role="seeker"))
    assert (changed.json()["role"], changed.json()["status"]) == ("seeker", "active")


async def test_admin_who_lost_access_cannot_finish_an_action(
    clients, owner_environment  # noqa: F811
) -> None:
    """Two admins act at once: the second one waits for the lock and is then refused."""
    _owner, admin = clients
    engine, app, _storage = owner_environment
    created = (await admin.post("/admin/accounts", json=SEEKER | {"role": "admin"})).json()
    second = await sign_in(app, "sari@example.com", created["temporary_password"])
    await second.post(
        "/users/me/password",
        json={
            "current_password": created["temporary_password"],
            "new_password": "password-milik-sari",
        },
    )
    lock = Session.scalars

    def lose_access_first(session, statement, *args, **kwargs):
        if getattr(statement, "_for_update_arg", None) is not None:
            session.get(User, created["user"]["id"]).role = "seeker"
            session.flush()
        return lock(session, statement, *args, **kwargs)

    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(Session, "scalars", lose_access_first)
        refused = await second.patch(f"/admin/accounts/{ADMIN}", json=SEEKER)
    assert refused.status_code == 403
    with Session(engine) as session:
        assert session.get(User, ADMIN).role == "admin"

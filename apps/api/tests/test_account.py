import httpx
import pytest

from tests.test_moderation import (  # noqa: F401
    anyio_backend,
    clients,
    owner_client,
    owner_environment,
)

pytestmark = pytest.mark.anyio
PASSWORD = "valid-password-123"
NEW_PASSWORD = "another-password-456"


async def sign_in(app, password: str) -> httpx.AsyncClient:
    client = httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
        headers={"Origin": "http://test"},
    )
    response = await client.post(
        "/auth/login", json={"email": "owner-a@example.com", "password": password}
    )
    if response.status_code == 200:
        client.headers["X-CSRF-Token"] = response.json()["csrf_token"]
    return client


async def test_email_change_needs_password_and_unique_email(clients) -> None:  # noqa: F811
    owner, _admin = clients
    assert (await owner.patch("/users/me", json={"name": "Nama Baru"})).json()["name"] == (
        "Nama Baru"
    )
    same = await owner.patch("/users/me", json={"name": "A", "email": "OWNER-A@example.com"})
    assert same.status_code == 200

    body = {"name": "A", "email": "Baru@Example.com"}
    assert (await owner.patch("/users/me", json=body)).status_code == 403
    wrong = await owner.patch("/users/me", json=body | {"current_password": "salah"})
    assert wrong.status_code == 403
    taken = {"name": "A", "email": "owner-b@example.com", "current_password": PASSWORD}
    assert (await owner.patch("/users/me", json=taken)).status_code == 409
    changed = await owner.patch("/users/me", json=body | {"current_password": PASSWORD})
    assert changed.json()["email"] == "baru@example.com"


async def test_password_change_ends_other_sessions(clients, owner_environment) -> None:  # noqa: F811
    owner, _admin = clients
    _engine, app, _storage = owner_environment
    other = await sign_in(app, PASSWORD)
    url, body = "/users/me/password", {"current_password": PASSWORD, "new_password": NEW_PASSWORD}

    no_token = await owner.post(url, json=body, headers={"X-CSRF-Token": ""})
    assert no_token.status_code == 403
    assert (await owner.post(url, json=body | {"new_password": "pendek"})).status_code == 422
    assert (await owner.post(url, json=body | {"new_password": PASSWORD})).status_code == 422
    assert (await owner.post(url, json=body | {"current_password": "salah"})).status_code == 403
    assert (await other.get("/users/me")).status_code == 200

    assert (await owner.post(url, json=body)).status_code == 204
    assert (await owner.get("/users/me")).status_code == 200
    assert (await other.get("/users/me")).status_code == 401
    assert (await (await sign_in(app, PASSWORD)).get("/users/me")).status_code == 401
    assert (await (await sign_in(app, NEW_PASSWORD)).get("/users/me")).status_code == 200


async def test_password_attempts_are_limited(clients) -> None:  # noqa: F811
    owner, _admin = clients
    body = {"current_password": "salah", "new_password": NEW_PASSWORD}
    codes = [(await owner.post("/users/me/password", json=body)).status_code for _ in range(6)]
    assert codes == [403] * 5 + [429]

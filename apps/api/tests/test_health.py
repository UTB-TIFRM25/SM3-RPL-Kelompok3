from unittest.mock import Mock

import httpx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError

from app.main import create_app


@pytest.mark.anyio
async def test_health_reports_database_ready() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(engine)),
        base_url="http://test",
    ) as client:
        response = await client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "dependencies": {"database": "ok"}}
    engine.dispose()


@pytest.mark.anyio
async def test_health_does_not_report_ready_when_database_is_unavailable() -> None:
    engine = Mock()
    engine.connect.side_effect = OperationalError("SELECT 1", {}, Exception("connection refused"))

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(engine)),
        base_url="http://test",
    ) as client:
        response = await client.get("/health")

    assert response.status_code == 503
    assert response.json() == {
        "detail": {"status": "not_ready", "dependencies": {"database": "unavailable"}}
    }
    assert "connection refused" not in response.text
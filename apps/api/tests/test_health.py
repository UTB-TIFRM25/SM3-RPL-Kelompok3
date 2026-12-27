from unittest.mock import Mock

import httpx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.db.models import Facility, Property, PropertyPhoto, Room, RoomType
from app.main import create_app
from app.seed_demo import seed_demo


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


@pytest.fixture
def public_catalog():
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)

    with Session(engine) as session:
        wifi = Facility(name="Wi-Fi")
        parking = Facility(name="Parkir")
        ensuite = Facility(name="Kamar mandi dalam")
        standard = RoomType(name="Standard", price_amount=1500000)
        compact = RoomType(name="Compact", price_amount=700000)
        approved = Property(
            name="Rumah Rindang",
            description="Kamar terang dekat area kampus.",
            area="Dago, Coblong",
            address_text="Jalan contoh, Bandung",
            price_amount=1500000,
            price_period="month",
            currency="IDR",
            status="approved",
            is_demo=True,
            facilities=[wifi, parking],
            room_types=[standard, compact],
            photos=[
                PropertyPhoto(
                    legacy_url="https://images.unsplash.com/photo-1616486338812-3dadae4b4ace",
                    alt_text="Kamar kos dengan cahaya alami",
                )
            ],
        )
        approved_weekly = Property(
            name="Paviliun Selatan",
            description="Kamar kos dekat transportasi umum.",
            area="Buahbatu",
            price_amount=450000,
            price_period="week",
            currency="IDR",
            status="approved",
            facilities=[wifi, ensuite],
            room_types=[
                RoomType(
                    name="Single",
                    price_amount=450000,
                )
            ],
        )
        cheap = Property(
            name="Compact Selatan",
            description="Kamar hemat dekat kampus.",
            area="Coblong",
            price_amount=500000,
            price_period="month",
            currency="IDR",
            status="approved",
            room_types=[RoomType(name="Hemat", price_amount=500000)],
        )
        pending = Property(
            name="Jangan Tampilkan",
            description="Listing menunggu moderasi.",
            area="Dago",
            price_amount=700000,
            price_period="month",
            currency="IDR",
            status="pending_review",
            facilities=[wifi, parking],
        )
        session.add_all([approved, approved_weekly, cheap, pending])
        session.flush()
        session.add_all(
            [
                Room(
                    property_id=approved.id,
                    room_type_id=standard.id,
                    label=f"A-{unit:02d}",
                    availability_status=status,
                )
                for unit, status in enumerate(
                    ("available", "available", "occupied", "needs_reconciliation"), 1
                )
            ]
            + [
                Room(
                    property_id=approved_weekly.id,
                    room_type_id=approved_weekly.room_types[0].id,
                    label=f"B-{unit:02d}",
                    availability_status=status,
                )
                for unit, status in enumerate(("available", "occupied"), 1)
            ]
        )
        session.commit()
        ids = {
            "approved": approved.id,
            "weekly": approved_weekly.id,
            "cheap": cheap.id,
            "pending": pending.id,
            "wifi": wifi.id,
            "parking": parking.id,
            "ensuite": ensuite.id,
        }

    yield engine, ids
    engine.dispose()


@pytest.mark.anyio
async def test_public_list_filters_approved_properties_by_period_area_and_all_facilities(
    public_catalog,
) -> None:
    engine, ids = public_catalog
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(engine)), base_url="http://test"
    ) as client:
        response = await client.get(
            "/properties",
            params=[
                ("area", "dago"),
                ("min_price", "1000000"),
                ("max_price", "2000000"),
                ("price_period", "month"),
                ("facility_ids", str(ids["wifi"])),
                ("facility_ids", str(ids["parking"])),
            ],
        )

    assert response.status_code == 200
    body = response.json()
    assert body["pagination"] == {"page": 1, "limit": 12, "total": 1, "pages": 1}
    assert [item["id"] for item in body["data"]] == [ids["approved"]]
    assert body["data"][0]["available_rooms"] == 2
    assert body["data"][0]["is_demo"] is True

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(engine)), base_url="http://test"
    ) as client:
        weekly = await client.get(
            "/properties",
            params={"min_price": 100000, "max_price": 700000, "price_period": "week"},
        )

    assert weekly.status_code == 200
    assert [item["id"] for item in weekly.json()["data"]] == [ids["weekly"]]


@pytest.mark.anyio
async def test_public_keyword_search_matches_facilities_but_hides_pending_listings(
    public_catalog,
) -> None:
    engine, ids = public_catalog
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(engine)), base_url="http://test"
    ) as client:
        by_facility = await client.get("/properties", params={"q": "Wi-Fi"})
        by_pending_name = await client.get("/properties", params={"q": "Jangan Tampilkan"})

    assert by_facility.status_code == by_pending_name.status_code == 200
    assert {item["id"] for item in by_facility.json()["data"]} == {
        ids["approved"],
        ids["weekly"],
    }
    assert by_pending_name.json()["pagination"]["total"] == 0


@pytest.mark.anyio
async def test_public_search_sorts_and_paginates_deterministically(public_catalog) -> None:
    engine, ids = public_catalog
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(engine)), base_url="http://test"
    ) as client:
        first_page = await client.get("/properties", params={"sort": "price_asc", "limit": 1})
        descending_without_period = await client.get(
            "/properties", params={"sort": "price_desc"}
        )
        second_page = await client.get(
            "/properties",
            params={"sort": "price_asc", "price_period": "month", "limit": 1, "page": 2},
        )

    assert first_page.status_code == descending_without_period.status_code == 422
    assert second_page.status_code == 200
    assert second_page.json()["data"][0]["id"] == ids["approved"]
    assert second_page.json()["pagination"]["total"] == 2


@pytest.mark.anyio
async def test_price_filters_and_sort_use_matching_room_type_prices_once(public_catalog) -> None:
    engine, ids = public_catalog
    with Session(engine) as session:
        tied = Property(
            name="Paviliun Harga Sama",
            description="Listing harga setara.",
            area="Dago",
            price_amount=700000,
            price_period="month",
            currency="IDR",
            status="approved",
            room_types=[
                RoomType(name="Hemat", price_amount=700000),
                RoomType(name="Premium", price_amount=1200000),
            ],
        )
        session.add(tied)
        session.commit()
        tied_id = tied.id

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(engine)), base_url="http://test"
    ) as client:
        filtered = await client.get(
            "/properties",
            params={
                "min_price": 600000,
                "max_price": 800000,
                "price_period": "month",
                "sort": "price_asc",
            },
        )
        above_cheapest = await client.get(
            "/properties", params={"min_price": 1000000, "price_period": "month", "q": "Paviliun"}
        )
        sorted_all = await client.get(
            "/properties", params={"price_period": "month", "sort": "price_asc"}
        )
        sorted_desc = await client.get(
            "/properties", params={"price_period": "month", "sort": "price_desc"}
        )
        sorted_weekly = await client.get(
            "/properties", params={"price_period": "week", "sort": "price_asc"}
        )

    filtered_body = filtered.json()
    assert (
        filtered.status_code
        == sorted_all.status_code
        == sorted_desc.status_code
        == sorted_weekly.status_code
        == 200
    )
    assert [item["id"] for item in filtered_body["data"]] == [ids["approved"], tied_id]
    assert [item["price_amount"] for item in filtered_body["data"]] == [700000, 700000]
    # The range shows why a listing matches when only its pricier room is in the filter.
    assert [
        (item["id"], item["price_amount"], item["price_max_amount"])
        for item in above_cheapest.json()["data"]
    ] == [(tied_id, 700000, 1200000)]
    assert filtered_body["pagination"]["total"] == 2
    assert len({item["id"] for item in filtered_body["data"]}) == 2
    assert [item["price_amount"] for item in sorted_all.json()["data"]] == [
        500000,
        700000,
        700000,
    ]
    assert [item["price_amount"] for item in sorted_desc.json()["data"]] == [
        700000,
        700000,
        500000,
    ]
    assert [item["id"] for item in sorted_weekly.json()["data"]] == [ids["weekly"]]


@pytest.mark.anyio
async def test_public_api_rejects_invalid_ranges_limits_and_facility_ids(public_catalog) -> None:
    engine, ids = public_catalog
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(engine)), base_url="http://test"
    ) as client:
        missing_period = await client.get("/properties", params={"min_price": 100})
        inverted_range = await client.get(
            "/properties", params={"min_price": 900, "max_price": 100, "price_period": "month"}
        )
        oversized_page = await client.get("/properties", params={"limit": 25})
        unknown_facility = await client.get("/properties", params={"facility_ids": 9999})
        listing = await client.get("/properties")

    assert missing_period.status_code == 422
    assert inverted_range.status_code == 422
    assert oversized_page.status_code == 422
    assert unknown_facility.status_code == 422
    assert ids["pending"] not in {item["id"] for item in listing.json()["data"]}


@pytest.mark.anyio
async def test_public_detail_hides_non_approved_and_facilities_only_include_public_catalog(
    public_catalog,
) -> None:
    engine, ids = public_catalog
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=create_app(engine)), base_url="http://test"
    ) as client:
        detail = await client.get(f"/properties/{ids['approved']}")
        pending = await client.get(f"/properties/{ids['pending']}")
        missing = await client.get("/properties/9999")
        facilities = await client.get("/facilities")

    assert detail.status_code == 200
    assert detail.json()["photos"] == []
    standard = next(room for room in detail.json()["rooms"] if room["name"] == "Standard")
    assert standard["quantity_available"] == 2
    assert standard["quantity_total"] == 4
    assert detail.json()["address_text"] is None
    assert detail.headers["cache-control"] == "private, no-store"
    assert pending.status_code == missing.status_code == 404
    assert {facility["name"] for facility in facilities.json()["data"]} == {
        "Wi-Fi",
        "Parkir",
        "Kamar mandi dalam",
    }


def test_demo_seed_requires_explicit_development_environment(monkeypatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://kostara@192.168.1.19:5443/kostara")
    monkeypatch.delenv("KOSTARA_ENV", raising=False)
    monkeypatch.delenv("KOSTARA_ALLOW_REMOTE_DEMO_SEED", raising=False)

    with pytest.raises(SystemExit, match="KOSTARA_ENV=development"):
        seed_demo()


def test_remote_demo_seed_requires_explicit_opt_in(monkeypatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://kostara@192.168.1.19:5443/kostara")
    monkeypatch.setenv("KOSTARA_ENV", "development")
    monkeypatch.delenv("KOSTARA_ALLOW_REMOTE_DEMO_SEED", raising=False)

    with pytest.raises(SystemExit, match="local database"):
        seed_demo()


def test_compose_database_host_is_allowed_in_development(monkeypatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://kostara@db:5432/kostara")
    monkeypatch.setenv("KOSTARA_ENV", "development")
    monkeypatch.delenv("KOSTARA_ALLOW_REMOTE_DEMO_SEED", raising=False)
    monkeypatch.setattr(
        "app.seed_demo.create_engine",
        lambda *args, **kwargs: (_ for _ in ()).throw(RuntimeError("engine requested")),
    )

    with pytest.raises(RuntimeError, match="engine requested"):
        seed_demo()

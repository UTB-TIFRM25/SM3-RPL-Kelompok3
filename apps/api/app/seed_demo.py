import os
from urllib.parse import urlsplit

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.db.models import Facility, Property, PropertyPhoto, Room, RoomType
from app.main import DEFAULT_DATABASE_URL

SAMPLE_PROPERTIES = (
    {
        "name": "Paviliun Dago Rindang",
        "description": (
            "Kamar terang dengan area bersama yang teduh, dekat jalur kampus dan kedai lokal."
        ),
        "area": "Dago, Coblong",
        "address_text": "Dago, Bandung",
        "latitude": -6.885,
        "longitude": 107.6137,
        "price_amount": 1450000,
        "price_period": "month",
        "facilities": ["Wi-Fi", "Parkir", "Furnished"],
        "rooms": (4, 2),
        "photo_url": "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=85",
        "photo_alt": "Kamar kos contoh dengan furnitur kayu dan cahaya alami",
    },
    {
        "name": "Rumah Sora Ciumbuleuit",
        "description": (
            "Pilihan kamar privat dengan jendela lebar dan suasana lingkungan yang tenang."
        ),
        "area": "Ciumbuleuit, Coblong",
        "address_text": "Ciumbuleuit, Bandung",
        "latitude": -6.8747,
        "longitude": 107.6045,
        "price_amount": 1850000,
        "price_period": "month",
        "facilities": ["Wi-Fi", "Kamar mandi dalam", "Furnished"],
        "rooms": (3, 1),
        "photo_url": "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=85",
        "photo_alt": "Kamar contoh dengan jendela besar dan interior terang",
    },
    {
        "name": "Pondok Pagi Setiabudi",
        "description": (
            "Kamar sederhana yang tertata, dengan meja belajar dan akses mudah ke area Setiabudi."
        ),
        "area": "Gegerkalong, Sukasari",
        "address_text": "Gegerkalong, Bandung",
        "latitude": -6.87,
        "longitude": 107.589,
        "price_amount": 950000,
        "price_period": "month",
        "facilities": ["Wi-Fi", "Furnished"],
        "rooms": (5, 3),
        "photo_url": "https://images.unsplash.com/photo-1615874694520-474822394e73?auto=format&fit=crop&w=1200&q=85",
        "photo_alt": "Kamar contoh dengan tempat tidur dan meja kerja",
    },
    {
        "name": "Kost Taman Siliwangi",
        "description": "Hunian contoh dengan parkir dan kamar mandi dalam di kawasan Tamansari.",
        "area": "Tamansari, Bandung Wetan",
        "address_text": "Tamansari, Bandung",
        "latitude": -6.9005,
        "longitude": 107.6085,
        "price_amount": 1150000,
        "price_period": "month",
        "facilities": ["Wi-Fi", "Parkir", "Kamar mandi dalam"],
        "rooms": (6, 3),
        "photo_url": "https://images.unsplash.com/photo-1616486029423-aaa4789e8c9a?auto=format&fit=crop&w=1200&q=85",
        "photo_alt": "Kamar contoh bernuansa kayu dengan cahaya matahari",
    },
)


def seed_demo() -> int:
    if os.getenv("KOSTARA_ENV") != "development":
        raise SystemExit("Demo data is only allowed when KOSTARA_ENV=development")

    database_url = os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL)
    database_host = urlsplit(database_url).hostname
    is_local = database_host in {"localhost", "127.0.0.1", "::1"}
    is_compose_service = database_host == "db"
    allow_remote = os.getenv("KOSTARA_ALLOW_REMOTE_DEMO_SEED") == "1"
    if not is_local and not is_compose_service and not allow_remote:
        raise SystemExit("Demo data is only allowed in a local database")

    engine = create_engine(database_url, pool_pre_ping=True)
    created = 0
    with Session(engine) as session:
        facility_cache = {
            facility.name: facility for facility in session.scalars(select(Facility)).all()
        }
        for sample in SAMPLE_PROPERTIES:
            existing = session.scalar(
                select(Property.id).where(
                    Property.name == sample["name"], Property.is_demo.is_(True)
                )
            )
            if existing:
                continue

            facilities = []
            for name in sample["facilities"]:
                facility = facility_cache.get(name)
                if facility is None:
                    facility = Facility(name=name)
                    session.add(facility)
                    session.flush()
                    facility_cache[name] = facility
                facilities.append(facility)

            total, available = sample["rooms"]
            property_record = Property(
                name=sample["name"],
                description=sample["description"],
                area=sample["area"],
                address_text=sample["address_text"],
                latitude=sample["latitude"],
                longitude=sample["longitude"],
                price_amount=sample["price_amount"],
                price_period=sample["price_period"],
                currency="IDR",
                status="approved",
                is_demo=True,
                facilities=facilities,
            )
            room_type = RoomType(
                name="Kamar standar",
                price_amount=sample["price_amount"],
            )
            property_record.room_types.append(room_type)
            property_record.rooms.extend(
                Room(
                    property=property_record,
                    room_type=room_type,
                    label=f"Kamar {unit:02d}",
                    availability_status="available" if unit <= available else "occupied",
                )
                for unit in range(1, total + 1)
            )
            property_record.photos.append(
                PropertyPhoto(
                    legacy_url=sample["photo_url"],
                    alt_text=sample["photo_alt"],
                )
            )
            session.add(property_record)
            created += 1
        session.commit()

    engine.dispose()
    return created


if __name__ == "__main__":
    print(f"Added {seed_demo()} demo listings.")

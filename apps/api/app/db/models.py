from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

property_facilities = Table(
    "property_facilities",
    Base.metadata,
    Column("property_id", ForeignKey("properties.id", ondelete="CASCADE"), primary_key=True),
    Column(
        "facility_id", ForeignKey("facilities.id", ondelete="CASCADE"), primary_key=True, index=True
    ),
)


class Property(Base):
    __tablename__ = "properties"
    __table_args__ = (
        CheckConstraint("price_amount >= 0", name="ck_properties_price_nonnegative"),
        CheckConstraint(
            "price_period IN ('day', 'week', 'month')", name="ck_properties_price_period"
        ),
        CheckConstraint(
            "status IN ('draft', 'pending_review', 'approved', 'rejected', "
            "'needs_revision', 'archived')",
            name="ck_properties_status",
        ),
        Index("ix_properties_public_updated", "status", "updated_at", "id"),
        Index("ix_properties_area", "area"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text)
    area: Mapped[str] = mapped_column(String(120))
    address_text: Mapped[str | None] = mapped_column(String(240), nullable=True)
    price_amount: Mapped[int] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(String(3), default="IDR", server_default="IDR")
    price_period: Mapped[str] = mapped_column(String(8), default="month", server_default="month")
    status: Mapped[str] = mapped_column(String(24), index=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    last_availability_update_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    facilities: Mapped[list["Facility"]] = relationship(
        secondary=property_facilities, back_populates="properties"
    )
    rooms: Mapped[list["Room"]] = relationship(
        back_populates="property", cascade="all, delete-orphan"
    )
    photos: Mapped[list["PropertyPhoto"]] = relationship(
        back_populates="property", cascade="all, delete-orphan", order_by="PropertyPhoto.sort_order"
    )


class Facility(Base):
    __tablename__ = "facilities"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True)

    properties: Mapped[list[Property]] = relationship(
        secondary=property_facilities, back_populates="facilities"
    )


class Room(Base):
    __tablename__ = "rooms"
    __table_args__ = (
        CheckConstraint("quantity_total >= 0", name="ck_rooms_quantity_total_nonnegative"),
        CheckConstraint("quantity_available >= 0", name="ck_rooms_quantity_available_nonnegative"),
        CheckConstraint(
            "quantity_available <= quantity_total", name="ck_rooms_quantity_available_lte_total"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    property_id: Mapped[int] = mapped_column(
        ForeignKey("properties.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(100))
    quantity_total: Mapped[int] = mapped_column(Integer)
    quantity_available: Mapped[int] = mapped_column(Integer)

    property: Mapped[Property] = relationship(back_populates="rooms")


class PropertyPhoto(Base):
    __tablename__ = "property_photos"

    id: Mapped[int] = mapped_column(primary_key=True)
    property_id: Mapped[int] = mapped_column(
        ForeignKey("properties.id", ondelete="CASCADE"), index=True
    )
    image_url: Mapped[str] = mapped_column(String(500))
    alt_text: Mapped[str] = mapped_column(String(240))
    sort_order: Mapped[int] = mapped_column(Integer, default=0, server_default="0")

    property: Mapped[Property] = relationship(back_populates="photos")

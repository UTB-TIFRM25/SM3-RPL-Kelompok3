from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator

PricePeriod = Literal["day", "week", "month"]
RoomStatus = Literal["available", "occupied", "maintenance", "needs_reconciliation", "retired"]


def _clean_required(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("This field is required")
    return cleaned


class FacilityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class PropertySummary(BaseModel):
    id: int
    name: str
    description: str
    area: str
    address_text: str | None = None
    price_amount: int = Field(ge=0)
    currency: str
    price_period: PricePeriod
    available_rooms: int = Field(ge=0)
    facilities: list[FacilityOut]
    photo_url: HttpUrl | None
    photo_alt: str | None
    updated_at: datetime
    last_availability_update_at: datetime | None
    is_demo: bool


class PropertyDetail(PropertySummary):
    photos: list["PhotoOut"]
    rooms: list["RoomOut"]


class PhotoOut(BaseModel):
    url: HttpUrl
    alt: str


class RoomOut(BaseModel):
    name: str
    price_amount: int = Field(ge=0)
    quantity_total: int = Field(ge=0)
    quantity_available: int = Field(ge=0)


class RoomTypeInput(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    price_amount: int = Field(ge=0)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        return _clean_required(value)


class PropertyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    description: str = Field(min_length=1, max_length=10000)
    area: str = Field(min_length=1, max_length=120)
    address_text: str | None = Field(default=None, max_length=240)
    price_period: PricePeriod
    room_types: list[RoomTypeInput] = Field(min_length=1, max_length=50)
    facility_ids: list[int] = Field(default_factory=list, max_length=50)

    @field_validator("name", "description", "area")
    @classmethod
    def clean_required(cls, value: str) -> str:
        return _clean_required(value)

    @field_validator("address_text")
    @classmethod
    def clean_address(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class PropertyUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, min_length=1, max_length=10000)
    area: str | None = Field(default=None, min_length=1, max_length=120)
    address_text: str | None = Field(default=None, max_length=240)
    price_period: PricePeriod | None = None
    facility_ids: list[int] | None = Field(default=None, max_length=50)

    @field_validator("name", "description", "area")
    @classmethod
    def clean_optional_required(cls, value: str | None) -> str | None:
        return _clean_required(value) if value is not None else None

    @field_validator("address_text")
    @classmethod
    def clean_optional_address(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class RoomTypeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    price_amount: int | None = Field(default=None, ge=0)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        return _clean_required(value) if value is not None else None


class RoomCreate(BaseModel):
    room_type_id: int = Field(gt=0)
    label: str = Field(min_length=1, max_length=100)

    @field_validator("label")
    @classmethod
    def clean_label(cls, value: str) -> str:
        return _clean_required(value)


class RoomUpdate(BaseModel):
    label: str | None = Field(default=None, min_length=1, max_length=100)
    availability_status: RoomStatus | None = None

    @field_validator("label")
    @classmethod
    def clean_optional_label(cls, value: str | None) -> str | None:
        return _clean_required(value) if value is not None else None


class OwnerRoomOut(BaseModel):
    id: int
    room_type_id: int
    label: str
    availability_status: RoomStatus


class OwnerRoomTypeOut(BaseModel):
    id: int
    name: str
    price_amount: int
    rooms: list[OwnerRoomOut]


class OwnerPhotoOut(BaseModel):
    id: int
    alt_text: str
    created_at: datetime


class ModerationApproval(BaseModel):
    version: int = Field(ge=0)


class ModerationObjection(ModerationApproval):
    reason: str = Field(min_length=1, max_length=500)

    @field_validator("reason")
    @classmethod
    def clean_reason(cls, value: str) -> str:
        return _clean_required(value)


class PaginationOut(BaseModel):
    page: int
    limit: int
    total: int
    pages: int


class PropertyPage(BaseModel):
    data: list[PropertySummary]
    pagination: PaginationOut


class FacilityPage(BaseModel):
    data: list[FacilityOut]

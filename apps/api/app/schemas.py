from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl

PricePeriod = Literal["day", "week", "month"]


class FacilityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class PropertySummary(BaseModel):
    id: int
    name: str
    description: str
    area: str
    address_text: str | None
    price_amount: int = Field(ge=0)
    currency: str
    price_period: PricePeriod
    available_rooms: int = Field(ge=0)
    facilities: list[FacilityOut]
    photo_url: HttpUrl | None
    photo_alt: str | None
    updated_at: datetime
    is_demo: bool


class PropertyDetail(PropertySummary):
    photos: list["PhotoOut"]
    rooms: list["RoomOut"]


class PhotoOut(BaseModel):
    url: HttpUrl
    alt: str


class RoomOut(BaseModel):
    name: str
    quantity_total: int = Field(ge=0)
    quantity_available: int = Field(ge=0)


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

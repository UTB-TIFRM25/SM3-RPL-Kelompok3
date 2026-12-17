import os
from collections import defaultdict
from datetime import UTC, datetime
from math import ceil
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from sqlalchemy import Engine, create_engine, func, or_, select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.auth import (
    SESSION_COOKIE_NAME,
    SESSION_LIFETIME,
    LoginRequest,
    ProfileUpdate,
    RegisterRequest,
    cookie_is_secure,
    enforce_csrf,
    enforce_rate_limit,
    enforce_same_origin,
    hash_password,
    new_session,
    token_hash,
    trusted_client_ip,
    verify_password,
)
from app.db.models import (
    AuthSession,
    Facility,
    Property,
    PropertyPhoto,
    Room,
    User,
    property_facilities,
)
from app.schemas import (
    FacilityOut,
    FacilityPage,
    PaginationOut,
    PricePeriod,
    PropertyDetail,
    PropertyPage,
    PropertySummary,
)

DEFAULT_DATABASE_URL = "postgresql+psycopg://kostara:local-dev-only@127.0.0.1:5432/kostara"


def create_app(engine: Engine | None = None) -> FastAPI:
    database_engine = engine or create_engine(
        os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL),
        pool_pre_ping=True,
    )
    app = FastAPI(title="Kostara API", version="0.1.0")
    app.state.database_engine = database_engine

    @app.get("/health", tags=["health"])
    def health() -> dict[str, object]:
        try:
            with database_engine.connect() as connection:
                connection.execute(text("SELECT 1"))
        except SQLAlchemyError:
            raise HTTPException(
                status_code=503,
                detail={"status": "not_ready", "dependencies": {"database": "unavailable"}},
            ) from None

        return {"status": "ok", "dependencies": {"database": "ok"}}

    @app.get("/properties", response_model=PropertyPage, tags=["properties"])
    def list_properties(
        q: str | None = Query(default=None, max_length=100),
        area: str | None = Query(default=None, max_length=120),
        min_price: int | None = Query(default=None, ge=0),
        max_price: int | None = Query(default=None, ge=0),
        price_period: PricePeriod | None = None,
        facility_ids: list[int] | None = Query(default=None),
        sort: Literal["newest", "price_asc", "price_desc"] = "newest",
        page: int = Query(default=1, ge=1),
        limit: int = Query(default=12, ge=1, le=24),
    ) -> PropertyPage:
        if min_price is not None and max_price is not None and min_price > max_price:
            raise HTTPException(status_code=422, detail="min_price must not exceed max_price")
        if (min_price is not None or max_price is not None) and price_period is None:
            raise HTTPException(
                status_code=422, detail="price_period is required with a price range"
            )

        conditions = [Property.status == "approved"]
        if q:
            pattern = f"%{q.strip().replace('%', r'\%').replace('_', r'\_')}%"
            conditions.append(
                or_(
                    Property.name.ilike(pattern, escape="\\"),
                    Property.area.ilike(pattern, escape="\\"),
                    Property.facilities.any(Facility.name.ilike(pattern, escape="\\")),
                )
            )
        if area:
            area_pattern = f"%{area.strip().replace('%', r'\%').replace('_', r'\_')}%"
            conditions.append(Property.area.ilike(area_pattern, escape="\\"))
        if price_period:
            conditions.append(Property.price_period == price_period)
        if min_price is not None:
            conditions.append(Property.price_amount >= min_price)
        if max_price is not None:
            conditions.append(Property.price_amount <= max_price)

        with Session(database_engine) as session:
            selected_facilities = sorted(set(facility_ids or []))
            if any(facility_id < 1 for facility_id in selected_facilities):
                raise HTTPException(
                    status_code=422, detail="facility_ids must be positive integers"
                )
            if selected_facilities:
                found_ids = set(
                    session.scalars(
                        select(Facility.id).where(Facility.id.in_(selected_facilities))
                    ).all()
                )
                if found_ids != set(selected_facilities):
                    raise HTTPException(status_code=422, detail="Unknown facility_ids")
                matching_properties = (
                    select(property_facilities.c.property_id)
                    .where(property_facilities.c.facility_id.in_(selected_facilities))
                    .group_by(property_facilities.c.property_id)
                    .having(
                        func.count(func.distinct(property_facilities.c.facility_id))
                        == len(selected_facilities)
                    )
                )
                conditions.append(Property.id.in_(matching_properties))

            total = (
                session.scalar(select(func.count()).select_from(Property).where(*conditions)) or 0
            )
            ordering = {
                "newest": (Property.updated_at.desc(), Property.id.desc()),
                "price_asc": (Property.price_amount.asc(), Property.id.asc()),
                "price_desc": (Property.price_amount.desc(), Property.id.desc()),
            }[sort]
            properties = session.scalars(
                select(Property)
                .where(*conditions)
                .order_by(*ordering)
                .offset((page - 1) * limit)
                .limit(limit)
            ).all()
            summaries = _property_summaries(session, properties)

        return PropertyPage(
            data=summaries,
            pagination=PaginationOut(
                page=page,
                limit=limit,
                total=total,
                pages=ceil(total / limit) if total else 0,
            ),
        )

    @app.get("/properties/{property_id}", response_model=PropertyDetail, tags=["properties"])
    def get_property(property_id: int) -> PropertyDetail:
        with Session(database_engine) as session:
            property_record = session.scalar(
                select(Property).where(Property.id == property_id, Property.status == "approved")
            )
            if property_record is None:
                raise HTTPException(status_code=404, detail="Property not found")

            summary = _property_summaries(session, [property_record])[0]
            photos = session.scalars(
                select(PropertyPhoto)
                .where(PropertyPhoto.property_id == property_id)
                .order_by(PropertyPhoto.sort_order, PropertyPhoto.id)
            ).all()
            rooms = session.scalars(
                select(Room).where(Room.property_id == property_id).order_by(Room.name, Room.id)
            ).all()

            return PropertyDetail(
                **summary.model_dump(),
                photos=[{"url": photo.image_url, "alt": photo.alt_text} for photo in photos],
                rooms=[
                    {
                        "name": room.name,
                        "quantity_total": room.quantity_total,
                        "quantity_available": room.quantity_available,
                    }
                    for room in rooms
                ],
            )

    @app.get("/facilities", response_model=FacilityPage, tags=["facilities"])
    def list_facilities() -> FacilityPage:
        with Session(database_engine) as session:
            facilities = session.scalars(
                select(Facility)
                .join(property_facilities, property_facilities.c.facility_id == Facility.id)
                .join(Property, Property.id == property_facilities.c.property_id)
                .where(Property.status == "approved")
                .distinct()
                .order_by(Facility.name)
            ).all()
            return FacilityPage(
                data=[FacilityOut.model_validate(facility) for facility in facilities]
            )

    @app.post("/auth/register", status_code=201, tags=["auth"])
    def register(
        payload: RegisterRequest, request: Request, response: Response
    ) -> dict[str, object]:
        enforce_same_origin(request)
        response.headers["Cache-Control"] = "no-store"
        client_ip = trusted_client_ip(request)
        enforce_rate_limit("register", client_ip, limit=10)
        with Session(database_engine) as session:
            if session.scalar(select(User.id).where(User.email == payload.email)) is not None:
                raise HTTPException(status_code=409, detail="Email already registered")
            user = User(
                name=payload.name,
                email=payload.email,
                password_hash=hash_password(payload.password),
                role=payload.role,
                status="pending_owner" if payload.role == "owner" else "active",
            )
            session.add(user)
            try:
                session.commit()
            except IntegrityError:
                session.rollback()
                raise HTTPException(status_code=409, detail="Email already registered") from None
            return _user_payload(user)

    @app.post("/auth/login", tags=["auth"])
    def login(payload: LoginRequest, request: Request, response: Response) -> dict[str, object]:
        enforce_same_origin(request)
        enforce_rate_limit("login", payload.email, limit=5)
        with Session(database_engine) as session:
            user = session.scalar(select(User).where(User.email == payload.email))
            if (
                user is None
                or not verify_password(payload.password, user.password_hash)
                or user.status in {"disabled", "locked"}
            ):
                if user is None:
                    verify_password(payload.password, None)
                raise HTTPException(status_code=401, detail="Email or password is incorrect")
            auth_session, raw_token, csrf_token = new_session(user)
            session.add(auth_session)
            session.commit()
            response.set_cookie(
                SESSION_COOKIE_NAME,
                raw_token,
                max_age=int(SESSION_LIFETIME.total_seconds()),
                httponly=True,
                secure=cookie_is_secure(),
                samesite="lax",
                path="/",
            )
            response.headers["Cache-Control"] = "no-store"
            return {"user": _user_payload(user), "csrf_token": csrf_token}

    def current_user(request: Request) -> User:
        raw_token = request.cookies.get(SESSION_COOKIE_NAME)
        if not raw_token:
            raise HTTPException(status_code=401, detail="Authentication required")
        with Session(database_engine) as session:
            auth_session = session.scalar(
                select(AuthSession).where(AuthSession.token_hash == token_hash(raw_token))
            )
            if auth_session is None:
                raise HTTPException(status_code=401, detail="Authentication required")
            expires_at = auth_session.expires_at
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=UTC)
            if expires_at <= datetime.now(UTC):
                session.delete(auth_session)
                session.commit()
                raise HTTPException(status_code=401, detail="Authentication required")
            user = session.get(User, auth_session.user_id)
            if user is None or user.status in {"disabled", "locked"}:
                raise HTTPException(status_code=401, detail="Authentication required")
            request.state.auth_session_id = auth_session.id
            request.state.csrf_token = auth_session.csrf_token
            return User(
                id=user.id,
                name=user.name,
                email=user.email,
                role=user.role,
                status=user.status,
            )

    def csrf_user(request: Request, user: User = Depends(current_user)) -> User:
        enforce_csrf(request, request.state.csrf_token)
        return user

    def admin_csrf(request: Request, user: User = Depends(current_user)) -> User:
        if user.role != "admin":
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        enforce_csrf(request, request.state.csrf_token)
        return user

    def approved_owner(user: User = Depends(current_user)) -> User:
        if user.role != "owner" or user.status != "active":
            raise HTTPException(status_code=403, detail="Approved owner account required")
        return user

    @app.get("/auth/csrf", tags=["auth"])
    def get_csrf_token(
        request: Request, response: Response, user: User = Depends(current_user)
    ) -> dict[str, str]:
        del user
        response.headers["Cache-Control"] = "no-store"
        return {"csrf_token": request.state.csrf_token}

    @app.post("/auth/logout", status_code=204, tags=["auth"])
    def logout(request: Request, response: Response, user: User = Depends(csrf_user)) -> Response:
        del user
        with Session(database_engine) as session:
            auth_session = session.get(AuthSession, request.state.auth_session_id)
            if auth_session is not None:
                session.delete(auth_session)
                session.commit()
        response.delete_cookie(
            SESSION_COOKIE_NAME,
            path="/",
            secure=cookie_is_secure(),
            httponly=True,
            samesite="lax",
        )
        response.status_code = 204
        return response

    @app.get("/users/me", tags=["auth"])
    def get_me(response: Response, user: User = Depends(current_user)) -> dict[str, object]:
        response.headers["Cache-Control"] = "no-store"
        return _user_payload(user)

    @app.patch("/users/me", tags=["auth"])
    def update_me(payload: ProfileUpdate, user: User = Depends(csrf_user)) -> dict[str, object]:
        with Session(database_engine) as session:
            persisted = session.get(User, user.id)
            if persisted is None:
                raise HTTPException(status_code=401, detail="Authentication required")
            persisted.name = payload.name
            session.commit()
            session.refresh(persisted)
            return _user_payload(persisted)

    @app.post("/admin/users/{user_id}/approve-owner", tags=["auth"])
    def approve_owner(user_id: int, admin: User = Depends(admin_csrf)) -> dict[str, object]:
        del admin
        with Session(database_engine) as session:
            user = session.get(User, user_id)
            if user is None or user.role != "owner" or user.status != "pending_owner":
                raise HTTPException(status_code=404, detail="Pending owner not found")
            user.status = "active"
            session.commit()
            session.refresh(user)
            return _user_payload(user)

    @app.get("/owner/properties", tags=["owner"])
    def list_owner_properties(owner: User = Depends(approved_owner)) -> list[dict[str, object]]:
        with Session(database_engine) as session:
            properties = session.scalars(
                select(Property).where(Property.owner_id == owner.id).order_by(Property.id)
            ).all()
            return [_owner_property_payload(property_record) for property_record in properties]

    @app.get("/owner/properties/{property_id}", tags=["owner"])
    def get_owner_property(
        property_id: int, owner: User = Depends(approved_owner)
    ) -> dict[str, object]:
        with Session(database_engine) as session:
            property_record = session.scalar(
                select(Property).where(
                    Property.id == property_id,
                    Property.owner_id == owner.id,
                )
            )
            if property_record is None:
                raise HTTPException(status_code=404, detail="Property not found")
            return _owner_property_payload(property_record)

    return app


def _property_summaries(session: Session, properties: list[Property]) -> list[PropertySummary]:
    property_ids = [property_record.id for property_record in properties]
    if not property_ids:
        return []

    facilities_by_property: dict[int, list[FacilityOut]] = defaultdict(list)
    facility_rows = session.execute(
        select(property_facilities.c.property_id, Facility.id, Facility.name)
        .join(Facility, Facility.id == property_facilities.c.facility_id)
        .where(property_facilities.c.property_id.in_(property_ids))
        .order_by(Facility.name)
    )
    for property_id, facility_id, name in facility_rows:
        facilities_by_property[property_id].append(FacilityOut(id=facility_id, name=name))

    available_by_property = dict(
        session.execute(
            select(Room.property_id, func.coalesce(func.sum(Room.quantity_available), 0))
            .where(Room.property_id.in_(property_ids))
            .group_by(Room.property_id)
        ).all()
    )
    photos_by_property: dict[int, PropertyPhoto] = {}
    photo_rows = session.scalars(
        select(PropertyPhoto)
        .where(PropertyPhoto.property_id.in_(property_ids))
        .order_by(PropertyPhoto.sort_order, PropertyPhoto.id)
    ).all()
    for photo in photo_rows:
        photos_by_property.setdefault(photo.property_id, photo)

    summaries = []
    for property_record in properties:
        photo = photos_by_property.get(property_record.id)
        summaries.append(
            PropertySummary(
                id=property_record.id,
                name=property_record.name,
                description=property_record.description,
                area=property_record.area,
                address_text=property_record.address_text,
                price_amount=property_record.price_amount,
                currency=property_record.currency,
                price_period=property_record.price_period,
                available_rooms=available_by_property.get(property_record.id, 0),
                facilities=facilities_by_property[property_record.id],
                photo_url=photo.image_url if photo else None,
                photo_alt=photo.alt_text if photo else None,
                updated_at=property_record.updated_at,
                is_demo=property_record.is_demo,
            )
        )
    return summaries


def _user_payload(user: User) -> dict[str, object]:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "status": user.status,
    }


def _owner_property_payload(property_record: Property) -> dict[str, object]:
    return {
        "id": property_record.id,
        "owner_id": property_record.owner_id,
        "name": property_record.name,
        "area": property_record.area,
        "price_amount": property_record.price_amount,
        "price_period": property_record.price_period,
        "status": property_record.status,
    }


app = create_app()

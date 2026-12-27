import logging
import os
import uuid
from collections import defaultdict
from collections.abc import Callable
from datetime import UTC, datetime
from math import ceil, cos, radians, sqrt
from pathlib import PurePath
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, Response
from sqlalchemy import Engine, and_, create_engine, delete, func, or_, select, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, aliased
from starlette.concurrency import run_in_threadpool

from app.areas import AreaNotFound, AreaUnavailable, NominatimAreas, suggest_places
from app.auth import (
    SESSION_COOKIE_NAME,
    SESSION_LIFETIME,
    AccountCreate,
    AccountUpdate,
    LoginRequest,
    PasswordChange,
    ProfileUpdate,
    RegisterRequest,
    RejectOwnerRequest,
    ResubmitOwnerRequest,
    cookie_is_secure,
    enforce_csrf,
    enforce_rate_limit,
    enforce_same_origin,
    hash_password,
    new_session,
    temporary_password,
    token_hash,
    trusted_client_ip,
    verify_password,
)
from app.db.models import (
    AuditEvent,
    AuthSession,
    Facility,
    ModerationEvent,
    Property,
    PropertyPhoto,
    Room,
    RoomType,
    User,
    UserEvent,
    property_facilities,
)
from app.photo_validation import InvalidPhoto, validate_photo
from app.schemas import (
    FacilityOut,
    FacilityPage,
    Latitude,
    LocationOut,
    Longitude,
    ModerationApproval,
    ModerationObjection,
    PaginationOut,
    PricePeriod,
    PropertyCreate,
    PropertyDetail,
    PropertyPage,
    PropertySummary,
    PropertyUpdate,
    RoomCreate,
    RoomTypeInput,
    RoomTypeUpdate,
    RoomUpdate,
)
from app.storage import PhotoStorage, configured_photo_storage

DEFAULT_DATABASE_URL = "postgresql+psycopg://kostara:local-dev-only@127.0.0.1:5432/kostara"
logger = logging.getLogger(__name__)
# Listings disappear from the public pages while their owner has no owner access.
SEARCH_RADII_KM = (1, 3, 5, 10)
KM_PER_DEGREE = 111.195
# Public locations snap to a 1/200 degree grid (0.005), up to about 400 m from the real one.
APPROXIMATE_STEPS = 200
PUBLIC_LISTING = and_(
    Property.status == "approved",
    or_(
        Property.owner_id.is_(None),
        Property.owner_id.in_(
            select(User.id).where(User.role == "owner", User.status == "active")
        ),
    ),
)
# All a user with a temporary password may do.
PASSWORD_CHANGE_ROUTES = {
    ("GET", "/users/me"),
    ("GET", "/auth/csrf"),
    ("POST", "/auth/logout"),
    ("POST", "/users/me/password"),
}


def create_app(
    engine: Engine | None = None,
    photo_storage: PhotoStorage | None = None,
    area_lookup: Callable[[float, float], str] | None = None,
) -> FastAPI:
    database_engine = engine or create_engine(
        os.getenv("DATABASE_URL", DEFAULT_DATABASE_URL),
        pool_pre_ping=True,
    )
    app = FastAPI(title="Kostara API", version="0.1.0")
    app.state.database_engine = database_engine
    app.state.photo_storage = (
        photo_storage if photo_storage is not None else configured_photo_storage()
    )
    app.state.area_lookup = area_lookup or NominatimAreas()

    @app.middleware("http")
    async def private_owner_responses(request: Request, call_next):
        response = await call_next(request)
        if request.url.path.startswith(("/owner/", "/admin/")):
            response.headers["Cache-Control"] = "private, no-store"
        return response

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
        lat: Latitude | None = None,
        lng: Longitude | None = None,
        radius_km: int | None = None,
        sort: Literal["newest", "price_asc", "price_desc", "distance"] = "newest",
        page: int = Query(default=1, ge=1),
        limit: int = Query(default=12, ge=1, le=24),
    ) -> PropertyPage:
        if min_price is not None and max_price is not None and min_price > max_price:
            raise HTTPException(status_code=422, detail="min_price must not exceed max_price")
        if (min_price is not None or max_price is not None) and price_period is None:
            raise HTTPException(
                status_code=422, detail="price_period is required with a price range"
            )
        if sort in {"price_asc", "price_desc"} and price_period is None:
            raise HTTPException(
                status_code=422, detail="price_period is required for price sorting"
            )

        origin = (lat, lng) if lat is not None and lng is not None else None
        if (lat is None) != (lng is None):
            raise HTTPException(status_code=422, detail="lat and lng must be sent together")
        if origin is None and (radius_km is not None or sort == "distance"):
            raise HTTPException(
                status_code=422, detail="lat and lng are required for distance search"
            )
        if radius_km is not None and radius_km not in SEARCH_RADII_KM:
            raise HTTPException(status_code=422, detail="radius_km must be 1, 3, 5, or 10")

        conditions = [PUBLIC_LISTING]
        distance_squared = _distance_squared(
            origin or (0, 0),
            func.round(Property.latitude * APPROXIMATE_STEPS) / APPROXIMATE_STEPS,
            func.round(Property.longitude * APPROXIMATE_STEPS) / APPROXIMATE_STEPS,
        )
        if radius_km is not None:
            conditions.append(distance_squared <= radius_km**2)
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
        matching_type = select(RoomType.id).where(RoomType.property_id == Property.id)
        if min_price is not None:
            matching_type = matching_type.where(RoomType.price_amount >= min_price)
        if max_price is not None:
            matching_type = matching_type.where(RoomType.price_amount <= max_price)
        if min_price is not None or max_price is not None:
            conditions.append(matching_type.exists())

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
            matching_price = select(func.min(RoomType.price_amount)).where(
                RoomType.property_id == Property.id
            )
            if min_price is not None:
                matching_price = matching_price.where(RoomType.price_amount >= min_price)
            if max_price is not None:
                matching_price = matching_price.where(RoomType.price_amount <= max_price)
            ordering = {
                "newest": (Property.updated_at.desc(), Property.id.desc()),
                "price_asc": (
                    matching_price.scalar_subquery().asc(),
                    Property.id.asc(),
                ),
                "price_desc": (
                    matching_price.scalar_subquery().desc(),
                    Property.id.desc(),
                ),
                "distance": (distance_squared.asc().nulls_last(), Property.id.asc()),
            }[sort]
            properties = session.scalars(
                select(Property)
                .where(*conditions)
                .order_by(*ordering)
                .offset((page - 1) * limit)
                .limit(limit)
            ).all()
            summaries = _property_summaries(session, properties, app.state.photo_storage)
            if origin:
                for summary, property_record in zip(summaries, properties, strict=True):
                    if location := _location(property_record, exact=False):
                        squared = _distance_squared(origin, location.lat, location.lng)
                        summary.distance_km = round(sqrt(squared), 1)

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
    def get_property(property_id: int, request: Request, response: Response) -> PropertyDetail:
        response.headers["Cache-Control"] = "private, no-store"
        user = optional_active_user(request)
        with Session(database_engine) as session:
            property_record = session.scalar(
                select(Property).where(Property.id == property_id, PUBLIC_LISTING)
            )
            if property_record is None:
                raise HTTPException(status_code=404, detail="Property not found")

            summary = _property_summaries(session, [property_record], app.state.photo_storage)[0]
            photos = session.scalars(
                select(PropertyPhoto)
                .where(PropertyPhoto.property_id == property_id)
                .order_by(PropertyPhoto.sort_order, PropertyPhoto.id)
            ).all()
            room_counts = session.execute(
                select(
                    RoomType.id,
                    RoomType.name,
                    RoomType.price_amount,
                    func.count(Room.id).filter(Room.availability_status != "retired"),
                    func.count(Room.id).filter(Room.availability_status == "available"),
                )
                .outerjoin(
                    Room,
                    and_(Room.room_type_id == RoomType.id, Room.property_id == property_id),
                )
                .where(RoomType.property_id == property_id)
                .group_by(RoomType.id, RoomType.name)
                .order_by(RoomType.name, RoomType.id)
            ).all()

            return PropertyDetail(
                **(
                    summary.model_dump()
                    | {"address_text": property_record.address_text if user else None}
                ),
                location=_location(property_record, exact=user is not None),
                has_contact=property_record.contact_phone is not None,
                contact_phone=property_record.contact_phone if user else None,
                photos=[
                    {
                        "url": app.state.photo_storage.read_url(photo.storage_key),
                        "alt": photo.alt_text,
                    }
                    for photo in photos
                    if photo.storage_key and app.state.photo_storage is not None
                ],
                rooms=[
                    {
                        "name": name,
                        "price_amount": price_amount,
                        "quantity_total": total,
                        "quantity_available": available,
                    }
                    for _room_type_id, name, price_amount, total, available in room_counts
                ],
            )

    @app.get("/facilities", response_model=FacilityPage, tags=["facilities"])
    def list_facilities() -> FacilityPage:
        with Session(database_engine) as session:
            facilities = session.scalars(
                select(Facility)
                .join(property_facilities, property_facilities.c.facility_id == Facility.id)
                .join(Property, Property.id == property_facilities.c.property_id)
                .where(PUBLIC_LISTING)
                .distinct()
                .order_by(Facility.name)
            ).all()
            return FacilityPage(
                data=[FacilityOut.model_validate(facility) for facility in facilities]
            )

    @app.get("/areas", tags=["properties"])
    def list_areas(
        request: Request, q: str = Query(min_length=3, max_length=120)
    ) -> dict[str, object]:
        enforce_rate_limit("areas", trusted_client_ip(request), limit=120)
        try:
            return {"data": suggest_places(" ".join(q.lower().split()))}
        except AreaUnavailable:
            raise HTTPException(
                status_code=503, detail="Area suggestions are unavailable. Try again later."
            ) from None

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
            if (
                user.must_change_password
                and (request.method, request.url.path) not in PASSWORD_CHANGE_ROUTES
            ):
                raise HTTPException(status_code=403, detail="Password change required")
            request.state.auth_session_id = auth_session.id
            request.state.csrf_token = auth_session.csrf_token
            return User(
                id=user.id,
                name=user.name,
                email=user.email,
                role=user.role,
                status=user.status,
                rejection_reason=user.rejection_reason,
                must_change_password=user.must_change_password,
            )

    def csrf_user(request: Request, user: User = Depends(current_user)) -> User:
        enforce_csrf(request, request.state.csrf_token)
        return user

    def admin_user(user: User = Depends(current_user)) -> User:
        if user.role != "admin":
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user

    def admin_csrf(request: Request, user: User = Depends(admin_user)) -> User:
        enforce_csrf(request, request.state.csrf_token)
        return user

    def approved_owner(user: User = Depends(current_user)) -> User:
        if user.role != "owner" or user.status != "active":
            raise HTTPException(status_code=403, detail="Approved owner account required")
        return user

    def rejected_owner(user: User = Depends(current_user)) -> User:
        if user.role != "owner" or user.status != "rejected":
            raise HTTPException(status_code=403, detail="Rejected owner account required")
        return user

    def owner_csrf(request: Request, user: User = Depends(approved_owner)) -> User:
        enforce_csrf(request, request.state.csrf_token)
        return user

    def rejected_owner_csrf(
        request: Request, user: User = Depends(rejected_owner)
    ) -> User:
        enforce_csrf(request, request.state.csrf_token)
        return user

    def owned_property(session: Session, property_id: int, owner: User) -> Property:
        property_record = session.scalar(
            select(Property).where(
                Property.id == property_id,
                Property.owner_id == owner.id,
            )
        )
        if property_record is None:
            raise HTTPException(status_code=404, detail="Property not found")
        return property_record

    def require_active_owner(session: Session, owner: User) -> None:
        """Recheck under a lock: the account may be deleted while this request runs."""
        still_owner = session.scalar(
            select(User.id)
            .where(User.id == owner.id, User.role == "owner", User.status == "active")
            .with_for_update(read=True, key_share=True)
        )
        if still_owner is None:
            raise HTTPException(status_code=403, detail="Approved owner account required")

    def lock_owned_property(session: Session, property_id: int, owner: User) -> Property:
        property_record = session.scalar(
            select(Property)
            .where(Property.id == property_id, Property.owner_id == owner.id)
            .with_for_update()
        )
        if property_record is None:
            raise HTTPException(status_code=404, detail="Property not found")
        require_active_owner(session, owner)
        return property_record

    def selected_facilities(session: Session, facility_ids: list[int]) -> list[Facility]:
        facilities = list(
            session.scalars(select(Facility).where(Facility.id.in_(facility_ids))).all()
        )
        if len(facilities) != len(set(facility_ids)):
            raise HTTPException(status_code=422, detail="Unknown facility_ids")
        return facilities

    def record_change(
        session: Session,
        property_record: Property,
        actor: User,
        action: str,
        changed_fields: list[str],
    ) -> None:
        session.add(
            AuditEvent(
                actor_id=actor.id,
                property_id=property_record.id,
                action=action,
                changed_fields=sorted(set(changed_fields)),
            )
        )

    def require_storage() -> PhotoStorage:
        storage = app.state.photo_storage
        if storage is None:
            raise HTTPException(status_code=503, detail="Photo storage is not configured")
        return storage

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
            persisted = session.get(User, user.id, with_for_update=True)
            if persisted is None or persisted.deleted_at:
                raise HTTPException(status_code=401, detail="Authentication required")
            if persisted.role == "owner" and persisted.status == "rejected":
                raise HTTPException(
                    status_code=409,
                    detail="Update your profile through the owner resubmission form",
                )
            if payload.email and payload.email != persisted.email:
                enforce_rate_limit("password", str(user.id), limit=5)
                if not payload.current_password or not verify_password(
                    payload.current_password, persisted.password_hash
                ):
                    raise HTTPException(status_code=403, detail="Current password is incorrect")
                persisted.email = payload.email
            persisted.name = payload.name
            try:
                session.commit()
            except IntegrityError:
                session.rollback()
                raise HTTPException(status_code=409, detail="Email already registered") from None
            session.refresh(persisted)
            return _user_payload(persisted)

    @app.post("/users/me/password", status_code=204, tags=["auth"])
    def change_password(
        payload: PasswordChange, request: Request, user: User = Depends(csrf_user)
    ) -> None:
        enforce_rate_limit("password", str(user.id), limit=5)
        with Session(database_engine) as session:
            persisted = session.get(User, user.id, with_for_update=True)
            if persisted is None or not verify_password(
                payload.current_password, persisted.password_hash
            ):
                raise HTTPException(status_code=403, detail="Current password is incorrect")
            if payload.new_password == payload.current_password:
                raise HTTPException(status_code=422, detail="Choose a different password")
            persisted.password_hash = hash_password(payload.new_password)
            persisted.must_change_password = False
            session.execute(
                delete(AuthSession).where(
                    AuthSession.user_id == user.id,
                    AuthSession.id != request.state.auth_session_id,
                )
            )
            session.commit()

    @app.get("/admin/users", tags=["auth"])
    def list_pending_owners(
        response: Response,
        role: Literal["owner"] = "owner",
        status: Literal["pending_owner"] = "pending_owner",
        admin: User = Depends(admin_user),
    ) -> list[dict[str, object]]:
        del admin
        response.headers["Cache-Control"] = "private, no-store"
        with Session(database_engine) as session:
            users = session.scalars(
                select(User)
                .where(User.role == role, User.status == status)
                .order_by(User.id)
            ).all()
            return [
                {"id": user.id, "name": user.name, "email": user.email, "status": user.status}
                for user in users
            ]

    def record_account_event(
        session: Session, admin: User, user: User, action: str, **roles: str
    ) -> None:
        session.add(UserEvent(actor_id=admin.id, user_id=user.id, action=action, **roles))

    @app.post("/admin/users/{user_id}/approve-owner", tags=["auth"])
    def approve_owner(
        user_id: int, response: Response, admin: User = Depends(admin_csrf)
    ) -> dict[str, object]:
        response.headers["Cache-Control"] = "private, no-store"
        with Session(database_engine) as session:
            user = session.scalar(
                select(User)
                .where(
                    User.id == user_id,
                    User.role == "owner",
                    User.status == "pending_owner",
                )
                .with_for_update()
            )
            if user is None:
                raise HTTPException(status_code=404, detail="Pending owner not found")
            user.status = "active"
            record_account_event(session, admin, user, "owner_approved")
            session.commit()
            session.refresh(user)
            return _user_payload(user)

    @app.post("/admin/users/{user_id}/reject-owner", tags=["auth"])
    def reject_owner(
        user_id: int,
        payload: RejectOwnerRequest,
        response: Response,
        admin: User = Depends(admin_csrf),
    ) -> dict[str, object]:
        response.headers["Cache-Control"] = "private, no-store"
        with Session(database_engine) as session:
            user = session.scalar(
                select(User)
                .where(
                    User.id == user_id,
                    User.role == "owner",
                    User.status == "pending_owner",
                )
                .with_for_update()
            )
            if user is None:
                raise HTTPException(status_code=404, detail="Pending owner not found")
            user.status = "rejected"
            user.rejection_reason = payload.reason
            record_account_event(session, admin, user, "owner_rejected")
            session.commit()
            session.refresh(user)
            return _user_payload(user)

    def lock_account(session: Session, admin: User, user_id: int) -> User:
        """Lock the target and every active admin, so two admins cannot remove each other."""
        if user_id == admin.id:
            raise HTTPException(status_code=409, detail="Use your own account page")
        locked = {
            user.id: user
            for user in session.scalars(
                select(User)
                .where(
                    or_(
                        User.id == user_id,
                        and_(User.role == "admin", User.status == "active"),
                    )
                )
                .order_by(User.id)
                .with_for_update(key_share=True)
            )
        }
        # The acting admin stays active and cannot target themselves, so one admin always remains.
        if admin.id not in locked:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        if user_id not in locked or locked[user_id].deleted_at:
            raise HTTPException(status_code=404, detail="Account not found")
        return locked[user_id]

    def end_sessions(session: Session, user: User) -> None:
        session.execute(delete(AuthSession).where(AuthSession.user_id == user.id))

    @app.get("/admin/accounts", tags=["accounts"])
    def list_accounts(
        q: str | None = Query(default=None, max_length=100),
        role: Literal["seeker", "owner", "admin"] | None = None,
        status: Literal["active", "pending_owner", "rejected", "disabled"] | None = None,
        page: int = Query(default=1, ge=1),
        limit: int = Query(default=20, ge=1, le=50),
        admin: User = Depends(admin_user),
    ) -> dict[str, object]:
        del admin
        conditions = [User.deleted_at.is_(None)]
        if status:
            conditions.append(User.status == status)
        if q and q.strip():
            pattern = f"%{q.strip().replace('%', r'\%').replace('_', r'\_')}%"
            conditions.append(
                or_(User.name.ilike(pattern, escape="\\"), User.email.ilike(pattern, escape="\\"))
            )
        live_listings = (
            select(func.count())
            .select_from(Property)
            .where(Property.owner_id == User.id, Property.status == "approved")
            .scalar_subquery()
        )
        with Session(database_engine) as session:
            counts = dict.fromkeys(("seeker", "owner", "admin"), 0) | dict(
                session.execute(
                    select(User.role, func.count()).where(*conditions).group_by(User.role)
                ).all()
            )
            if role:
                conditions.append(User.role == role)
            rows = session.execute(
                select(User, live_listings)
                .where(*conditions)
                .order_by(User.id.desc())
                .offset((page - 1) * limit)
                .limit(limit)
            ).all()
            total = counts[role] if role else sum(counts.values())
            return {
                "data": [
                    _user_payload(user)
                    | {"live_listings": listings}
                    for user, listings in rows
                ],
                "role_counts": counts,
                "pagination": PaginationOut(
                    page=page, limit=limit, total=total, pages=ceil(total / limit)
                ).model_dump(),
            }

    @app.post("/admin/accounts", status_code=201, tags=["accounts"])
    def create_account(
        payload: AccountCreate, admin: User = Depends(admin_csrf)
    ) -> dict[str, object]:
        password = temporary_password()
        with Session(database_engine) as session:
            user = User(
                **payload.model_dump(),
                password_hash=hash_password(password),
                status="active",
                must_change_password=True,
            )
            session.add(user)
            try:
                session.flush()
            except IntegrityError:
                session.rollback()
                raise HTTPException(status_code=409, detail="Email already registered") from None
            record_account_event(session, admin, user, "created", to_role=user.role)
            session.commit()
            return {"user": _user_payload(user), "temporary_password": password}

    @app.patch("/admin/accounts/{user_id}", tags=["accounts"])
    def update_account(
        user_id: int, payload: AccountUpdate, admin: User = Depends(admin_csrf)
    ) -> dict[str, object]:
        with Session(database_engine) as session:
            user = lock_account(session, admin, user_id)
            name, email = payload.name or user.name, payload.email or user.email
            if (name, email) != (user.name, user.email):
                user.name, user.email = name, email
                record_account_event(session, admin, user, "updated")
                try:
                    session.flush()
                except IntegrityError:
                    session.rollback()
                    raise HTTPException(
                        status_code=409, detail="Email already registered"
                    ) from None
            if payload.role and payload.role != user.role:
                record_account_event(
                    session, admin, user, "role_changed", from_role=user.role, to_role=payload.role
                )
                user.role = payload.role
                if user.status in {"pending_owner", "rejected"}:
                    user.status = "active"
                    user.rejection_reason = None
            if payload.status and payload.status != user.status:
                if {payload.status, user.status} != {"active", "disabled"}:
                    raise HTTPException(
                        status_code=409, detail="Account status cannot be changed this way"
                    )
                user.status = payload.status
                record_account_event(
                    session, admin, user, "enabled" if payload.status == "active" else "disabled"
                )
                end_sessions(session, user)
            session.commit()
            return _user_payload(user)

    @app.post("/admin/accounts/{user_id}/reset-password", tags=["accounts"])
    def reset_password(user_id: int, admin: User = Depends(admin_csrf)) -> dict[str, object]:
        password = temporary_password()
        with Session(database_engine) as session:
            user = lock_account(session, admin, user_id)
            user.password_hash = hash_password(password)
            user.must_change_password = True
            end_sessions(session, user)
            record_account_event(session, admin, user, "password_reset")
            session.commit()
            return {"user": _user_payload(user), "temporary_password": password}

    @app.delete("/admin/accounts/{user_id}", status_code=204, tags=["accounts"])
    def delete_account(user_id: int, admin: User = Depends(admin_csrf)) -> None:
        with Session(database_engine) as session:
            user = lock_account(session, admin, user_id)
            listings = (
                select(Property)
                .where(Property.owner_id == user_id)
                .order_by(Property.id)
                .with_for_update()
            )
            # Listings first, like every owner request, so the two cannot deadlock.
            session.scalars(listings).all()
            record_account_event(session, admin, user, "deleted", from_role=user.role)
            user.name = "Akun dihapus"
            user.email = f"deleted-{user_id}@deleted.invalid"
            user.password_hash = hash_password(temporary_password())
            user.must_change_password = False
            user.rejection_reason = None
            user.status = "disabled"
            user.deleted_at = datetime.now(UTC)
            session.flush()
            # Read again: a listing may have been created while the account was being locked.
            for listing in session.scalars(listings):
                listing.contact_phone = None
                if listing.status != "archived":
                    listing.status = "archived"
                    record_change(session, listing, admin, "property.archived", ["status"])
            end_sessions(session, user)
            session.commit()

    @app.get("/admin/account-events", tags=["accounts"])
    def list_account_events(
        page: int = Query(default=1, ge=1),
        limit: int = Query(default=30, ge=1, le=50),
        admin: User = Depends(admin_user),
    ) -> dict[str, object]:
        del admin
        actor, target = aliased(User), aliased(User)
        with Session(database_engine) as session:
            total = session.scalar(select(func.count()).select_from(UserEvent)) or 0
            rows = session.execute(
                select(UserEvent, actor.name, target)
                .join(actor, actor.id == UserEvent.actor_id)
                .join(target, target.id == UserEvent.user_id)
                .order_by(UserEvent.id.desc())
                .offset((page - 1) * limit)
                .limit(limit)
            ).all()
            return {
                "data": [
                    {
                        "id": event.id,
                        "action": event.action,
                        "from_role": event.from_role,
                        "to_role": event.to_role,
                        "created_at": event.created_at,
                        "actor_name": actor_name,
                        "user_name": user.name,
                        "user_email": None if user.deleted_at else user.email,
                    }
                    for event, actor_name, user in rows
                ],
                "pagination": PaginationOut(
                    page=page, limit=limit, total=total, pages=ceil(total / limit)
                ).model_dump(),
            }

    @app.get("/admin/properties", tags=["moderation"])
    def list_moderation_properties(
        response: Response,
        status: Literal[
            "pending_review", "approved", "needs_revision", "rejected"
        ] = "pending_review",
        page: int = Query(default=1, ge=1),
        limit: int = Query(default=20, ge=1, le=50),
        admin: User = Depends(admin_user),
    ) -> dict[str, object]:
        del admin
        response.headers["Cache-Control"] = "private, no-store"
        # The review queue is first come, first served; other lists show recent changes first.
        order = (
            (Property.updated_at, Property.id)
            if status == "pending_review"
            else (Property.updated_at.desc(), Property.id.desc())
        )
        with Session(database_engine) as session:
            total = session.scalar(
                select(func.count()).select_from(Property).where(Property.status == status)
            )
            rows = session.execute(
                select(Property, User.name)
                .outerjoin(User, User.id == Property.owner_id)
                .where(Property.status == status)
                .order_by(*order)
                .offset((page - 1) * limit)
                .limit(limit)
            ).all()
            summaries = _property_summaries(
                session, [record for record, _name in rows], app.state.photo_storage
            )
            return {
                "data": [
                    summary.model_dump(mode="json") | {"status": status, "owner_name": owner_name}
                    for summary, (_record, owner_name) in zip(summaries, rows, strict=True)
                ],
                "pagination": PaginationOut(
                    page=page, limit=limit, total=total, pages=ceil(total / limit)
                ).model_dump(),
            }

    @app.get("/admin/properties/{property_id}", tags=["moderation"])
    def get_moderation_property(
        property_id: int, response: Response, admin: User = Depends(admin_user)
    ) -> dict[str, object]:
        del admin
        response.headers["Cache-Control"] = "private, no-store"
        with Session(database_engine) as session:
            property_record = session.scalar(
                select(Property).where(Property.id == property_id, Property.status != "draft")
            )
            if property_record is None:
                raise HTTPException(status_code=404, detail="Property not found")
            return _admin_property_payload(session, property_record, app.state.photo_storage)

    def moderate(
        property_id: int,
        admin: User,
        action: Literal["approve", "reject", "request_revision"],
        version: int,
        reason: str | None = None,
    ) -> dict[str, object]:
        allowed_from, to_status = {
            "approve": ({"pending_review"}, "approved"),
            "reject": ({"pending_review"}, "rejected"),
            "request_revision": ({"pending_review", "approved"}, "needs_revision"),
        }[action]
        with Session(database_engine) as session:
            property_record = session.scalar(
                select(Property)
                .where(Property.id == property_id, Property.status != "draft")
                .with_for_update()
            )
            if property_record is None:
                raise HTTPException(status_code=404, detail="Property not found")
            if (
                property_record.status not in allowed_from
                or _content_version(session, property_id) != version
            ):
                raise HTTPException(
                    status_code=409, detail="Property changed since it was opened"
                )
            if action == "approve":
                _require_reviewable(session, property_record)
            session.add(
                ModerationEvent(
                    property_id=property_id,
                    actor_id=admin.id,
                    action=action,
                    from_status=property_record.status,
                    to_status=to_status,
                    reason=reason,
                )
            )
            property_record.status = to_status
            session.commit()
            return _admin_property_payload(session, property_record, app.state.photo_storage)

    @app.post("/admin/properties/{property_id}/approve", tags=["moderation"])
    def approve_property(
        property_id: int, payload: ModerationApproval, admin: User = Depends(admin_csrf)
    ) -> dict[str, object]:
        return moderate(property_id, admin, "approve", payload.version)

    @app.post("/admin/properties/{property_id}/reject", tags=["moderation"])
    def reject_property(
        property_id: int, payload: ModerationObjection, admin: User = Depends(admin_csrf)
    ) -> dict[str, object]:
        return moderate(property_id, admin, "reject", payload.version, payload.reason)

    @app.post("/admin/properties/{property_id}/request-revision", tags=["moderation"])
    def request_property_revision(
        property_id: int, payload: ModerationObjection, admin: User = Depends(admin_csrf)
    ) -> dict[str, object]:
        return moderate(property_id, admin, "request_revision", payload.version, payload.reason)

    @app.post("/owner/account/resubmit", tags=["owner"])
    def resubmit_owner_account(
        payload: ResubmitOwnerRequest,
        owner: User = Depends(rejected_owner_csrf),
    ) -> dict[str, object]:
        with Session(database_engine) as session:
            persisted = session.scalar(
                select(User)
                .where(
                    User.id == owner.id,
                    User.role == "owner",
                    User.status == "rejected",
                )
                .with_for_update()
            )
            if persisted is None:
                raise HTTPException(status_code=409, detail="Owner account is no longer rejected")
            email_changed = payload.email != persisted.email
            if payload.name == persisted.name and not email_changed:
                raise HTTPException(
                    status_code=422,
                    detail="Change your name or email before resubmitting",
                )
            if email_changed:
                if not payload.current_password or not verify_password(
                    payload.current_password, persisted.password_hash
                ):
                    raise HTTPException(status_code=403, detail="Current password is incorrect")
                if session.scalar(
                    select(User.id).where(
                        User.email == payload.email,
                        User.id != persisted.id,
                    )
                ) is not None:
                    raise HTTPException(status_code=409, detail="Email already registered")
            persisted.name = payload.name
            persisted.email = payload.email
            persisted.status = "pending_owner"
            persisted.rejection_reason = None
            try:
                session.commit()
            except IntegrityError:
                session.rollback()
                raise HTTPException(status_code=409, detail="Email already registered") from None
            session.refresh(persisted)
            return _user_payload(persisted)

    @app.get("/owner/facilities", response_model=FacilityPage, tags=["owner"])
    def list_facility_catalog(owner: User = Depends(approved_owner)) -> FacilityPage:
        del owner
        with Session(database_engine) as session:
            facilities = session.scalars(select(Facility).order_by(Facility.name)).all()
            return FacilityPage(
                data=[FacilityOut.model_validate(facility) for facility in facilities]
            )

    @app.get("/owner/properties", tags=["owner"])
    def list_owner_properties(
        response: Response, owner: User = Depends(approved_owner)
    ) -> list[dict[str, object]]:
        response.headers["Cache-Control"] = "private, no-store"
        with Session(database_engine) as session:
            properties = session.scalars(
                select(Property).where(Property.owner_id == owner.id).order_by(Property.id)
            ).all()
            return [
                _owner_property_payload(session, property_record) for property_record in properties
            ]

    @app.get("/owner/properties/{property_id}", tags=["owner"])
    def get_owner_property(
        property_id: int, response: Response, owner: User = Depends(approved_owner)
    ) -> dict[str, object]:
        response.headers["Cache-Control"] = "private, no-store"
        with Session(database_engine) as session:
            property_record = owned_property(session, property_id, owner)
            return _owner_property_payload(session, property_record)

    def find_area(owner: User, latitude: float, longitude: float) -> str:
        """Call outside a transaction: the answer comes from another server."""
        enforce_rate_limit("area", str(owner.id), limit=30)
        try:
            return app.state.area_lookup(latitude, longitude)
        except AreaNotFound:
            raise HTTPException(
                status_code=422, detail="No area name in Indonesia for this point"
            ) from None
        except AreaUnavailable:
            raise HTTPException(
                status_code=503, detail="Area names are unavailable. Try again later."
            ) from None

    @app.get("/owner/area", tags=["owner"])
    def get_area(lat: Latitude, lng: Longitude, owner: User = Depends(approved_owner)):
        return {"area": find_area(owner, lat, lng)}

    @app.post("/owner/properties", status_code=201, tags=["owner"])
    def create_owner_property(
        payload: PropertyCreate, owner: User = Depends(owner_csrf)
    ) -> dict[str, object]:
        area = find_area(owner, payload.latitude, payload.longitude)
        with Session(database_engine) as session:
            require_active_owner(session, owner)
            property_record = Property(
                owner_id=owner.id,
                name=payload.name,
                description=payload.description,
                area=area,
                address_text=payload.address_text,
                contact_phone=payload.contact_phone,
                latitude=payload.latitude,
                longitude=payload.longitude,
                price_amount=min(room_type.price_amount for room_type in payload.room_types),
                price_period=payload.price_period,
                status="draft",
                is_demo=False,
                facilities=selected_facilities(session, payload.facility_ids),
            )
            property_record.room_types = [
                RoomType(name=room_type.name, price_amount=room_type.price_amount)
                for room_type in payload.room_types
            ]
            session.add(property_record)
            try:
                session.flush()
                record_change(
                    session,
                    property_record,
                    owner,
                    "property.created",
                    [
                        "name",
                        "description",
                        "area",
                        "address_text",
                        "contact_phone",
                        "latitude",
                        "longitude",
                        "price_period",
                        "room_types",
                        "facilities",
                    ],
                )
                session.commit()
            except IntegrityError:
                session.rollback()
                raise HTTPException(status_code=409, detail="Duplicate room type name") from None
            session.refresh(property_record)
            return _owner_property_payload(session, property_record)

    @app.patch("/owner/properties/{property_id}", tags=["owner"])
    def update_owner_property(
        property_id: int,
        payload: PropertyUpdate,
        owner: User = Depends(owner_csrf),
    ) -> dict[str, object]:
        fields = payload.model_dump(exclude_unset=True)
        if "latitude" in fields or "longitude" in fields:
            with Session(database_engine) as session:
                current = owned_property(session, property_id, owner)
                old_point = (current.latitude, current.longitude)
            point = (
                fields.get("latitude", old_point[0]),
                fields.get("longitude", old_point[1]),
            )
            if point != old_point and None not in point:
                fields["area"] = find_area(owner, *point)
        with Session(database_engine) as session:
            property_record = lock_owned_property(session, property_id, owner)
            if any(
                value is None
                and field in {"name", "description", "price_period", "facility_ids"}
                for field, value in fields.items()
            ):
                raise HTTPException(
                    status_code=422, detail="Required property fields cannot be null"
                )
            facility_ids = fields.pop("facility_ids", None)
            changed_fields = [
                field for field, value in fields.items() if getattr(property_record, field) != value
            ]
            submitted = property_record.status in {"pending_review", "approved"}
            if submitted and "contact_phone" in changed_fields and not fields["contact_phone"]:
                raise HTTPException(
                    status_code=422, detail="Submitted listings need a WhatsApp number"
                )
            moved = [field for field in ("latitude", "longitude") if field in changed_fields]
            if any(fields[field] is None for field in moved):
                raise HTTPException(status_code=422, detail="The map location cannot be removed")
            if moved and None not in point and "area" not in fields:
                raise HTTPException(status_code=409, detail="The location changed. Try again.")
            for field in changed_fields:
                setattr(property_record, field, fields[field])
            _require_whole_location(property_record)
            if facility_ids is not None and set(facility_ids) != {
                facility.id for facility in property_record.facilities
            }:
                if not facility_ids and submitted:
                    raise HTTPException(
                        status_code=422, detail="Submitted listings need at least one facility"
                    )
                property_record.facilities = selected_facilities(session, facility_ids)
                changed_fields.append("facilities")
            if changed_fields:
                _mark_content_changed(property_record)
                record_change(
                    session,
                    property_record,
                    owner,
                    "property.updated",
                    changed_fields,
                )
            session.commit()
            session.refresh(property_record)
            return _owner_property_payload(session, property_record)

    @app.post("/owner/properties/{property_id}/archive", tags=["owner"])
    def archive_owner_property(
        property_id: int, owner: User = Depends(owner_csrf)
    ) -> dict[str, object]:
        with Session(database_engine) as session:
            property_record = lock_owned_property(session, property_id, owner)
            if property_record.status == "archived":
                raise HTTPException(status_code=409, detail="Property is already archived")
            property_record.status = "archived"
            record_change(session, property_record, owner, "property.archived", ["status"])
            session.commit()
            return _owner_property_payload(session, property_record)

    @app.post("/owner/properties/{property_id}/room-types", status_code=201, tags=["owner"])
    def create_room_type(
        property_id: int,
        payload: RoomTypeInput,
        owner: User = Depends(owner_csrf),
    ) -> dict[str, object]:
        with Session(database_engine) as session:
            property_record = lock_owned_property(session, property_id, owner)
            room_type = RoomType(
                property_id=property_id,
                name=payload.name,
                price_amount=payload.price_amount,
            )
            session.add(room_type)
            try:
                session.flush()
                _sync_property_price(session, property_record)
                _mark_content_changed(property_record)
                record_change(
                    session,
                    property_record,
                    owner,
                    "room_type.created",
                    ["room_types", "room_types.name", "room_types.price_amount"],
                )
                session.commit()
            except IntegrityError:
                session.rollback()
                raise HTTPException(
                    status_code=409, detail="Room type name already exists"
                ) from None
            return {
                "id": room_type.id,
                "name": room_type.name,
                "price_amount": room_type.price_amount,
            }

    @app.patch("/owner/properties/{property_id}/room-types/{room_type_id}", tags=["owner"])
    def update_room_type(
        property_id: int,
        room_type_id: int,
        payload: RoomTypeUpdate,
        owner: User = Depends(owner_csrf),
    ) -> dict[str, object]:
        fields = payload.model_dump(exclude_unset=True)
        if not fields:
            raise HTTPException(status_code=422, detail="At least one field is required")
        if any(value is None for value in fields.values()):
            raise HTTPException(status_code=422, detail="Room type fields cannot be null")
        with Session(database_engine) as session:
            property_record = lock_owned_property(session, property_id, owner)
            room_type = session.scalar(
                select(RoomType).where(
                    RoomType.id == room_type_id,
                    RoomType.property_id == property_id,
                )
            )
            if room_type is None:
                raise HTTPException(status_code=404, detail="Room type not found")
            changed_fields = [
                field for field, value in fields.items() if getattr(room_type, field) != value
            ]
            for field in changed_fields:
                setattr(room_type, field, fields[field])
            if changed_fields:
                _sync_property_price(session, property_record)
                _mark_content_changed(property_record)
                record_change(
                    session,
                    property_record,
                    owner,
                    "room_type.updated",
                    [f"room_types.{field}" for field in changed_fields],
                )
            try:
                session.commit()
            except IntegrityError:
                session.rollback()
                raise HTTPException(
                    status_code=409, detail="Room type name already exists"
                ) from None
            return {
                "id": room_type.id,
                "name": room_type.name,
                "price_amount": room_type.price_amount,
            }

    @app.delete(
        "/owner/properties/{property_id}/room-types/{room_type_id}", status_code=204, tags=["owner"]
    )
    def delete_room_type(
        property_id: int,
        room_type_id: int,
        owner: User = Depends(owner_csrf),
    ) -> Response:
        with Session(database_engine) as session:
            property_record = lock_owned_property(session, property_id, owner)
            room_type = session.scalar(
                select(RoomType).where(
                    RoomType.id == room_type_id,
                    RoomType.property_id == property_id,
                )
            )
            if room_type is None:
                raise HTTPException(status_code=404, detail="Room type not found")
            if session.scalar(select(Room.id).where(Room.room_type_id == room_type_id).limit(1)):
                raise HTTPException(status_code=409, detail="Room type still has rooms")
            session.delete(room_type)
            _sync_property_price(session, property_record, excluded_type_id=room_type_id)
            _mark_content_changed(property_record)
            record_change(session, property_record, owner, "room_type.deleted", ["room_types"])
            session.commit()
        return Response(status_code=204)

    @app.post("/owner/properties/{property_id}/rooms", status_code=201, tags=["owner"])
    def create_room(
        property_id: int,
        payload: RoomCreate,
        owner: User = Depends(owner_csrf),
    ) -> dict[str, object]:
        with Session(database_engine) as session:
            property_record = lock_owned_property(session, property_id, owner)
            room_type = session.scalar(
                select(RoomType).where(
                    RoomType.id == payload.room_type_id,
                    RoomType.property_id == property_id,
                )
            )
            if room_type is None:
                raise HTTPException(status_code=404, detail="Room type not found")
            room = Room(
                property_id=property_id,
                room_type_id=room_type.id,
                label=payload.label,
                availability_status="available",
            )
            session.add(room)
            property_record.last_availability_update_at = datetime.now(UTC)
            record_change(
                session,
                property_record,
                owner,
                "room.created",
                ["rooms", "rooms.label", "rooms.availability_status"],
            )
            try:
                session.commit()
            except IntegrityError:
                session.rollback()
                raise HTTPException(status_code=409, detail="Room label already exists") from None
            session.refresh(room)
            return _owner_room_payload(room)

    @app.patch("/owner/properties/{property_id}/rooms/{room_id}", tags=["owner"])
    def update_room(
        property_id: int,
        room_id: int,
        payload: RoomUpdate,
        owner: User = Depends(owner_csrf),
    ) -> dict[str, object]:
        fields = payload.model_dump(exclude_unset=True)
        if not fields:
            raise HTTPException(status_code=422, detail="At least one field is required")
        if any(value is None for value in fields.values()):
            raise HTTPException(status_code=422, detail="Room fields cannot be null")
        with Session(database_engine) as session:
            property_record = lock_owned_property(session, property_id, owner)
            room = session.scalar(
                select(Room).where(Room.id == room_id, Room.property_id == property_id)
            )
            if room is None:
                raise HTTPException(status_code=404, detail="Room not found")
            if room.availability_status == "retired" and fields.get("availability_status") not in (
                None,
                "retired",
            ):
                raise HTTPException(status_code=409, detail="Retired rooms cannot be reactivated")
            changed_fields = [
                field for field, value in fields.items() if getattr(room, field) != value
            ]
            for field in changed_fields:
                setattr(room, field, fields[field])
            if "availability_status" in changed_fields:
                property_record.last_availability_update_at = datetime.now(UTC)
            if changed_fields:
                record_change(
                    session,
                    property_record,
                    owner,
                    "room.updated",
                    [f"rooms.{field}" for field in changed_fields],
                )
            try:
                session.commit()
            except IntegrityError:
                session.rollback()
                raise HTTPException(status_code=409, detail="Room label already exists") from None
            return _owner_room_payload(room)

    @app.post("/owner/properties/{property_id}/submit-review", tags=["owner"])
    def submit_review(property_id: int, owner: User = Depends(owner_csrf)) -> dict[str, object]:
        with Session(database_engine) as session:
            property_record = lock_owned_property(session, property_id, owner)
            _require_reviewable(session, property_record)
            if property_record.status not in {"draft", "rejected", "needs_revision"}:
                raise HTTPException(
                    status_code=409, detail="Property cannot be submitted for review"
                )
            property_record.status = "pending_review"
            record_change(session, property_record, owner, "property.submitted", ["status"])
            session.commit()
            return _owner_property_payload(session, property_record)

    @app.post("/owner/properties/{property_id}/photos", status_code=201, tags=["owner"])
    async def upload_photo(
        property_id: int,
        request: Request,
        owner: User = Depends(owner_csrf),
        filename: str = Header(alias="X-Photo-Filename"),
    ) -> dict[str, object]:
        media_type = request.headers.get("content-type", "")
        content = bytearray()
        async for chunk in request.stream():
            content.extend(chunk)
            if len(content) > 10 * 1024 * 1024:
                raise HTTPException(status_code=413, detail="Photo exceeds the 10 MB limit")
        if len(content) > 10 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="Photo exceeds the 10 MB limit")
        try:
            normalized_type = validate_photo(bytes(content), media_type, filename)
        except InvalidPhoto as error:
            raise HTTPException(status_code=422, detail=str(error)) from None
        with Session(database_engine) as session:
            owned_property(session, property_id, owner)
            if (
                session.scalar(
                    select(func.count())
                    .select_from(PropertyPhoto)
                    .where(PropertyPhoto.property_id == property_id)
                )
                >= 10
            ):
                raise HTTPException(status_code=422, detail="A listing may have at most 10 photos")
        storage = require_storage()
        extension = PurePath(filename).suffix.lower()
        key = f"properties/{property_id}/{uuid.uuid4().hex}{extension}"
        try:
            await run_in_threadpool(storage.put, key, bytes(content), normalized_type)
        except Exception as error:
            logger.error("Photo storage upload failed (%s)", type(error).__name__)
            raise HTTPException(status_code=502, detail="Photo storage is unavailable") from None

        try:
            with Session(database_engine) as session:
                property_record = lock_owned_property(session, property_id, owner)
                if (
                    session.scalar(
                        select(func.count())
                        .select_from(PropertyPhoto)
                        .where(PropertyPhoto.property_id == property_id)
                    )
                    >= 10
                ):
                    raise HTTPException(
                        status_code=422, detail="A listing may have at most 10 photos"
                    )
                photo = PropertyPhoto(
                    property_id=property_id,
                    storage_key=key,
                    alt_text=request.headers.get("X-Photo-Alt", "")[:240],
                    sort_order=session.scalar(
                        select(func.coalesce(func.max(PropertyPhoto.sort_order), -1)).where(
                            PropertyPhoto.property_id == property_id
                        )
                    )
                    + 1,
                )
                session.add(photo)
                _mark_content_changed(property_record)
                record_change(session, property_record, owner, "photo.created", ["photos"])
                session.commit()
                session.refresh(photo)
                return {
                    "id": photo.id,
                    "alt_text": photo.alt_text,
                    "created_at": photo.created_at,
                }
        except HTTPException:
            try:
                await run_in_threadpool(storage.delete, key)
            except Exception as error:
                logger.error("Photo upload cleanup failed (%s)", type(error).__name__)
            raise
        except Exception as error:
            try:
                await run_in_threadpool(storage.delete, key)
            except Exception as cleanup_error:
                logger.error("Photo upload cleanup failed (%s)", type(cleanup_error).__name__)
            logger.error("Photo metadata save failed (%s)", type(error).__name__)
            raise HTTPException(status_code=502, detail="Photo could not be saved") from None

    @app.delete(
        "/owner/properties/{property_id}/photos/{photo_id}", status_code=204, tags=["owner"]
    )
    def delete_photo(
        property_id: int,
        photo_id: int,
        owner: User = Depends(owner_csrf),
    ) -> Response:
        with Session(database_engine) as session:
            property_record = lock_owned_property(session, property_id, owner)
            photo = session.scalar(
                select(PropertyPhoto).where(
                    PropertyPhoto.id == photo_id,
                    PropertyPhoto.property_id == property_id,
                )
            )
            if photo is None:
                raise HTTPException(status_code=404, detail="Photo not found")
            storage = require_storage()
            key = photo.storage_key
            session.delete(photo)
            _mark_content_changed(property_record)
            record_change(session, property_record, owner, "photo.deleted", ["photos"])
            session.commit()
        if key:
            try:
                storage.delete(key)
            except Exception as error:
                logger.error("Photo storage delete failed (%s)", type(error).__name__)
        return Response(status_code=204)

    return app


def optional_active_user(request: Request) -> User | None:
    raw_token = request.cookies.get(SESSION_COOKIE_NAME)
    if not raw_token:
        return None
    with Session(request.app.state.database_engine) as session:
        auth_session = session.scalar(
            select(AuthSession).where(AuthSession.token_hash == token_hash(raw_token))
        )
        if auth_session is None:
            return None
        expires_at = auth_session.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=UTC)
        if expires_at <= datetime.now(UTC):
            return None
        user = session.get(User, auth_session.user_id)
        if user is None or user.status != "active" or user.must_change_password:
            return None
        return User(
            id=user.id,
            name=user.name,
            email=user.email,
            role=user.role,
            status=user.status,
        )


def _property_summaries(
    session: Session,
    properties: list[Property],
    storage: PhotoStorage | None,
) -> list[PropertySummary]:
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
            select(Room.property_id, func.count(Room.id))
            .where(
                Room.property_id.in_(property_ids),
                Room.availability_status == "available",
            )
            .group_by(Room.property_id)
        ).all()
    )
    prices_by_property = {
        property_id: (lowest, highest)
        for property_id, lowest, highest in session.execute(
            select(
                RoomType.property_id,
                func.min(RoomType.price_amount),
                func.max(RoomType.price_amount),
            )
            .where(RoomType.property_id.in_(property_ids))
            .group_by(RoomType.property_id)
        )
    }
    photos_by_property: dict[int, PropertyPhoto] = {}
    photo_rows = session.scalars(
        select(PropertyPhoto)
        .where(
            PropertyPhoto.property_id.in_(property_ids),
            PropertyPhoto.storage_key.is_not(None),
        )
        .order_by(PropertyPhoto.sort_order, PropertyPhoto.id)
    ).all()
    for photo in photo_rows:
        photos_by_property.setdefault(photo.property_id, photo)

    summaries = []
    for property_record in properties:
        photo = photos_by_property.get(property_record.id)
        lowest_price, highest_price = prices_by_property.get(
            property_record.id, (property_record.price_amount, property_record.price_amount)
        )
        summaries.append(
            PropertySummary(
                id=property_record.id,
                name=property_record.name,
                description=property_record.description,
                area=property_record.area,
                address_text=None,
                price_amount=lowest_price,
                price_max_amount=highest_price,
                currency=property_record.currency,
                price_period=property_record.price_period,
                available_rooms=available_by_property.get(property_record.id, 0),
                facilities=facilities_by_property[property_record.id],
                photo_url=(
                    storage.read_url(photo.storage_key)
                    if photo and photo.storage_key and storage
                    else None
                ),
                photo_alt=photo.alt_text if photo else None,
                updated_at=property_record.updated_at,
                last_availability_update_at=property_record.last_availability_update_at,
                is_demo=property_record.is_demo,
            )
        )
    return summaries


def _user_payload(user: User) -> dict[str, object]:
    payload: dict[str, object] = {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role,
        "status": user.status,
        "must_change_password": user.must_change_password,
    }
    if user.role == "owner" and user.status == "rejected":
        payload["rejection_reason"] = user.rejection_reason
    return payload


def _location(property_record: Property, *, exact: bool) -> LocationOut | None:
    lat, lng = property_record.latitude, property_record.longitude
    if lat is None or lng is None:
        return None
    if not exact:
        lat = round(lat * APPROXIMATE_STEPS) / APPROXIMATE_STEPS
        lng = round(lng * APPROXIMATE_STEPS) / APPROXIMATE_STEPS
    return LocationOut(lat=lat, lng=lng, is_exact=exact)


def _distance_squared(origin: tuple[float, float], lat, lng):
    """Square of the straight-line distance in km, for plain numbers and for SQL columns alike."""
    # shortcut: treats the earth as flat around the origin, use haversine beyond city distances
    north = (lat - origin[0]) * KM_PER_DEGREE
    east = (lng - origin[1]) * KM_PER_DEGREE * cos(radians(origin[0]))
    return north * north + east * east


def _require_whole_location(property_record: Property) -> None:
    if (property_record.latitude is None) != (property_record.longitude is None):
        raise HTTPException(status_code=422, detail="Latitude and longitude belong together")


def _mark_content_changed(property_record: Property) -> None:
    property_record.updated_at = datetime.now(UTC)
    if property_record.status == "approved":
        property_record.status = "pending_review"


def _require_reviewable(session: Session, property_record: Property) -> None:
    has_priced_type = session.scalar(
        select(RoomType.id).where(RoomType.property_id == property_record.id).limit(1)
    )
    has_reconciled_room = session.scalar(
        select(Room.id)
        .where(
            Room.property_id == property_record.id,
            Room.availability_status.in_(("available", "occupied", "maintenance")),
        )
        .limit(1)
    )
    if (
        not property_record.name.strip()
        or not property_record.description.strip()
        or not property_record.area.strip()
    ):
        raise HTTPException(
            status_code=422, detail="Name, description, and area are required"
        )
    if not has_priced_type or not has_reconciled_room:
        raise HTTPException(
            status_code=422,
            detail="Add a priced room type and at least one reconciled room before review",
        )
    if not property_record.contact_phone:
        raise HTTPException(status_code=422, detail="Add a WhatsApp number before review")
    if property_record.latitude is None or property_record.longitude is None:
        raise HTTPException(status_code=422, detail="Add a map location before review")
    if not property_record.facilities:
        raise HTTPException(
            status_code=422, detail="Select at least one facility before review"
        )


def _content_version(session: Session, property_id: int) -> int:
    """Identify the content an admin reviewed. Room inventory changes do not need a new review."""
    return (
        session.scalar(
            select(func.max(AuditEvent.id)).where(
                AuditEvent.property_id == property_id,
                AuditEvent.action.not_in(("room.created", "room.updated")),
            )
        )
        or 0
    )


def _moderation_history(session: Session, property_id: int) -> list[tuple[ModerationEvent, str]]:
    return [
        (event, actor_name)
        for event, actor_name in session.execute(
            select(ModerationEvent, User.name)
            .join(User, User.id == ModerationEvent.actor_id)
            .where(ModerationEvent.property_id == property_id)
            .order_by(ModerationEvent.id.desc())
        )
    ]


def _moderation_payload(event: ModerationEvent) -> dict[str, object]:
    return {
        "id": event.id,
        "action": event.action,
        "from_status": event.from_status,
        "to_status": event.to_status,
        "reason": event.reason,
        "created_at": event.created_at,
    }


def _admin_property_payload(
    session: Session, property_record: Property, storage: PhotoStorage | None
) -> dict[str, object]:
    owner = session.get(User, property_record.owner_id) if property_record.owner_id else None
    return _owner_property_payload(session, property_record) | {
        "is_demo": property_record.is_demo,
        "version": _content_version(session, property_record.id),
        "owner": (
            {"name": owner.name, "email": owner.email}
            if owner and not owner.deleted_at
            else None
        ),
        "photos": [
            {
                "id": photo.id,
                "alt_text": photo.alt_text,
                "url": storage.read_url(photo.storage_key),
            }
            for photo in property_record.photos
            if photo.storage_key and storage is not None
        ],
        "moderation_history": [
            _moderation_payload(event) | {"actor_name": actor_name}
            for event, actor_name in _moderation_history(session, property_record.id)
        ],
    }


def _sync_property_price(
    session: Session, property_record: Property, excluded_type_id: int | None = None
) -> None:
    prices = select(func.min(RoomType.price_amount)).where(
        RoomType.property_id == property_record.id
    )
    if excluded_type_id is not None:
        prices = prices.where(RoomType.id != excluded_type_id)
    property_record.price_amount = session.scalar(prices) or 0


def _owner_room_payload(room: Room) -> dict[str, object]:
    return {
        "id": room.id,
        "room_type_id": room.room_type_id,
        "label": room.label,
        "availability_status": room.availability_status,
    }


def _owner_property_payload(session: Session, property_record: Property) -> dict[str, object]:
    room_types = session.scalars(
        select(RoomType)
        .where(RoomType.property_id == property_record.id)
        .order_by(RoomType.name, RoomType.id)
    ).all()
    rooms = session.scalars(
        select(Room).where(Room.property_id == property_record.id).order_by(Room.label, Room.id)
    ).all()
    rooms_by_type: dict[int, list[dict[str, object]]] = defaultdict(list)
    for room in rooms:
        rooms_by_type[room.room_type_id].append(_owner_room_payload(room))
    photos = session.scalars(
        select(PropertyPhoto)
        .where(PropertyPhoto.property_id == property_record.id)
        .order_by(PropertyPhoto.sort_order, PropertyPhoto.id)
    ).all()
    return {
        "id": property_record.id,
        "owner_id": property_record.owner_id,
        "name": property_record.name,
        "description": property_record.description,
        "area": property_record.area,
        "address_text": property_record.address_text,
        "contact_phone": property_record.contact_phone,
        "latitude": property_record.latitude,
        "longitude": property_record.longitude,
        "price_amount": property_record.price_amount,
        "price_period": property_record.price_period,
        "status": property_record.status,
        "facilities": [
            {"id": facility.id, "name": facility.name}
            for facility in sorted(property_record.facilities, key=lambda item: item.name)
        ],
        "room_types": [
            {
                "id": room_type.id,
                "name": room_type.name,
                "price_amount": room_type.price_amount,
                "rooms": rooms_by_type[room_type.id],
            }
            for room_type in room_types
        ],
        "photos": [
            {
                "id": photo.id,
                "alt_text": photo.alt_text,
                "created_at": photo.created_at,
                "available_in_storage": photo.storage_key is not None,
            }
            for photo in photos
        ],
        "moderation_history": [
            _moderation_payload(event)
            for event, _actor_name in _moderation_history(session, property_record.id)
        ],
    }


app = create_app()

import logging
import threading
import time
from collections import defaultdict
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.models import AuthSession, Farm, Farmer, Field
from app.schemas.schemas import (
    AuthTokenResponse,
    FarmerCreate,
    FarmerLogin,
    FarmerResponse,
)
from app.services.password_service import (
    create_access_jwt,
    decode_access_jwt,
    hash_password,
    validate_password,
    verify_password,
)

logger = logging.getLogger("ekisaan.auth")
router = APIRouter(prefix="/auth", tags=["Farmer Authentication & Profile"])

_LOGIN_WINDOW_SECONDS = 300
_MAX_LOGIN_ATTEMPTS = 10
_login_attempts: Dict[Tuple[str, str], List[float]] = defaultdict(list)
_rate_limit_lock = threading.Lock()


def clean_phone_number(raw_phone: str) -> str:
    cleaned = "".join(filter(str.isdigit, str(raw_phone or "").strip()))
    if len(cleaned) == 12 and cleaned.startswith("91"):
        cleaned = cleaned[2:]
    return cleaned


def _check_login_rate_limit(client_ip: str, phone: str) -> None:
    key = (client_ip or "unknown", phone)
    now = time.monotonic()
    cutoff = now - _LOGIN_WINDOW_SECONDS
    with _rate_limit_lock:
        recent = [ts for ts in _login_attempts[key] if ts >= cutoff]
        _login_attempts[key] = recent
        if len(recent) >= _MAX_LOGIN_ATTEMPTS:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed sign-in attempts. Please wait a few minutes and try again.",
            )


def _record_login_failure(client_ip: str, phone: str) -> None:
    key = (client_ip or "unknown", phone)
    with _rate_limit_lock:
        _login_attempts[key].append(time.monotonic())


def _clear_login_failures(client_ip: str, phone: str) -> None:
    key = (client_ip or "unknown", phone)
    with _rate_limit_lock:
        _login_attempts.pop(key, None)


def get_current_farmer(
    authorization: Optional[str] = Header(None), db: Session = Depends(get_db)
) -> Farmer:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authentication token.",
        )

    token = authorization.split("Bearer ", 1)[1].strip()
    if "." in token:
        claims = decode_access_jwt(token)
        if not claims or not claims.get("sub"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session has expired or is invalid. Please log in again.",
            )

    session = (
        db.query(AuthSession)
        .filter(
            AuthSession.token == token,
            AuthSession.expires_at >= datetime.utcnow(),
        )
        .first()
    )

    if not session:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has expired or is invalid. Please log in again.",
        )

    farmer = db.query(Farmer).filter(Farmer.id == session.farmer_id).first()
    if not farmer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Farmer account associated with session was not found.",
        )

    return farmer


@router.post("/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def register_farmer(farmer_in: FarmerCreate, db: Session = Depends(get_db)):
    clean_phone = clean_phone_number(farmer_in.phone)
    if len(clean_phone) != 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a valid 10-digit mobile number.",
        )

    if not farmer_in.name or not farmer_in.name.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Full name is required.",
        )

    pw_err = validate_password(farmer_in.password)
    if pw_err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=pw_err,
        )

    existing = db.query(Farmer).filter(Farmer.phone == clean_phone).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this mobile number already exists. Please sign in instead.",
        )

    time_ms = int(time.time() * 1000)
    farmer_id = farmer_in.id or f"FARMER_{time_ms}"
    clean_email = farmer_in.email.strip() if farmer_in.email and farmer_in.email.strip() else None

    db_farmer = Farmer(
        id=farmer_id,
        name=farmer_in.name.strip(),
        phone=clean_phone,
        email=clean_email,
        password_hash=hash_password(farmer_in.password),
        preferred_language=farmer_in.preferred_language or "en",
        state=farmer_in.state or "Karnataka",
        district=(farmer_in.district or "Dharwad").strip() or "Dharwad",
        village=(farmer_in.village or "Hebballi").strip() or "Hebballi",
        pin_code=(farmer_in.pin_code or "580112").strip() or "580112",
    )
    db.add(db_farmer)

    farm_id = f"FARM_{time_ms}"
    new_farm = Farm(
        id=farm_id,
        farmer_id=farmer_id,
        name=f"{db_farmer.name}'s Farm",
        location=f"{db_farmer.village}, {db_farmer.district}",
        total_area=4.0,
        area_unit="acres",
        water_source="Borewell",
        irrigation_type="Drip Irrigation",
    )
    db.add(new_farm)

    field_id = f"FIELD_{time_ms}"
    new_field = Field(
        id=field_id,
        farm_id=farm_id,
        name="Field 1 - Main Crop",
        latitude=15.4589,
        longitude=75.0078,
        area=2.0,
        area_unit="acres",
        soil_type="Black Cotton Soil (Deep Clay)",
        crop_type="Bt Cotton",
        variety="Bollgard II",
        sowing_date=datetime.utcnow().strftime("%Y-%m-%d"),
        growth_stage="Vegetative Stage",
        expected_harvest_date=(datetime.utcnow() + timedelta(days=90)).strftime("%Y-%m-%d"),
    )
    db.add(new_field)
    db.commit()
    db.refresh(db_farmer)

    session_token = create_access_jwt(db_farmer.id, expires_days=30)
    session = AuthSession(
        token=session_token,
        farmer_id=db_farmer.id,
        expires_at=datetime.utcnow() + timedelta(days=30),
    )
    db.add(session)
    db.commit()

    return AuthTokenResponse(
        token=session_token,
        token_type="bearer",
        farmer=db_farmer,
    )


@router.post("/login", response_model=AuthTokenResponse)
def login_farmer(
    login_in: FarmerLogin,
    request: Request,
    db: Session = Depends(get_db),
):
    clean_phone = clean_phone_number(login_in.phone)
    if len(clean_phone) != 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a valid 10-digit mobile number.",
        )

    client_ip = request.client.host if request.client else "unknown"
    _check_login_rate_limit(client_ip, clean_phone)

    farmer = db.query(Farmer).filter(Farmer.phone == clean_phone).first()
    if not farmer or not farmer.password_hash or not verify_password(login_in.password, farmer.password_hash):
        _record_login_failure(client_ip, clean_phone)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid mobile number or password.",
        )

    _clear_login_failures(client_ip, clean_phone)

    session_token = create_access_jwt(farmer.id, expires_days=30)
    session = AuthSession(
        token=session_token,
        farmer_id=farmer.id,
        expires_at=datetime.utcnow() + timedelta(days=30),
    )
    db.add(session)
    db.commit()
    db.refresh(farmer)

    return AuthTokenResponse(
        token=session_token,
        token_type="bearer",
        farmer=farmer,
    )


@router.get("/me", response_model=FarmerResponse)
def get_me(current_farmer: Farmer = Depends(get_current_farmer)):
    return current_farmer


@router.post("/logout")
def logout_farmer(
    authorization: Optional[str] = Header(None), db: Session = Depends(get_db)
):
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split("Bearer ", 1)[1].strip()
        db.query(AuthSession).filter(AuthSession.token == token).delete()
        db.commit()
    return {"success": True, "message": "Successfully logged out."}


@router.get("/profile/{phone}", response_model=FarmerResponse)
def get_farmer_profile(
    phone: str,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    clean_phone = clean_phone_number(phone)
    if clean_phone != current_farmer.phone:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view another farmer's profile.",
        )
    farmer = db.query(Farmer).filter(Farmer.phone == clean_phone).first()
    if not farmer:
        raise HTTPException(status_code=404, detail="Farmer not found.")
    return farmer


class LanguageUpdateRequest(BaseModel):
    language: str


@router.patch("/language")
def update_preferred_language(
    payload: LanguageUpdateRequest,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    lang = (payload.language or "").strip().lower()
    if lang not in ("en", "hi", "kn"):
        raise HTTPException(status_code=400, detail="Unsupported language. Use en, hi, or kn.")
    current_farmer.preferred_language = lang
    db.commit()
    return {"success": True, "preferred_language": lang}

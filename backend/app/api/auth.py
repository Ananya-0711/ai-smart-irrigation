import time
import random
import secrets
from datetime import datetime, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Header, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import Farmer, Farm, Field, OTPRecord, AuthSession
from app.schemas.schemas import (
    FarmerCreate,
    FarmerLogin,
    FarmerResponse,
    AuthTokenResponse,
    SendOtpRequest,
    SendOtpResponse,
    VerifyOtpRequest,
    VerifyOtpResponse,
)

router = APIRouter(prefix="/auth", tags=["Farmer Authentication & Profile"])

MASTER_DEMO_OTP = "1234"


def clean_phone_number(raw_phone: str) -> str:
    cleaned = "".join(filter(str.isdigit, raw_phone.strip()))
    if len(cleaned) == 12 and cleaned.startswith("91"):
        cleaned = cleaned[2:]
    return cleaned


def verify_otp_helper(db: Session, phone: str, otp_code: str, purpose: str) -> bool:
    """Verifies an OTP against stored records or master demo OTP."""
    if otp_code == MASTER_DEMO_OTP:
        return True

    now = datetime.utcnow()
    record = (
        db.query(OTPRecord)
        .filter(
            OTPRecord.phone == phone,
            OTPRecord.otp == otp_code,
            OTPRecord.purpose == purpose,
            OTPRecord.is_used == False,
            OTPRecord.expires_at >= now,
        )
        .order_by(OTPRecord.created_at.desc())
        .first()
    )

    if record:
        record.is_used = True
        db.commit()
        return True

    return False


def get_current_farmer(
    authorization: Optional[str] = Header(None), db: Session = Depends(get_db)
) -> Farmer:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authentication token.",
        )

    token = authorization.split("Bearer ", 1)[1].strip()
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


@router.post("/send-otp", response_model=SendOtpResponse)
def send_otp(payload: SendOtpRequest, db: Session = Depends(get_db)):
    clean_phone = clean_phone_number(payload.phone)
    if len(clean_phone) != 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a valid 10-digit mobile number.",
        )

    existing_farmer = db.query(Farmer).filter(Farmer.phone == clean_phone).first()

    if payload.purpose == "login":
        if not existing_farmer:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="This mobile number is not registered yet. Please register first.",
            )
    elif payload.purpose == "register":
        if existing_farmer:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This mobile number is already registered. Please login instead.",
            )

    # Generate a random 4-digit OTP
    otp_code = f"{random.randint(1000, 9999):04d}"
    expires_at = datetime.utcnow() + timedelta(minutes=10)

    otp_record = OTPRecord(
        phone=clean_phone,
        otp=otp_code,
        purpose=payload.purpose,
        expires_at=expires_at,
        is_used=False,
    )
    db.add(otp_record)
    db.commit()

    return SendOtpResponse(
        success=True,
        message=f"OTP sent successfully to {clean_phone}.",
        phone=clean_phone,
        otp=otp_code,
        expires_in=600,
    )


@router.post("/verify-otp", response_model=VerifyOtpResponse)
def verify_otp(payload: VerifyOtpRequest, db: Session = Depends(get_db)):
    clean_phone = clean_phone_number(payload.phone)
    if not verify_otp_helper(db, clean_phone, payload.otp.strip(), payload.purpose):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired OTP. Please use the demo code provided or 1234.",
        )

    return VerifyOtpResponse(
        success=True,
        message="OTP verified successfully.",
    )


@router.post("/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def register_farmer(farmer_in: FarmerCreate, db: Session = Depends(get_db)):
    clean_phone = clean_phone_number(farmer_in.phone)
    if len(clean_phone) != 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a valid 10-digit mobile number.",
        )

    existing = db.query(Farmer).filter(Farmer.phone == clean_phone).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This mobile number is already registered. Please login instead.",
        )

    # Validate OTP if provided
    if farmer_in.otp:
        if not verify_otp_helper(db, clean_phone, farmer_in.otp.strip(), "register"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired OTP verification code.",
            )

    time_ms = int(time.time() * 1000)
    farmer_id = farmer_in.id or f"FARMER_{time_ms}"

    db_farmer = Farmer(
        id=farmer_id,
        name=farmer_in.name.strip(),
        phone=clean_phone,
        preferred_language=farmer_in.preferred_language or "kn",
        state=farmer_in.state or "Karnataka",
        district=farmer_in.district.strip() or "Dharwad",
        village=farmer_in.village.strip() or "Hebballi",
        pin_code=farmer_in.pin_code.strip() if farmer_in.pin_code else "580112",
    )
    db.add(db_farmer)

    # Automatically create a default farm and field for the newly registered farmer
    farm_id = f"FARM_{time_ms}"
    new_farm = Farm(
        id=farm_id,
        farmer_id=farmer_id,
        name=f"{farmer_in.name}'s Farm",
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

    # Create session token
    session_token = secrets.token_urlsafe(32)
    session = AuthSession(
        token=session_token,
        farmer_id=farmer_id,
        expires_at=datetime.utcnow() + timedelta(days=30),
    )
    db.add(session)

    db.commit()
    db.refresh(db_farmer)

    return AuthTokenResponse(
        token=session_token,
        token_type="bearer",
        farmer=db_farmer,
    )


@router.post("/login", response_model=AuthTokenResponse)
def login_farmer(login_in: FarmerLogin, db: Session = Depends(get_db)):
    clean_phone = clean_phone_number(login_in.phone)
    if len(clean_phone) != 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a valid 10-digit mobile number.",
        )

    farmer = db.query(Farmer).filter(Farmer.phone == clean_phone).first()
    if not farmer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Farmer with this mobile number is not registered. Please register first.",
        )

    # Verify OTP if provided
    if login_in.otp:
        if not verify_otp_helper(db, clean_phone, login_in.otp.strip(), "login"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired OTP. Please enter the correct OTP or use demo code 1234.",
            )

    # Generate session token
    session_token = secrets.token_urlsafe(32)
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
def get_farmer_profile(phone: str, db: Session = Depends(get_db)):
    clean_phone = clean_phone_number(phone)
    farmer = db.query(Farmer).filter(Farmer.phone == clean_phone).first()
    if not farmer:
        raise HTTPException(status_code=404, detail="Farmer not found.")
    return farmer

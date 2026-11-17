import time
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import Farmer
from app.schemas.schemas import FarmerCreate, FarmerLogin, FarmerResponse

router = APIRouter(prefix="/auth", tags=["Farmer Authentication & Profile"])


@router.post("/register", response_model=FarmerResponse, status_code=status.HTTP_201_CREATED)
def register_farmer(farmer_in: FarmerCreate, db: Session = Depends(get_db)):
    clean_phone = farmer_in.phone.strip()
    existing = db.query(Farmer).filter(Farmer.phone == clean_phone).first()
    if existing:
        # Update existing record
        existing.name = farmer_in.name
        existing.preferred_language = farmer_in.preferred_language
        existing.state = farmer_in.state
        existing.district = farmer_in.district
        existing.village = farmer_in.village
        existing.pin_code = farmer_in.pin_code
        db.commit()
        db.refresh(existing)
        return existing

    farmer_id = farmer_in.id or f"FARMER_{int(time.time() * 1000)}"
    db_farmer = Farmer(
        id=farmer_id,
        name=farmer_in.name,
        phone=clean_phone,
        preferred_language=farmer_in.preferred_language,
        state=farmer_in.state,
        district=farmer_in.district,
        village=farmer_in.village,
        pin_code=farmer_in.pin_code,
    )
    db.add(db_farmer)
    db.commit()
    db.refresh(db_farmer)
    return db_farmer


@router.post("/login", response_model=FarmerResponse)
def login_farmer(login_in: FarmerLogin, db: Session = Depends(get_db)):
    clean_phone = login_in.phone.strip()
    farmer = db.query(Farmer).filter(Farmer.phone == clean_phone).first()
    if not farmer:
        # Create a basic profile so login succeeds without breaking
        farmer = Farmer(
            id=f"FARMER_{int(time.time() * 1000)}",
            name="Kisan",
            phone=clean_phone,
            preferred_language="kn",
            state="Karnataka",
            district="Dharwad",
            village="Hebballi",
            pin_code="580112",
        )
        db.add(farmer)
        db.commit()
        db.refresh(farmer)
    return farmer


@router.get("/profile/{phone}", response_model=FarmerResponse)
def get_farmer_profile(phone: str, db: Session = Depends(get_db)):
    farmer = db.query(Farmer).filter(Farmer.phone == phone.strip()).first()
    if not farmer:
        raise HTTPException(status_code=404, detail="Farmer not found.")
    return farmer

import time
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import Farm
from app.schemas.schemas import FarmCreate, FarmResponse

router = APIRouter(prefix="/farms", tags=["Farms"])


@router.get("", response_model=List[FarmResponse])
def get_farms(db: Session = Depends(get_db)):
    return db.query(Farm).all()


@router.post("", response_model=FarmResponse, status_code=status.HTTP_201_CREATED)
def create_farm(farm_in: FarmCreate, db: Session = Depends(get_db)):
    farm_id = farm_in.id or f"FARM_{int(time.time() * 1000)}"
    existing = db.query(Farm).filter(Farm.id == farm_id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Farm with ID '{farm_id}' already exists."
        )

    db_farm = Farm(
        id=farm_id,
        farmer_id=farm_in.farmer_id or "FARMER_108",
        name=farm_in.name,
        location=farm_in.location,
        total_area=farm_in.total_area,
        area_unit=farm_in.area_unit,
        water_source=farm_in.water_source,
        irrigation_type=farm_in.irrigation_type,
    )
    db.add(db_farm)
    db.commit()
    db.refresh(db_farm)
    return db_farm


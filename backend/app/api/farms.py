import time
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import Farm, Farmer
from app.schemas.schemas import FarmCreate, FarmResponse
from app.api.auth import get_current_farmer
from app.api.deps import verify_farm_ownership

router = APIRouter(prefix="/farms", tags=["Farms"])


@router.get("", response_model=List[FarmResponse])
def get_farms(
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    return db.query(Farm).filter(Farm.farmer_id == current_farmer.id).all()


@router.post("", response_model=FarmResponse, status_code=status.HTTP_201_CREATED)
def create_farm(
    farm_in: FarmCreate,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    if farm_in.farmer_id and farm_in.farmer_id != current_farmer.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot create a farm for another farmer.",
        )

    farm_id = farm_in.id or f"FARM_{int(time.time() * 1000)}"
    existing = db.query(Farm).filter(Farm.id == farm_id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Farm with ID '{farm_id}' already exists."
        )

    db_farm = Farm(
        id=farm_id,
        farmer_id=current_farmer.id,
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


@router.delete("/{farm_id}", status_code=status.HTTP_200_OK)
def delete_farm(
    farm_id: str,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Deletes a registered farm and cascades removal of associated fields and sensors
    when land is no longer owned or decommissioned.
    """
    farm = verify_farm_ownership(db, farm_id, current_farmer.id)

    db.delete(farm)
    db.commit()
    return {
        "success": True,
        "message": f"Farm '{farm.name}' ({farm_id}) and associated resources removed successfully.",
        "deleted_id": farm_id,
    }


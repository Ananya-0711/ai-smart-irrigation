from typing import List
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from app.models.models import Farm, Field, Sensor


def get_farmer_farm_ids(db: Session, farmer_id: str) -> List[str]:
    """Returns all farm IDs owned by the given farmer."""
    farms = db.query(Farm.id).filter(Farm.farmer_id == farmer_id).all()
    return [f[0] for f in farms]


def get_farmer_field_ids(db: Session, farmer_id: str) -> List[str]:
    """Returns all field IDs belonging to farms owned by the given farmer."""
    farm_ids = get_farmer_farm_ids(db, farmer_id)
    if not farm_ids:
        return []
    fields = db.query(Field.id).filter(Field.farm_id.in_(farm_ids)).all()
    return [f[0] for f in fields]


def verify_farm_ownership(db: Session, farm_id: str, farmer_id: str) -> Farm:
    """Fetches a farm and verifies it belongs to the authenticated farmer."""
    farm = db.query(Farm).filter(Farm.id == farm_id).first()
    if not farm:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Farm '{farm_id}' not found.",
        )
    if farm.farmer_id != farmer_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this farm.",
        )
    return farm


def verify_field_ownership(db: Session, field_id: str, farmer_id: str) -> Field:
    """Fetches a field and verifies its parent farm belongs to the authenticated farmer."""
    field = db.query(Field).filter(Field.id == field_id).first()
    if not field:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Field '{field_id}' not found.",
        )
    farm = db.query(Farm).filter(Farm.id == field.farm_id).first() if field.farm_id else None
    if not farm or farm.farmer_id != farmer_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this field.",
        )
    return field


def verify_sensor_ownership(db: Session, sensor_id: str, farmer_id: str) -> Sensor:
    """Fetches a sensor and verifies it belongs to a farm or field owned by the farmer."""
    s_id = sensor_id.strip().upper()
    sensor = db.query(Sensor).filter(Sensor.id == s_id).first()
    if not sensor:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Sensor '{sensor_id}' not found.",
        )
    farm_ids = set(get_farmer_farm_ids(db, farmer_id))
    field_ids = set(get_farmer_field_ids(db, farmer_id))
    owns_via_farm = bool(sensor.farm_id and sensor.farm_id in farm_ids)
    owns_via_field = bool(sensor.field_id and sensor.field_id in field_ids)
    if not (owns_via_farm or owns_via_field):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this sensor.",
        )
    return sensor

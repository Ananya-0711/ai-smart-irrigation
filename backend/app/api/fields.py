import time
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import Field, Sensor, Farm
from app.schemas.schemas import FieldCreate, FieldUpdate, FieldResponse

router = APIRouter(prefix="/fields", tags=["Fields"])


@router.get("", response_model=List[FieldResponse])
def get_fields(db: Session = Depends(get_db)):
    fields = db.query(Field).all()
    results = []
    for f in fields:
        sensor_ids = [s.id for s in f.sensors]
        results.append(
            FieldResponse(
                id=f.id,
                farm_id=f.farm_id,
                name=f.name,
                latitude=f.latitude,
                longitude=f.longitude,
                area=f.area,
                area_unit=f.area_unit,
                soil_type=f.soil_type,
                crop_type=f.crop_type,
                variety=f.variety,
                sowing_date=f.sowing_date,
                growth_stage=f.growth_stage,
                expected_harvest_date=f.expected_harvest_date,
                primary_sensor_id=f.primary_sensor_id,
                sensors=sensor_ids,
                created_at=f.created_at,
            )
        )
    return results


@router.get("/{field_id}", response_model=FieldResponse)
def get_field(field_id: str, db: Session = Depends(get_db)):
    f = db.query(Field).filter(Field.id == field_id).first()
    if not f:
        raise HTTPException(status_code=404, detail=f"Field '{field_id}' not found.")
    sensor_ids = [s.id for s in f.sensors]
    return FieldResponse(
        id=f.id,
        farm_id=f.farm_id,
        name=f.name,
        latitude=f.latitude,
        longitude=f.longitude,
        area=f.area,
        area_unit=f.area_unit,
        soil_type=f.soil_type,
        crop_type=f.crop_type,
        variety=f.variety,
        sowing_date=f.sowing_date,
        growth_stage=f.growth_stage,
        expected_harvest_date=f.expected_harvest_date,
        primary_sensor_id=f.primary_sensor_id,
        sensors=sensor_ids,
        created_at=f.created_at,
    )


@router.post("", response_model=FieldResponse, status_code=status.HTTP_201_CREATED)
def create_field(field_in: FieldCreate, db: Session = Depends(get_db)):
    field_id = field_in.id or f"FIELD_{int(time.time() * 1000)}"

    existing = db.query(Field).filter(Field.id == field_id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Field with ID '{field_id}' already exists."
        )

    # Associate default farm if needed
    farm_id = field_in.farm_id
    if not farm_id:
        first_farm = db.query(Farm).first()
        farm_id = first_farm.id if first_farm else None

    primary_sensor = field_in.primary_sensor_id
    if not primary_sensor and field_in.sensors:
        primary_sensor = field_in.sensors[0]

    db_field = Field(
        id=field_id,
        farm_id=farm_id,
        name=field_in.name,
        latitude=field_in.latitude,
        longitude=field_in.longitude,
        area=field_in.area,
        area_unit=field_in.area_unit,
        soil_type=field_in.soil_type,
        crop_type=field_in.crop_type,
        variety=field_in.variety or "",
        sowing_date=field_in.sowing_date or "",
        growth_stage=field_in.growth_stage or "Vegetative Stage",
        expected_harvest_date=field_in.expected_harvest_date or "",
        primary_sensor_id=primary_sensor,
    )
    db.add(db_field)
    db.commit()

    # Link sensors if specified
    if field_in.sensors:
        for sid in field_in.sensors:
            sensor = db.query(Sensor).filter(Sensor.id == sid).first()
            if sensor:
                sensor.field_id = field_id
                sensor.field_name = field_in.name
        db.commit()

    db.refresh(db_field)
    sensor_ids = [s.id for s in db_field.sensors]

    return FieldResponse(
        id=db_field.id,
        farm_id=db_field.farm_id,
        name=db_field.name,
        latitude=db_field.latitude,
        longitude=db_field.longitude,
        area=db_field.area,
        area_unit=db_field.area_unit,
        soil_type=db_field.soil_type,
        crop_type=db_field.crop_type,
        variety=db_field.variety,
        sowing_date=db_field.sowing_date,
        growth_stage=db_field.growth_stage,
        expected_harvest_date=db_field.expected_harvest_date,
        primary_sensor_id=db_field.primary_sensor_id,
        sensors=sensor_ids,
        created_at=db_field.created_at,
    )


@router.put("/{field_id}", response_model=FieldResponse)
def update_field(field_id: str, update_in: FieldUpdate, db: Session = Depends(get_db)):
    field = db.query(Field).filter(Field.id == field_id).first()
    if not field:
        raise HTTPException(status_code=404, detail=f"Field '{field_id}' not found.")

    update_data = update_in.model_dump(exclude_unset=True)

    sensors_to_link = update_data.pop("sensors", None)

    for key, val in update_data.items():
        if hasattr(field, key) and val is not None:
            setattr(field, key, val)

    if sensors_to_link is not None:
        # Re-link sensors
        for s in field.sensors:
            s.field_id = None
        for sid in sensors_to_link:
            sensor = db.query(Sensor).filter(Sensor.id == sid).first()
            if sensor:
                sensor.field_id = field_id
                sensor.field_name = field.name

    db.commit()
    db.refresh(field)

    sensor_ids = [s.id for s in field.sensors]
    return FieldResponse(
        id=field.id,
        farm_id=field.farm_id,
        name=field.name,
        latitude=field.latitude,
        longitude=field.longitude,
        area=field.area,
        area_unit=field.area_unit,
        soil_type=field.soil_type,
        crop_type=field.crop_type,
        variety=field.variety,
        sowing_date=field.sowing_date,
        growth_stage=field.growth_stage,
        expected_harvest_date=field.expected_harvest_date,
        primary_sensor_id=field.primary_sensor_id,
        sensors=sensor_ids,
        created_at=field.created_at,
    )


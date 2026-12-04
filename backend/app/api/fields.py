import time
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import Field, Sensor, Farm, Farmer
from app.schemas.schemas import FieldCreate, FieldUpdate, FieldResponse
from app.services.weather_service import WeatherService
from app.api.auth import get_current_farmer
from app.api.deps import (
    get_farmer_farm_ids,
    verify_farm_ownership,
    verify_field_ownership,
    verify_sensor_ownership,
)

router = APIRouter(prefix="/fields", tags=["Fields"])


@router.get("", response_model=List[FieldResponse])
def get_fields(
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    farm_ids = get_farmer_farm_ids(db, current_farmer.id)
    if not farm_ids:
        return []
    fields = db.query(Field).filter(Field.farm_id.in_(farm_ids)).all()
    results = []
    for f in fields:
        sensor_ids = [s.id for s in f.sensors]
        results.append(
            FieldResponse(
                id=f.id,
                farm_id=f.farm_id,
                name=f.name,
                location=getattr(f, "location", "") or "",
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
def get_field(
    field_id: str,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    f = verify_field_ownership(db, field_id, current_farmer.id)
    sensor_ids = [s.id for s in f.sensors]
    return FieldResponse(
        id=f.id,
        farm_id=f.farm_id,
        name=f.name,
        location=getattr(f, "location", "") or "",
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
def create_field(
    field_in: FieldCreate,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    field_id = field_in.id or f"FIELD_{int(time.time() * 1000)}"

    existing = db.query(Field).filter(Field.id == field_id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Field with ID '{field_id}' already exists."
        )

    # Associate farmer's farm (verify ownership)
    farm_id = field_in.farm_id
    if farm_id:
        verify_farm_ownership(db, farm_id, current_farmer.id)
    else:
        first_farm = db.query(Farm).filter(Farm.farmer_id == current_farmer.id).first()
        if not first_farm:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No farm found for this farmer. Please create a farm first.",
            )
        farm_id = first_farm.id

    # Verify ownership of any sensors being linked before creating field
    verified_sensors = []
    if field_in.sensors:
        for sid in field_in.sensors:
            verified_sensors.append(verify_sensor_ownership(db, sid, current_farmer.id))

    primary_sensor = field_in.primary_sensor_id
    if not primary_sensor and field_in.sensors:
        primary_sensor = field_in.sensors[0]

    # Resolve coordinates from location if provided
    lat = field_in.latitude if field_in.latitude is not None else 15.4589
    lon = field_in.longitude if field_in.longitude is not None else 75.0078
    if field_in.location and field_in.location.strip():
        lat, lon = WeatherService.geocode_location(field_in.location)

    db_field = Field(
        id=field_id,
        farm_id=farm_id,
        name=field_in.name,
        location=(field_in.location or "").strip(),
        latitude=lat,
        longitude=lon,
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

    # Link verified sensors if specified
    if verified_sensors:
        for sensor in verified_sensors:
            sensor.field_id = field_id
            sensor.field_name = field_in.name
        db.commit()

    db.refresh(db_field)
    sensor_ids = [s.id for s in db_field.sensors]

    return FieldResponse(
        id=db_field.id,
        farm_id=db_field.farm_id,
        name=db_field.name,
        location=getattr(db_field, "location", "") or "",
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
def update_field(
    field_id: str,
    update_in: FieldUpdate,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    field = verify_field_ownership(db, field_id, current_farmer.id)

    update_data = update_in.model_dump(exclude_unset=True)

    sensors_to_link = update_data.pop("sensors", None)
    verified_sensors = None
    if sensors_to_link is not None:
        verified_sensors = [verify_sensor_ownership(db, sid, current_farmer.id) for sid in sensors_to_link]

    for key, val in update_data.items():
        if hasattr(field, key) and val is not None:
            setattr(field, key, val)

    if verified_sensors is not None:
        # Re-link sensors
        for s in field.sensors:
            s.field_id = None
        for sensor in verified_sensors:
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


@router.delete("/{field_id}", status_code=status.HTTP_200_OK)
def delete_field(
    field_id: str,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Deletes a registered field and unlinks or removes associated sensors
    when land is sold, leased, or no longer cultivated.
    """
    field = verify_field_ownership(db, field_id, current_farmer.id)

    field_name = field.name
    # Unlink any sensors linked to this field
    for sensor in field.sensors:
        sensor.field_id = None
        sensor.field_name = "Unassigned"

    db.delete(field)
    db.commit()
    return {
        "success": True,
        "message": f"Field '{field_name}' ({field_id}) deleted successfully.",
        "deleted_id": field_id,
    }



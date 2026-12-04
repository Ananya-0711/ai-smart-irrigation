from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import Sensor, Field, SensorReading, Farm, Farmer
from app.schemas.schemas import SensorCreate, SensorResponse, ThresholdsConfig
from app.api.auth import get_current_farmer
from app.api.deps import (
    get_farmer_farm_ids,
    get_farmer_field_ids,
    verify_farm_ownership,
    verify_field_ownership,
    verify_sensor_ownership,
)

router = APIRouter(prefix="/sensors", tags=["Sensors"])


@router.get("", response_model=List[SensorResponse])
def get_sensors(
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    farm_ids = get_farmer_farm_ids(db, current_farmer.id)
    field_ids = get_farmer_field_ids(db, current_farmer.id)
    if not farm_ids and not field_ids:
        return []
    conditions = []
    if farm_ids:
        conditions.append(Sensor.farm_id.in_(farm_ids))
    if field_ids:
        conditions.append(Sensor.field_id.in_(field_ids))
    sensors = db.query(Sensor).filter(or_(*conditions)).all()
    results = []
    for s in sensors:
        # Get latest reading for quick moisture/temp state
        latest = (
            db.query(SensorReading)
            .filter(SensorReading.sensor_id == s.id)
            .order_by(SensorReading.timestamp.desc())
            .first()
        )
        thresh = ThresholdsConfig(
            critical_low=s.critical_low,
            warning_low=s.warning_low,
            optimal_min=s.optimal_min,
            optimal_max=s.optimal_max,
            critical_high=s.critical_high,
        )
        results.append(
            SensorResponse(
                id=s.id,
                name=s.name,
                type=s.type,
                farm_id=s.farm_id,
                field_id=s.field_id,
                field_name=s.field_name,
                status=s.status,
                battery_level=s.battery_level,
                signal_strength=s.signal_strength,
                installation_date=s.installation_date,
                last_updated=s.last_updated,
                soil_moisture=latest.soil_moisture if latest else None,
                soil_temperature=latest.soil_temperature if latest else None,
                soil_humidity=latest.soil_humidity if latest else None,
                thresholds=thresh,
            )
        )
    return results


@router.get("/{sensor_id}", response_model=SensorResponse)
def get_sensor(
    sensor_id: str,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    s = verify_sensor_ownership(db, sensor_id, current_farmer.id)

    latest = (
        db.query(SensorReading)
        .filter(SensorReading.sensor_id == s.id)
        .order_by(SensorReading.timestamp.desc())
        .first()
    )
    thresh = ThresholdsConfig(
        critical_low=s.critical_low,
        warning_low=s.warning_low,
        optimal_min=s.optimal_min,
        optimal_max=s.optimal_max,
        critical_high=s.critical_high,
    )
    return SensorResponse(
        id=s.id,
        name=s.name,
        type=s.type,
        farm_id=s.farm_id,
        field_id=s.field_id,
        field_name=s.field_name,
        status=s.status,
        battery_level=s.battery_level,
        signal_strength=s.signal_strength,
        installation_date=s.installation_date,
        last_updated=s.last_updated,
        soil_moisture=latest.soil_moisture if latest else None,
        soil_temperature=latest.soil_temperature if latest else None,
        soil_humidity=latest.soil_humidity if latest else None,
        thresholds=thresh,
    )


@router.post("", response_model=SensorResponse, status_code=status.HTTP_201_CREATED)
def create_sensor(
    sensor_in: SensorCreate,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    sensor_id = sensor_in.id.strip().upper()
    existing = db.query(Sensor).filter(Sensor.id == sensor_id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Sensor hardware with ID '{sensor_id}' already registered."
        )

    field_name = sensor_in.field_name
    farm_id = sensor_in.farm_id
    if farm_id:
        verify_farm_ownership(db, farm_id, current_farmer.id)

    if sensor_in.field_id:
        field = verify_field_ownership(db, sensor_in.field_id, current_farmer.id)
        if not field_name:
            field_name = field.name
        if not farm_id:
            farm_id = field.farm_id

    if not farm_id:
        first_farm = db.query(Farm).filter(Farm.farmer_id == current_farmer.id).first()
        farm_id = first_farm.id if first_farm else None

    thresh = sensor_in.thresholds or ThresholdsConfig()

    db_sensor = Sensor(
        id=sensor_id,
        name=sensor_in.name,
        type=sensor_in.type,
        farm_id=farm_id,
        field_id=sensor_in.field_id,
        field_name=field_name or "Registered Field",
        status=sensor_in.status or "Online",
        battery_level=sensor_in.battery_level or 95,
        signal_strength=sensor_in.signal_strength or "Strong (4G LTE-M)",
        installation_date=sensor_in.installation_date or "",
        last_updated="Just registered",
        critical_low=thresh.critical_low,
        warning_low=thresh.warning_low,
        optimal_min=thresh.optimal_min,
        optimal_max=thresh.optimal_max,
        critical_high=thresh.critical_high,
    )
    db.add(db_sensor)
    db.commit()

    # Initial reading if provided
    if sensor_in.soil_moisture is not None and sensor_in.field_id:
        initial_reading = SensorReading(
            sensor_id=sensor_id,
            field_id=sensor_in.field_id,
            soil_moisture=sensor_in.soil_moisture,
            soil_temperature=sensor_in.soil_temperature or 25.0,
            soil_humidity=sensor_in.soil_humidity or 70.0,
            status=sensor_in.status or "Online",
        )
        db.add(initial_reading)
        db.commit()

    db.refresh(db_sensor)
    return SensorResponse(
        id=db_sensor.id,
        name=db_sensor.name,
        type=db_sensor.type,
        farm_id=db_sensor.farm_id,
        field_id=db_sensor.field_id,
        field_name=db_sensor.field_name,
        status=db_sensor.status,
        battery_level=db_sensor.battery_level,
        signal_strength=db_sensor.signal_strength,
        installation_date=db_sensor.installation_date,
        last_updated=db_sensor.last_updated,
        soil_moisture=sensor_in.soil_moisture,
        soil_temperature=sensor_in.soil_temperature,
        soil_humidity=sensor_in.soil_humidity,
        thresholds=thresh,
    )


@router.delete("/{sensor_id}", status_code=status.HTTP_200_OK)
def delete_sensor(
    sensor_id: str,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Deletes a registered sensor node and its associated telemetry history
    when faulty, damaged, replaced, or no longer owned.
    """
    s_id = sensor_id.strip().upper()
    sensor = verify_sensor_ownership(db, s_id, current_farmer.id)

    # If field had this as primary sensor, clear it
    if sensor.field_id:
        field = db.query(Field).filter(Field.id == sensor.field_id).first()
        if field and field.primary_sensor_id == s_id:
            field.primary_sensor_id = None

    db.delete(sensor)
    db.commit()
    return {
        "success": True,
        "message": f"Sensor '{sensor.name}' ({s_id}) decommissioned and removed successfully.",
        "deleted_id": s_id,
    }


@router.post("/refresh", status_code=status.HTTP_200_OK)
def refresh_sensors(
    field_id: Optional[str] = None,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Triggers a sensor refresh using SensorConsumerService.fetch_latest
    and returns the latest readings for the authenticated farmer's sensors.
    """
    if field_id:
        verify_field_ownership(db, field_id, current_farmer.id)
    from app.services.sensor_consumer import SensorConsumerService
    latest = SensorConsumerService.fetch_latest(db, field_id=field_id, farmer_id=current_farmer.id)
    return {
        "success": True,
        "count": len(latest),
        "sensors": latest,
    }



from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import Sensor, Field, SensorReading
from app.schemas.schemas import SensorCreate, SensorResponse, ThresholdsConfig

router = APIRouter(prefix="/sensors", tags=["Sensors"])


@router.get("", response_model=List[SensorResponse])
def get_sensors(db: Session = Depends(get_db)):
    sensors = db.query(Sensor).all()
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
def get_sensor(sensor_id: str, db: Session = Depends(get_db)):
    s = db.query(Sensor).filter(Sensor.id == sensor_id.upper()).first()
    if not s:
        raise HTTPException(status_code=404, detail=f"Sensor '{sensor_id}' not found.")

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
def create_sensor(sensor_in: SensorCreate, db: Session = Depends(get_db)):
    sensor_id = sensor_in.id.strip().upper()
    existing = db.query(Sensor).filter(Sensor.id == sensor_id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Sensor hardware with ID '{sensor_id}' already registered."
        )

    field_name = sensor_in.field_name
    if sensor_in.field_id and not field_name:
        field = db.query(Field).filter(Field.id == sensor_in.field_id).first()
        if field:
            field_name = field.name

    thresh = sensor_in.thresholds or ThresholdsConfig()

    db_sensor = Sensor(
        id=sensor_id,
        name=sensor_in.name,
        type=sensor_in.type,
        farm_id=sensor_in.farm_id,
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


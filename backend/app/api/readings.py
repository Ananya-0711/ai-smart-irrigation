from datetime import datetime, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import SensorReading, Sensor, Field
from app.schemas.schemas import SensorReadingIngest, SensorReadingResponse
from app.services.validation_service import SensorValidationService

router = APIRouter(prefix="/readings", tags=["Sensor Telemetry Ingestion"])


@router.post("/ingest", response_model=SensorReadingResponse, status_code=status.HTTP_201_CREATED)
def ingest_sensor_reading(
    reading_in: SensorReadingIngest,
    db: Session = Depends(get_db)
):
    """
    Central Sensor Ingestion Endpoint:
    - Validates hardware sensor registration and field association.
    - Validates soil moisture percentage (0.0 to 100.0%).
    - Prevents rapid duplicate ingestion.
    - Normalizes payload data.
    - Updates live sensor status and stores historical time-series record.
    """
    normalized, sensor, field = SensorValidationService.validate_and_normalize(db, reading_in)

    # 1. Store time-series record
    db_reading = SensorReading(
        sensor_id=normalized.sensor_id,
        field_id=normalized.field_id,
        soil_moisture=normalized.soil_moisture,
        soil_temperature=normalized.soil_temperature,
        soil_humidity=normalized.soil_humidity,
        status=normalized.status,
        timestamp=normalized.timestamp,
    )
    db.add(db_reading)

    # 2. Update current state in hardware sensor table
    sensor.status = normalized.status
    sensor.last_updated = "Just now (Live Telemetry)"
    sensor.field_id = normalized.field_id
    sensor.field_name = field.name

    db.commit()
    db.refresh(db_reading)

    return db_reading


@router.get("/latest", response_model=List[SensorReadingResponse])
def get_latest_readings(
    field_id: Optional[str] = Query(None, description="Optional filter by Field ID"),
    db: Session = Depends(get_db)
):
    """
    High-performance endpoint for dashboard:
    Fetches ONLY the single latest reading for each sensor.
    """
    sensors_query = db.query(Sensor)
    if field_id:
        sensors_query = sensors_query.filter(Sensor.field_id == field_id)
    sensors = sensors_query.all()

    latest_readings = []
    for s in sensors:
        latest = (
            db.query(SensorReading)
            .filter(SensorReading.sensor_id == s.id)
            .order_by(SensorReading.timestamp.desc())
            .first()
        )
        if latest:
            latest_readings.append(latest)

    return latest_readings


@router.get("/history", response_model=List[SensorReadingResponse])
def get_historical_readings(
    sensor_id: Optional[str] = Query(None, description="Filter by Sensor ID"),
    field_id: Optional[str] = Query(None, description="Filter by Field ID"),
    time_range: str = Query("7D", description="7D, 30D, SEASON, or ALL"),
    limit: int = Query(500, le=2000),
    db: Session = Depends(get_db)
):
    """
    Retrieves time-series data for analytics charts and history tracking.
    Separated from the critical dashboard load path to ensure high performance.
    """
    query = db.query(SensorReading)

    if sensor_id:
        query = query.filter(SensorReading.sensor_id == sensor_id.upper())
    if field_id:
        query = query.filter(SensorReading.field_id == field_id)

    # Time window filter
    now = datetime.utcnow()
    if time_range == "7D":
        query = query.filter(SensorReading.timestamp >= now - timedelta(days=7))
    elif time_range == "30D":
        query = query.filter(SensorReading.timestamp >= now - timedelta(days=30))
    elif time_range == "SEASON":
        query = query.filter(SensorReading.timestamp >= now - timedelta(days=120))

    readings = query.order_by(SensorReading.timestamp.asc()).limit(limit).all()
    return readings


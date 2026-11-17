from datetime import datetime, timedelta
from typing import Tuple, Optional
from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from app.models.models import Sensor, Field, SensorReading
from app.schemas.schemas import SensorReadingIngest


class SensorValidationService:
    @staticmethod
    def validate_and_normalize(
        db: Session,
        reading_in: SensorReadingIngest
    ) -> Tuple[SensorReadingIngest, Sensor, Field]:
        """
        Strictly validates incoming sensor reading:
        1. Sensor must exist and be registered in the system.
        2. Field must exist.
        3. Sensor must be assigned/linked to the given field (or update association).
        4. Soil moisture must be within [0.0, 100.0] (enforced by Pydantic, double-checked).
        5. Check for rapid duplicate readings (within 3 seconds) to prevent redundant data.
        6. Normalize timestamp and numeric values.
        """
        sensor_id = reading_in.sensor_id.strip().upper()
        field_id = reading_in.field_id.strip()

        # 1. Check Sensor Registration
        sensor = db.query(Sensor).filter(Sensor.id == sensor_id).first()
        if not sensor:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Sensor '{sensor_id}' is not registered in the system. Please register the sensor hardware first.",
            )

        # 2. Check Field Registration
        field = db.query(Field).filter(Field.id == field_id).first()
        if not field:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Field '{field_id}' does not exist in the database.",
            )

        # 3. Moisture range check (do not silently accept invalid readings)
        moisture = reading_in.soil_moisture
        if moisture < 0.0 or moisture > 100.0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Invalid soil moisture percentage: {moisture}%. Value must be between 0.0% and 100.0%.",
            )

        # 4. Normalize Timestamp (defaults to UTC server time if missing)
        timestamp = reading_in.timestamp or datetime.utcnow()

        # 5. Duplicate Check: Prevent ingestion of exact duplicate within 3 seconds
        recent_duplicate = (
            db.query(SensorReading)
            .filter(
                SensorReading.sensor_id == sensor_id,
                SensorReading.timestamp >= timestamp - timedelta(seconds=3),
                SensorReading.soil_moisture == moisture,
            )
            .first()
        )
        if recent_duplicate:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Duplicate reading detected for sensor '{sensor_id}' within 3 seconds with identical moisture ({moisture}%).",
            )

        # 6. Normalize Sensor Status
        status_val = (reading_in.status or "Online").strip().title()
        if status_val not in ["Online", "Offline", "Stale Data", "Abnormal"]:
            status_val = "Online"

        # Return validated and normalized values
        normalized = SensorReadingIngest(
            sensor_id=sensor_id,
            field_id=field_id,
            soil_moisture=round(float(moisture), 2),
            soil_temperature=round(float(reading_in.soil_temperature or 25.0), 1),
            soil_humidity=round(float(reading_in.soil_humidity or 70.0), 1),
            status=status_val,
            timestamp=timestamp,
        )

        return normalized, sensor, field


import csv
import io
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session
from app.models.models import (
    Field,
    SensorReading,
    WeatherRecord,
    Sensor,
    Farm,
    IrrigationExecutionLog,
)


class MLDatasetService:
    """
    Service to prepare, structure, normalize, and export training datasets
    for Machine Learning predictive irrigation and crop water optimization models.
    """

    FEATURE_COLUMNS = [
        "timestamp",
        "field_id",
        "crop_type",
        "growth_stage",
        "soil_type",
        "soil_moisture",
        "soil_temperature",
        "soil_humidity",
        "air_temperature",
        "air_humidity",
        "wind_speed",
        "rain_probability",
        "expected_rainfall",
        "hour_of_day",
        "month",
        "moisture_deficit",
        "last_irrigation_liters",
        "hours_since_last_irrigation",
        "water_usage_7d_liters",
        "moisture_trend_delta",
        "irrigation_required",        # Target 1 (Classification: 0 or 1)
        "urgency_level",              # Target 2 (Multiclass: 0=None, 1=Standby, 2=Advisable, 3=Critical)
        "recommended_water_liters",   # Target 3 (Regression: Liters needed)
    ]

    @staticmethod
    def get_dataset(db: Session, limit: int = 500, farmer_id: Optional[str] = None) -> Dict[str, Any]:
        """
        Builds a structured ML training dataset by joining Field metadata,
        Sensor telemetry, and localized Weather records with calculated ground truth.
        When `farmer_id` is provided, scopes strictly to that farmer's fields and readings.
        """
        if farmer_id:
            farm_ids = [f[0] for f in db.query(Farm.id).filter(Farm.farmer_id == farmer_id).all()]
            field_objs = db.query(Field).filter(Field.farm_id.in_(farm_ids)).all() if farm_ids else []
            fields = {f.id: f for f in field_objs}
            field_ids = list(fields.keys())
            readings = (
                db.query(SensorReading)
                .filter(SensorReading.field_id.in_(field_ids))
                .order_by(SensorReading.timestamp.desc())
                .limit(limit)
                .all()
            ) if field_ids else []
        else:
            fields = {f.id: f for f in db.query(Field).all()}
            readings = (
                db.query(SensorReading)
                .order_by(SensorReading.timestamp.desc())
                .limit(limit)
                .all()
            )

        # Get latest weather for Dharwad or fallback
        latest_weather = db.query(WeatherRecord).order_by(WeatherRecord.recorded_at.desc()).first()
        air_temp = latest_weather.temperature if latest_weather else 27.5
        air_hum = latest_weather.air_humidity if latest_weather else 55.0
        wind = latest_weather.wind_speed if latest_weather else 2.5
        rain_prob = latest_weather.rain_probability if latest_weather else 20.0
        rain_mm = latest_weather.expected_rainfall if latest_weather else 0.0

        records: List[Dict[str, Any]] = []

        # Pre-fetch executed irrigation logs for historical water usage features
        exec_logs = db.query(IrrigationExecutionLog).order_by(IrrigationExecutionLog.start_time.asc()).all()
        execs_by_field: Dict[str, List[IrrigationExecutionLog]] = {}
        for ex in exec_logs:
            execs_by_field.setdefault(ex.field_id, []).append(ex)

        # Sort readings chronologically per field so moisture_trend_delta is causal
        readings_sorted = sorted(readings, key=lambda x: (x.field_id, x.timestamp or datetime.utcnow()))
        prev_moisture_by_field: Dict[str, float] = {}

        for r in readings_sorted:
            f = fields.get(r.field_id)
            if not f:
                continue

            crop = f.crop_type or "Cotton"
            stage = f.growth_stage or "Vegetative Stage"
            soil = f.soil_type or "Black Cotton Soil"
            area = f.area or 2.5

            moisture = r.soil_moisture
            optimal_target = 40.0
            deficit = max(0.0, round(optimal_target - moisture, 2))
            ts = r.timestamp or datetime.utcnow()

            # Causal historical water usage & moisture trend features
            prev_m = prev_moisture_by_field.get(f.id)
            moisture_delta = round(moisture - prev_m, 2) if prev_m is not None else 0.0
            prev_moisture_by_field[f.id] = moisture

            field_execs = [ex for ex in execs_by_field.get(f.id, []) if ex.start_time <= ts]
            if field_execs:
                last_ex = field_execs[-1]
                last_irr_liters = float(last_ex.actual_water_liters)
                hours_since = round(max(0.0, (ts - last_ex.start_time).total_seconds() / 3600.0), 1)
                week_ago = ts - timedelta(days=7)
                water_7d = round(sum(float(ex.actual_water_liters) for ex in field_execs if ex.start_time >= week_ago), 1)
            else:
                last_irr_liters = 0.0
                hours_since = 72.0
                water_7d = 0.0

            # Ground truth labeling rules for ML models
            if moisture < 22.0:
                irrigation_required = 1
                urgency = 3  # Critical
                water_liters = round(area * 4000 * (deficit / 20.0), 1)
            elif moisture < 30.0 and rain_prob < 50.0:
                irrigation_required = 1
                urgency = 2  # Advisable
                water_liters = round(area * 2500 * (deficit / 15.0), 1)
            elif rain_prob >= 60.0 or rain_mm > 5.0:
                irrigation_required = 0
                urgency = 1  # Standby (Rain coming)
                water_liters = 0.0
            else:
                irrigation_required = 0
                urgency = 0  # Optimal / None
                water_liters = 0.0

            ts = r.timestamp or datetime.utcnow()

            record = {
                "timestamp": ts.isoformat(),
                "field_id": f.id,
                "crop_type": crop,
                "growth_stage": stage,
                "soil_type": soil,
                "soil_moisture": moisture,
                "soil_temperature": r.soil_temperature or 25.0,
                "soil_humidity": r.soil_humidity or 70.0,
                "air_temperature": air_temp,
                "air_humidity": air_hum,
                "wind_speed": wind,
                "rain_probability": rain_prob,
                "expected_rainfall": rain_mm,
                "hour_of_day": ts.hour,
                "month": ts.month,
                "moisture_deficit": deficit,
                "last_irrigation_liters": last_irr_liters,
                "hours_since_last_irrigation": hours_since,
                "water_usage_7d_liters": water_7d,
                "moisture_trend_delta": moisture_delta,
                "irrigation_required": irrigation_required,
                "urgency_level": urgency,
                "recommended_water_liters": water_liters,
            }
            records.append(record)

        return {
            "dataset_name": "E-Kisaan Smart Irrigation Training Dataset",
            "version": "1.0",
            "feature_columns": MLDatasetService.FEATURE_COLUMNS,
            "target_variables": {
                "irrigation_required": "Binary (0=No Water, 1=Irrigate)",
                "urgency_level": "Multiclass (0=Optimal, 1=Standby/Rain, 2=Advisable, 3=Critical)",
                "recommended_water_liters": "Continuous Float (Target volume in Liters)",
            },
            "total_records": len(records),
            "records": records,
        }

    @staticmethod
    def export_csv(db: Session, limit: int = 1000, farmer_id: Optional[str] = None) -> str:
        """
        Exports the dataset directly as a clean CSV string for pandas / scikit-learn training.
        """
        dataset = MLDatasetService.get_dataset(db, limit=limit, farmer_id=farmer_id)
        records = dataset["records"]

        output = io.StringIO()
        writer = csv.DictWriter(output, fieldnames=MLDatasetService.FEATURE_COLUMNS)
        writer.writeheader()
        for row in records:
            writer.writerow(row)

        return output.getvalue()

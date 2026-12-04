from typing import Dict, Any, List
from fastapi import APIRouter, Depends
from sqlalchemy import or_
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.models import Field, Sensor, SensorReading, Farmer
from app.schemas.schemas import DashboardSummaryResponse, WeatherResponse
from app.services.weather_service import WeatherService
from app.api.auth import get_current_farmer
from app.api.deps import get_farmer_farm_ids, get_farmer_field_ids

router = APIRouter(prefix="/dashboard", tags=["Dashboard Optimization"])


@router.get("/summary", response_model=DashboardSummaryResponse)
def get_dashboard_summary(
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Optimized single-endpoint dashboard summary:
    - Fetches all registered fields and their associated sensors scoped to the authenticated farmer.
    - Retrieves ONLY the latest reading for each sensor.
    - Fetches cached regional weather without re-querying external APIs.
    - Prevents multiple waterfall requests on initial dashboard load.
    """
    farm_ids = get_farmer_farm_ids(db, current_farmer.id)
    field_ids = get_farmer_field_ids(db, current_farmer.id)

    fields = db.query(Field).filter(Field.farm_id.in_(farm_ids)).all() if farm_ids else []
    if farm_ids or field_ids:
        conditions = []
        if farm_ids:
            conditions.append(Sensor.farm_id.in_(farm_ids))
        if field_ids:
            conditions.append(Sensor.field_id.in_(field_ids))
        sensors = db.query(Sensor).filter(or_(*conditions)).all()
    else:
        sensors = []

    # Pre-fetch latest reading for each sensor
    sensor_list: List[Dict[str, Any]] = []
    for s in sensors:
        latest = (
            db.query(SensorReading)
            .filter(SensorReading.sensor_id == s.id)
            .order_by(SensorReading.timestamp.desc())
            .first()
        )
        sensor_list.append({
            "id": s.id,
            "name": s.name,
            "type": s.type,
            "farmId": s.farm_id or "FARM_01",
            "fieldId": s.field_id,
            "fieldName": s.field_name,
            "status": s.status,
            "batteryLevel": s.battery_level,
            "signalStrength": s.signal_strength,
            "installationDate": s.installation_date,
            "lastUpdated": s.last_updated,
            "soilMoisture": latest.soil_moisture if latest else 38.0,
            "soilTemperature": latest.soil_temperature if latest else 26.0,
            "soilHumidity": latest.soil_humidity if latest else 75.0,
            "thresholds": {
                "criticalLow": s.critical_low,
                "warningLow": s.warning_low,
                "optimalMin": s.optimal_min,
                "optimalMax": s.optimal_max,
                "criticalHigh": s.critical_high,
            }
        })

    field_list: List[Dict[str, Any]] = []
    primary_lat = 15.4589
    primary_lon = 75.0078

    for f in fields:
        sensor_ids = [s.id for s in f.sensors]
        field_list.append({
            "id": f.id,
            "farmId": f.farm_id or "FARM_01",
            "name": f.name,
            "latitude": f.latitude,
            "longitude": f.longitude,
            "area": f.area,
            "areaUnit": f.area_unit,
            "soilType": f.soil_type,
            "cropType": f.crop_type,
            "variety": f.variety or "",
            "sowingDate": f.sowing_date or "",
            "growthStage": f.growth_stage or "Vegetative Stage",
            "expectedHarvestDate": f.expected_harvest_date or "",
            "primarySensorId": f.primary_sensor_id or (sensor_ids[0] if sensor_ids else ""),
            "sensors": sensor_ids,
        })
        if f.id == fields[0].id:
            primary_lat = f.latitude
            primary_lon = f.longitude

    # Get cached weather
    weather = WeatherService.get_weather(lat=primary_lat, lon=primary_lon, db=db)

    active_id = field_list[0]["id"] if field_list else ""

    return DashboardSummaryResponse(
        fields=field_list,
        sensors=sensor_list,
        weather=weather,
        active_field_id=active_id,
    )


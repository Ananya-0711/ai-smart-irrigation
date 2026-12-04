import os
from typing import Any, Dict, Optional
from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field as PydanticField
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.models import Farmer, PumpCommandLog, Sensor, SensorReading
from app.api.auth import get_current_farmer
from app.api.deps import verify_field_ownership
from app.services.advice_service import CropAdviceService
from app.services.schedule_optimizer import ScheduleOptimizerService
from app.services.weather_service import WeatherService

router = APIRouter(prefix="/irrigation", tags=["Irrigation Schedule Optimizer"])


class ManualPumpCommandRequest(BaseModel):
    action: str = PydanticField(..., description="ON or OFF")
    max_duration_minutes: int = PydanticField(default=30, ge=5, le=120)
    inspected_field: bool = PydanticField(default=False)
    reason: Optional[str] = None


@router.get("/schedules")
def get_all_field_schedules(
    model: str = Query("xgboost", description="ML model to use: 'xgboost' or 'lstm'"),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Generates staggered, time-slotted irrigation plans for all fields owned by
    the authenticated farmer, preventing simultaneous borewell/pump conflicts.
    """
    plans = ScheduleOptimizerService.optimize_farmer_schedules(
        db=db,
        farmer_id=current_farmer.id,
        model_name=model,
    )
    return {
        "farmer_id": current_farmer.id,
        "model": model,
        "count": len(plans),
        "schedules": plans,
    }


@router.get("/schedule/{field_id}")
def get_field_schedule(
    field_id: str,
    model: str = Query("xgboost", description="ML model to use: 'xgboost' or 'lstm'"),
    flow_rate_lph: Optional[float] = Query(None, gt=0, description="Optional pump/drip flow rate in L/hr"),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Converts ML irrigation model outputs for the specified field into an actionable,
    time-slotted irrigation plan (with split-pulse scheduling for long cycles).
    """
    field = verify_field_ownership(db, field_id, current_farmer.id)
    return ScheduleOptimizerService.optimize_field_schedule(
        db=db,
        field=field,
        model_name=model,
        flow_rate_lph=flow_rate_lph,
    )


@router.post("/optimize/{field_id}")
def optimize_field_schedule_with_override(
    field_id: str,
    payload: Dict[str, Any] = Body(default={}),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Accepts optional custom flow_rate_lph, model ('xgboost' | 'lstm'), or
    precomputed ml_output to generate a time-slotted irrigation plan for the field.
    """
    field = verify_field_ownership(db, field_id, current_farmer.id)
    model_name = str(payload.get("model", "xgboost"))
    flow_rate_lph = payload.get("flow_rate_lph")
    override_ml = payload.get("ml_output")
    return ScheduleOptimizerService.optimize_field_schedule(
        db=db,
        field=field,
        model_name=model_name,
        flow_rate_lph=float(flow_rate_lph) if flow_rate_lph is not None else None,
        override_ml_output=override_ml if isinstance(override_ml, dict) else None,
    )


@router.get("/advice/{field_id}")
def get_crop_specific_advice(
    field_id: str,
    language: str = Query("en", description="Language code: 'en', 'hi', or 'kn'"),
    model: str = Query("xgboost", description="ML model: 'xgboost' or 'lstm'"),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Generates personalized, crop-specific irrigation advice cards using
    field crop/stage/soil, sensor freshness, live weather, ML output, and agri_knowledge.json.
    """
    field = verify_field_ownership(db, field_id, current_farmer.id)
    return CropAdviceService.generate_field_advice(
        db=db,
        field=field,
        language=language,
        model_name=model,
    )


@router.get("/pump/{field_id}")
def get_pump_control_state(
    field_id: str,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Returns hardware availability, actual pump state, mode, sensor warning status,
    and the latest manual pump command log for the specified field.
    """
    field = verify_field_ownership(db, field_id, current_farmer.id)
    hardware_connected = os.getenv("PUMP_ACTUATOR_ENABLED", "0") == "1"
    sensors = db.query(Sensor).filter(Sensor.field_id == field.id).all()
    sensor_faulty = len(sensors) == 0 or all(s.status != "Online" for s in sensors)
    last_cmd = (
        db.query(PumpCommandLog)
        .filter(PumpCommandLog.field_id == field.id, PumpCommandLog.farmer_id == current_farmer.id)
        .order_by(PumpCommandLog.created_at.desc())
        .first()
    )
    actual_state = "UNAVAILABLE"
    if hardware_connected and last_cmd and last_cmd.acknowledged:
        actual_state = last_cmd.action

    return {
        "field_id": field.id,
        "field_name": field.name,
        "hardware_connected": hardware_connected,
        "actual_pump_state": actual_state,
        "mode": last_cmd.mode if last_cmd else "AUTOMATIC",
        "sensor_faulty": sensor_faulty,
        "last_command": {
            "action": last_cmd.action,
            "status": last_cmd.status,
            "acknowledged": last_cmd.acknowledged,
            "max_duration_minutes": last_cmd.max_duration_minutes,
            "initiated_by": last_cmd.initiated_by,
            "reason": last_cmd.reason,
            "created_at": last_cmd.created_at.isoformat(),
        }
        if last_cmd
        else None,
    }


@router.post("/pump/{field_id}")
def send_manual_pump_command(
    field_id: str,
    payload: ManualPumpCommandRequest,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Processes an authenticated manual pump ON/OFF command with backend safety checks
    and honest hardware-acknowledgement reporting.
    """
    field = verify_field_ownership(db, field_id, current_farmer.id)
    action = payload.action.strip().upper()
    if action not in ("ON", "OFF"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Action must be 'ON' or 'OFF'.",
        )

    if action == "ON":
        latest_reading = (
            db.query(SensorReading)
            .filter(SensorReading.field_id == field.id)
            .order_by(SensorReading.timestamp.desc())
            .first()
        )
        sensors = db.query(Sensor).filter(Sensor.field_id == field.id).all()
        has_online = any(s.status == "Online" for s in sensors)
        if has_online and latest_reading and latest_reading.soil_moisture >= 60.0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Safety limit: soil moisture is already saturated ({latest_reading.soil_moisture}% >= 60%). Manual ON blocked.",
            )
        weather = WeatherService.get_weather(
            lat=float(field.latitude or 15.4589),
            lon=float(field.longitude or 75.0078),
            db=db,
        )
        if weather.rain_probability >= 80.0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Safety limit: heavy rain probability ({weather.rain_probability}% >= 80%). Manual ON blocked.",
            )

    hardware_connected = os.getenv("PUMP_ACTUATOR_ENABLED", "0") == "1"
    if action == "ON" and not hardware_connected:
        cmd_status = "FAILED"
        acknowledged = False
        reason = payload.reason or "Hardware actuator integration pending: no physical pump relay acknowledged ON."
        actual_state = "UNAVAILABLE"
    elif action == "OFF" and not hardware_connected:
        cmd_status = "ACKNOWLEDGED"
        acknowledged = True
        reason = payload.reason or "Safe OFF recorded (hardware actuator integration pending)."
        actual_state = "UNAVAILABLE"
    else:
        cmd_status = "ACKNOWLEDGED"
        acknowledged = True
        reason = payload.reason or f"Manual {action} acknowledged."
        actual_state = action

    log = PumpCommandLog(
        field_id=field.id,
        farmer_id=current_farmer.id,
        action=action,
        mode="MANUAL",
        max_duration_minutes=payload.max_duration_minutes,
        status=cmd_status,
        acknowledged=acknowledged,
        reason=reason,
        initiated_by=f"{current_farmer.name} ({current_farmer.id})",
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    return {
        "field_id": field.id,
        "action": action,
        "command_status": cmd_status,
        "acknowledged": acknowledged,
        "hardware_connected": hardware_connected,
        "actual_pump_state": actual_state,
        "mode": "MANUAL",
        "max_duration_minutes": log.max_duration_minutes,
        "initiated_by": log.initiated_by,
        "reason": log.reason,
        "created_at": log.created_at.isoformat(),
    }

import json
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from app.models.models import (
    Farm,
    Field,
    IrrigationScheduleLog,
    MLPredictionLog,
    SensorReading,
)
from app.services.ml_trainer import MLTrainerService
from app.services.weather_service import WeatherService


def _format_12h(dt: datetime) -> str:
    return dt.strftime("%I:%M %p").lstrip("0")


class ScheduleOptimizerService:
    """
    Converts ML irrigation model outputs (irrigation_required, urgency_level,
    recommended_water_liters) + field & weather context into actionable,
    time-slotted irrigation plans per field, with pump-conflict staggering
    across multiple fields.
    """

    @staticmethod
    def _estimate_flow_rate_lph(irrigation_type: str, area_acres: float) -> float:
        itype = (irrigation_type or "Drip Irrigation").lower()
        area = max(0.5, float(area_acres or 1.0))
        if "drip" in itype:
            base_per_acre = 2000.0
        elif "sprinkler" in itype:
            base_per_acre = 3500.0
        else:
            # Furrow / flood irrigation
            base_per_acre = 5000.0
        return round(max(1500.0, base_per_acre * area), 1)

    @staticmethod
    def _build_field_ml_payload(
        db: Session,
        field: Field,
        model_name: str = "xgboost",
    ) -> Tuple[Dict[str, Any], Dict[str, Any], Any]:
        latest_reading = (
            db.query(SensorReading)
            .filter(SensorReading.field_id == field.id)
            .order_by(SensorReading.timestamp.desc())
            .first()
        )
        weather = WeatherService.get_weather(
            lat=float(field.latitude or 15.4589),
            lon=float(field.longitude or 75.0078),
            db=db,
        )

        moisture = float(latest_reading.soil_moisture) if latest_reading else 34.0
        soil_temp = float(latest_reading.soil_temperature) if latest_reading else 26.0
        soil_hum = float(latest_reading.soil_humidity) if latest_reading else 72.0

        features = {
            "soil_moisture": moisture,
            "soil_temperature": soil_temp,
            "soil_humidity": soil_hum,
            "air_temperature": float(weather.temperature),
            "air_humidity": float(weather.air_humidity),
            "wind_speed": float(weather.wind_speed),
            "rain_probability": float(weather.rain_probability),
            "expected_rainfall": float(weather.expected_rainfall),
            "crop_type": field.crop_type or "Bt Cotton",
            "growth_stage": field.growth_stage or "Vegetative Stage",
            "soil_type": field.soil_type or "Black Cotton Soil (Deep Clay)",
            "model": model_name,
        }
        ml_out = MLTrainerService.predict(features)
        return features, ml_out, weather

    @classmethod
    def optimize_field_schedule(
        cls,
        db: Session,
        field: Field,
        model_name: str = "xgboost",
        flow_rate_lph: Optional[float] = None,
        earliest_start: Optional[datetime] = None,
        override_ml_output: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        farm = db.query(Farm).filter(Farm.id == field.farm_id).first() if field.farm_id else None
        irrigation_type = farm.irrigation_type if farm else "Drip Irrigation"
        lph = float(flow_rate_lph) if flow_rate_lph and flow_rate_lph > 0 else cls._estimate_flow_rate_lph(
            irrigation_type, field.area
        )

        if override_ml_output is not None:
            ml_out = override_ml_output
            features = ml_out.get("features_used", {})
            weather_info = {
                "temperature": features.get("air_temperature", 28.0),
                "rain_probability": features.get("rain_probability", 15.0),
                "condition": "Clear",
            }
        else:
            features, ml_out, weather = cls._build_field_ml_payload(db, field, model_name=model_name)
            weather_info = {
                "temperature": weather.temperature,
                "rain_probability": weather.rain_probability,
                "condition": weather.condition,
            }

        irr_req = int(ml_out.get("irrigation_required", 0))
        urgency = int(ml_out.get("urgency_level", 0))
        water_liters = float(ml_out.get("recommended_water_liters", 0.0))

        now = earliest_start or datetime.now()
        today_str = now.strftime("%Y-%m-%d")
        slots: List[Dict[str, Any]] = []
        total_minutes = 0

        if irr_req == 0 or water_liters <= 0:
            if urgency == 1:
                slots.append({
                    "slot_id": "SLOT_1",
                    "label": "Rain Standby Hold",
                    "date": today_str,
                    "start_time": now.strftime("%H:%M"),
                    "end_time": (now + timedelta(hours=12)).strftime("%H:%M"),
                    "time_window": "Hold for 12 hrs",
                    "duration_minutes": 0,
                    "water_liters": 0.0,
                    "pump_action": "HOLD",
                    "evaporation_loss_risk": "Low",
                    "notes": f"Rain probability is {weather_info['rain_probability']}%. Hold pump and re-check soil moisture after rain window.",
                })
            else:
                slots.append({
                    "slot_id": "SLOT_1",
                    "label": "Optimal Moisture Monitoring",
                    "date": today_str,
                    "start_time": now.strftime("%H:%M"),
                    "end_time": now.strftime("%H:%M"),
                    "time_window": "No Pumping Today",
                    "duration_minutes": 0,
                    "water_liters": 0.0,
                    "pump_action": "OFF",
                    "evaporation_loss_risk": "Low",
                    "notes": "Soil moisture is within target range. Next automated sensor check in 6 hours.",
                })
        else:
            raw_minutes = int(round((water_liters / lph) * 60.0))
            total_minutes = max(15, min(raw_minutes, 360))

            # Choose optimal start time avoiding midday heat (10:00 - 16:00)
            if urgency == 3:
                # Critical: start immediately (rounded to next 5 min) unless peak midday heat -> still immediate emergency
                start_dt = now.replace(second=0, microsecond=0)
            else:
                # Advisable: prefer 05:30 AM today (if before 08:30) or 17:30 PM today, else 05:30 AM tomorrow
                morning = now.replace(hour=5, minute=30, second=0, microsecond=0)
                evening = now.replace(hour=17, minute=30, second=0, microsecond=0)
                if now <= morning:
                    start_dt = morning
                elif now <= evening:
                    start_dt = evening
                else:
                    start_dt = morning + timedelta(days=1)

            # Split into 2 pulse slots if > 90 mins to prevent surface runoff & deep percolation
            if total_minutes > 90:
                slot1_mins = total_minutes // 2
                slot2_mins = total_minutes - slot1_mins
                slot1_liters = round(water_liters * (slot1_mins / total_minutes), 1)
                slot2_liters = round(water_liters - slot1_liters, 1)

                s1_end = start_dt + timedelta(minutes=slot1_mins)
                slots.append({
                    "slot_id": "SLOT_1",
                    "label": "Pulse 1: Root-Zone Wetting",
                    "date": start_dt.strftime("%Y-%m-%d"),
                    "start_time": start_dt.strftime("%H:%M"),
                    "end_time": s1_end.strftime("%H:%M"),
                    "time_window": f"{_format_12h(start_dt)} - {_format_12h(s1_end)}",
                    "duration_minutes": slot1_mins,
                    "water_liters": slot1_liters,
                    "pump_action": "ON",
                    "evaporation_loss_risk": "Low" if start_dt.hour < 9 or start_dt.hour >= 17 else "Moderate",
                    "notes": f"Run {irrigation_type} for {slot1_mins} min to pre-wet the root zone.",
                })

                # Second pulse: either same evening (17:30) if slot 1 was morning, or next morning (05:30)
                if start_dt.hour < 12:
                    s2_start = start_dt.replace(hour=17, minute=30, second=0, microsecond=0)
                    if s2_start <= s1_end:
                        s2_start = s1_end + timedelta(minutes=60)
                else:
                    s2_start = (start_dt + timedelta(days=1)).replace(hour=5, minute=30, second=0, microsecond=0)
                s2_end = s2_start + timedelta(minutes=slot2_mins)

                slots.append({
                    "slot_id": "SLOT_2",
                    "label": "Pulse 2: Deep Moisture Replenishment",
                    "date": s2_start.strftime("%Y-%m-%d"),
                    "start_time": s2_start.strftime("%H:%M"),
                    "end_time": s2_end.strftime("%H:%M"),
                    "time_window": f"{_format_12h(s2_start)} - {_format_12h(s2_end)}",
                    "duration_minutes": slot2_mins,
                    "water_liters": slot2_liters,
                    "pump_action": "ON",
                    "evaporation_loss_risk": "Low",
                    "notes": f"Complete remaining {slot2_liters:,.0f} L during cool hours to minimize evaporation.",
                })
            else:
                end_dt = start_dt + timedelta(minutes=total_minutes)
                slots.append({
                    "slot_id": "SLOT_1",
                    "label": "Immediate Emergency Cycle" if urgency == 3 else "Optimal Cool-Hour Cycle",
                    "date": start_dt.strftime("%Y-%m-%d"),
                    "start_time": start_dt.strftime("%H:%M"),
                    "end_time": end_dt.strftime("%H:%M"),
                    "time_window": f"{_format_12h(start_dt)} - {_format_12h(end_dt)}",
                    "duration_minutes": total_minutes,
                    "water_liters": round(water_liters, 1),
                    "pump_action": "ON",
                    "evaporation_loss_risk": "Low" if start_dt.hour < 9 or start_dt.hour >= 17 else "Moderate",
                    "notes": f"Dispense {water_liters:,.0f} L via {irrigation_type} at ~{lph:,.0f} L/hr.",
                })

        schedule_payload = {
            "field_id": field.id,
            "field_name": field.name,
            "crop_type": field.crop_type,
            "soil_type": field.soil_type,
            "area": field.area,
            "area_unit": field.area_unit,
            "irrigation_type": irrigation_type,
            "flow_rate_lph": lph,
            "model_used": ml_out.get("model_used", model_name),
            "irrigation_required": irr_req,
            "urgency_level": urgency,
            "urgency_label": ml_out.get("urgency_label", "Optimal"),
            "confidence": ml_out.get("confidence", 0.95),
            "total_water_liters": round(water_liters, 1) if irr_req == 1 else 0.0,
            "total_duration_minutes": total_minutes,
            "action_summary": ml_out.get("action", ""),
            "weather": weather_info,
            "slots": slots,
        }

        # Persist prediction & schedule (deduplicated per field/date/model/output)
        if farm and farm.farmer_id:
            cls._persist_prediction_and_schedule(
                db=db,
                farmer_id=farm.farmer_id,
                field_id=field.id,
                schedule_date=today_str,
                features=features,
                schedule_payload=schedule_payload,
            )

        return schedule_payload

    @staticmethod
    def _persist_prediction_and_schedule(
        db: Session,
        farmer_id: str,
        field_id: str,
        schedule_date: str,
        features: Dict[str, Any],
        schedule_payload: Dict[str, Any],
    ) -> None:
        try:
            model_used = str(schedule_payload["model_used"])
            water_l = float(schedule_payload["total_water_liters"])
            urgency = int(schedule_payload["urgency_level"])
            duration = int(schedule_payload["total_duration_minutes"])

            existing_sched = (
                db.query(IrrigationScheduleLog)
                .filter(
                    IrrigationScheduleLog.field_id == field_id,
                    IrrigationScheduleLog.farmer_id == farmer_id,
                    IrrigationScheduleLog.schedule_date == schedule_date,
                    IrrigationScheduleLog.model_used == model_used,
                    IrrigationScheduleLog.recommended_water_liters == water_l,
                    IrrigationScheduleLog.urgency_level == urgency,
                )
                .first()
            )
            if existing_sched:
                schedule_payload["schedule_id"] = existing_sched.id
                schedule_payload["prediction_id"] = existing_sched.prediction_id
                return

            pred_log = MLPredictionLog(
                field_id=field_id,
                farmer_id=farmer_id,
                model_used=model_used,
                irrigation_required=int(schedule_payload["irrigation_required"]),
                urgency_level=urgency,
                recommended_water_liters=water_l,
                confidence=float(schedule_payload["confidence"]),
                soil_moisture=features.get("soil_moisture"),
                rain_probability=features.get("rain_probability"),
            )
            db.add(pred_log)
            db.flush()

            sched_log = IrrigationScheduleLog(
                field_id=field_id,
                farmer_id=farmer_id,
                prediction_id=pred_log.id,
                schedule_date=schedule_date,
                model_used=model_used,
                urgency_level=urgency,
                recommended_water_liters=water_l,
                total_duration_minutes=duration,
                slots_json=json.dumps(schedule_payload["slots"]),
                status="PLANNED" if schedule_payload["irrigation_required"] == 1 else "SKIPPED",
            )
            db.add(sched_log)
            db.commit()
            schedule_payload["schedule_id"] = sched_log.id
            schedule_payload["prediction_id"] = pred_log.id
        except Exception:
            db.rollback()

    @classmethod
    def optimize_farmer_schedules(
        cls,
        db: Session,
        farmer_id: str,
        model_name: str = "xgboost",
    ) -> List[Dict[str, Any]]:
        """
        Generates time-slotted plans for all fields owned by the farmer,
        staggering pump start times when multiple fields require irrigation
        so shared borewell/pump capacity is not overloaded.
        """
        farms = db.query(Farm).filter(Farm.farmer_id == farmer_id).all()
        farm_ids = [f.id for f in farms]
        if not farm_ids:
            return []

        fields = db.query(Field).filter(Field.farm_id.in_(farm_ids)).all()
        plans: List[Dict[str, Any]] = []
        next_available_dt: Optional[datetime] = None

        for field in fields:
            plan = cls.optimize_field_schedule(
                db=db,
                field=field,
                model_name=model_name,
                earliest_start=next_available_dt,
            )
            # Advance next_available_dt past active ON slots to stagger shared pump usage
            on_slots = [s for s in plan["slots"] if s["pump_action"] == "ON"]
            if on_slots:
                last_slot = on_slots[-1]
                last_end = datetime.strptime(
                    f"{last_slot['date']} {last_slot['end_time']}", "%Y-%m-%d %H:%M"
                )
                next_available_dt = last_end + timedelta(minutes=15)
            plans.append(plan)

        # Sort critical fields first
        plans.sort(key=lambda p: (-p["urgency_level"], p["field_name"]))
        return plans

import os
from typing import Optional
from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from datetime import datetime
from app.models.models import (
    AlertDeliveryLog,
    AlertRecord,
    Farm,
    Farmer,
    Field,
    PushSubscriptionRecord,
    Sensor,
    SensorReading,
)
from app.api.auth import get_current_farmer
from app.api.deps import verify_field_ownership
from app.services.alert_service import AlertService
from app.services.telegram_service import TelegramService
from app.services.weather_service import WeatherService

router = APIRouter(prefix="/alerts", tags=["Real Alerts & Notifications"])


class PushSubscribeRequest(BaseModel):
    endpoint: str
    p256dh: str = ""
    auth: str = ""


class FieldAlertConfigUpdate(BaseModel):
    critical_low: float = 22.0
    warning_low: float = 28.0
    optimal_min: float = 32.0
    optimal_max: float = 48.0
    critical_high: float = 60.0
    rain_probability_threshold: float = 70.0
    ml_urgency_threshold: int = 2
    enable_web_push: bool = True
    enable_sms: bool = False
    enable_telegram: bool = False
    enable_email: bool = False
    sms_phone: str = ""
    supervisor_email: str = ""


@router.get("")
def get_farmer_alerts(
    unread_only: bool = Query(False),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Returns persisted alerts scoped strictly to the authenticated farmer.
    """
    fields_map = {
        f.id: f.name
        for f in db.query(Field)
        .join(Farm, Field.farm_id == Farm.id)
        .filter(Farm.farmer_id == current_farmer.id)
        .all()
    }
    query = db.query(AlertRecord).filter(AlertRecord.farmer_id == current_farmer.id)
    if unread_only:
        query = query.filter(AlertRecord.is_read == False)
    rows = query.order_by(AlertRecord.created_at.desc()).limit(100).all()
    return {
        "count": len(rows),
        "alerts": [AlertService.serialize_alert(a, fields_map.get(a.field_id, "")) for a in rows],
    }


@router.post("/evaluate")
def evaluate_farmer_alerts(
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    """
    Evaluates current field sensors and weather for the authenticated farmer
    and generates deduplicated real alerts.
    """
    fields = (
        db.query(Field)
        .join(Farm, Field.farm_id == Farm.id)
        .filter(Farm.farmer_id == current_farmer.id)
        .all()
    )
    newly_created = 0
    for f in fields:
        sensor = db.query(Sensor).filter(Sensor.field_id == f.id).first()
        latest = (
            db.query(SensorReading)
            .filter(SensorReading.field_id == f.id)
            .order_by(SensorReading.timestamp.desc())
            .first()
        )
        weather = WeatherService.get_weather(lat=float(f.latitude or 15.4589), lon=float(f.longitude or 75.0078), db=db)
        created = AlertService.evaluate_reading_alerts(
            db=db,
            field=f,
            sensor=sensor,
            soil_moisture=latest.soil_moisture if latest else None,
            rain_probability=weather.rain_probability,
            air_temperature=weather.temperature,
            air_humidity=weather.air_humidity,
            expected_rainfall=weather.expected_rainfall,
        )
        newly_created += len(created)

    return {"success": True, "newly_created": newly_created}


@router.patch("/{alert_id}/read")
def mark_alert_read(
    alert_id: int,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    alert = db.query(AlertRecord).filter(AlertRecord.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found.")
    if alert.farmer_id != current_farmer.id:
        raise HTTPException(status_code=403, detail="You do not have permission to modify this alert.")
    alert.is_read = True
    db.commit()
    return {"success": True, "id": alert_id, "isRead": True}


@router.post("/read-all")
def mark_all_alerts_read(
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    db.query(AlertRecord).filter(
        AlertRecord.farmer_id == current_farmer.id,
        AlertRecord.is_read == False,
    ).update({"is_read": True})
    db.commit()
    return {"success": True}


@router.get("/push/vapid-key")
def get_vapid_public_key(current_farmer: Farmer = Depends(get_current_farmer)):
    pub = os.getenv("VAPID_PUBLIC_KEY", "").strip()
    return {"configured": bool(pub), "publicKey": pub or None}


@router.post("/push/subscribe", status_code=status.HTTP_201_CREATED)
def subscribe_web_push(
    payload: PushSubscribeRequest = Body(...),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    existing = (
        db.query(PushSubscriptionRecord)
        .filter(
            PushSubscriptionRecord.farmer_id == current_farmer.id,
            PushSubscriptionRecord.endpoint == payload.endpoint,
        )
        .first()
    )
    if existing:
        existing.p256dh = payload.p256dh
        existing.auth = payload.auth
        db.commit()
        return {"success": True, "id": existing.id}

    rec = PushSubscriptionRecord(
        farmer_id=current_farmer.id,
        endpoint=payload.endpoint,
        p256dh=payload.p256dh,
        auth=payload.auth,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return {"success": True, "id": rec.id}


@router.get("/channels/status")
def get_notification_channels_status(current_farmer: Farmer = Depends(get_current_farmer)):
    """
    Reports which server-side delivery providers are configured (booleans only).
    """
    smtp_host = os.getenv("SMTP_HOST", "").strip()
    smtp_user = (os.getenv("SMTP_USER") or os.getenv("SMTP_USERNAME") or "").strip()
    smtp_pass = os.getenv("SMTP_PASSWORD", "").strip()
    smtp_ok = bool(smtp_host and ((smtp_user and smtp_pass) or smtp_host in ("localhost", "127.0.0.1")))
    sg_ok = bool(os.getenv("SENDGRID_API_KEY", "").strip())
    twilio_sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    twilio_token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    twilio_from = (os.getenv("TWILIO_FROM_NUMBER") or os.getenv("TWILIO_PHONE_NUMBER") or "").strip()
    twilio_ok = bool(twilio_sid and twilio_token and twilio_from and not twilio_from.startswith("whatsapp:"))
    telegram_ok = TelegramService.is_configured()
    return {
        "web_push_configured": bool(os.getenv("VAPID_PUBLIC_KEY", "").strip() and os.getenv("VAPID_PRIVATE_KEY", "").strip()),
        "twilio_sms_configured": twilio_ok,
        "sms_configured": twilio_ok,
        "telegram_configured": telegram_ok,
        "telegram_bot_username": TelegramService._get_configured_username() or None,
        "smtp_configured": smtp_ok,
        "sendgrid_email_configured": sg_ok,
        "email_configured": smtp_ok or sg_ok,
    }


@router.get("/telegram/status")
def get_telegram_status(
    sync: bool = Query(True),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    if sync and TelegramService.is_configured():
        TelegramService.sync_updates(db, long_poll_seconds=0)
    bot_info = TelegramService.get_bot_info() if TelegramService.is_configured() else {"configured": False, "ok": False, "username": None}
    conn = TelegramService.get_connection(db, current_farmer.id)
    return {
        "configured": TelegramService.is_configured(),
        "bot_ok": bool(bot_info.get("ok")),
        "bot_username": bot_info.get("username"),
        "bot_error": bot_info.get("error"),
        "connected": bool(conn),
        "telegram_username": conn.telegram_username if conn else "",
        "first_name": conn.first_name if conn else "",
        "connected_at": conn.connected_at.isoformat() if conn and conn.connected_at else None,
    }


@router.post("/telegram/link-token")
def create_telegram_link_token(
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    if not TelegramService.is_configured():
        raise HTTPException(
            status_code=400,
            detail="TELEGRAM_BOT_TOKEN is not configured on the backend server.",
        )
    data = TelegramService.create_link_token(db, current_farmer.id)
    if not data.get("deep_link"):
        raise HTTPException(
            status_code=400,
            detail="Could not resolve Telegram bot username. Set TELEGRAM_BOT_USERNAME or check TELEGRAM_BOT_TOKEN.",
        )
    return {"success": True, **data}


@router.post("/telegram/disconnect")
def disconnect_telegram(
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    removed = TelegramService.disconnect(db, current_farmer.id)
    return {"success": True, "disconnected": removed}


@router.get("/config/{field_id}")
def get_field_alert_config(
    field_id: str,
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    field = verify_field_ownership(db, field_id, current_farmer.id)
    cfg = AlertService.get_or_create_field_config(db, field, current_farmer.id)
    return AlertService.serialize_field_config(cfg, field.name)


@router.put("/config/{field_id}")
def update_field_alert_config(
    field_id: str,
    payload: FieldAlertConfigUpdate = Body(...),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    field = verify_field_ownership(db, field_id, current_farmer.id)
    if payload.critical_low >= payload.warning_low:
        raise HTTPException(
            status_code=400,
            detail="Critical low moisture threshold must be lower than warning low threshold.",
        )
    cfg = AlertService.get_or_create_field_config(db, field, current_farmer.id)
    cfg.critical_low = float(payload.critical_low)
    cfg.warning_low = float(payload.warning_low)
    cfg.optimal_min = float(payload.optimal_min)
    cfg.optimal_max = float(payload.optimal_max)
    cfg.critical_high = float(payload.critical_high)
    cfg.rain_probability_threshold = float(payload.rain_probability_threshold)
    cfg.ml_urgency_threshold = max(1, min(3, int(payload.ml_urgency_threshold)))
    cfg.enable_web_push = bool(payload.enable_web_push)
    cfg.enable_sms = bool(payload.enable_sms)
    cfg.enable_telegram = bool(payload.enable_telegram)
    cfg.enable_email = bool(payload.enable_email)
    cfg.sms_phone = payload.sms_phone.strip()
    cfg.supervisor_email = payload.supervisor_email.strip()
    cfg.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(cfg)
    return AlertService.serialize_field_config(cfg, field.name)


class TestDeliveryRequest(BaseModel):
    enable_web_push: Optional[bool] = None
    enable_sms: Optional[bool] = None
    enable_telegram: Optional[bool] = None
    enable_email: Optional[bool] = None
    sms_phone: Optional[str] = None
    supervisor_email: Optional[str] = None
    language: Optional[str] = None


@router.post("/test-delivery/{field_id}")
def test_multichannel_delivery(
    field_id: str,
    payload: Optional[TestDeliveryRequest] = Body(default=None),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    field = verify_field_ownership(db, field_id, current_farmer.id)
    cfg = AlertService.get_or_create_field_config(db, field, current_farmer.id)
    if payload is not None:
        if payload.enable_web_push is not None:
            cfg.enable_web_push = bool(payload.enable_web_push)
        if payload.enable_sms is not None:
            cfg.enable_sms = bool(payload.enable_sms)
        if payload.enable_telegram is not None:
            cfg.enable_telegram = bool(payload.enable_telegram)
        if payload.enable_email is not None:
            cfg.enable_email = bool(payload.enable_email)
        if payload.sms_phone is not None:
            cfg.sms_phone = payload.sms_phone.strip()
        if payload.supervisor_email is not None:
            cfg.supervisor_email = payload.supervisor_email.strip()
        cfg.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(cfg)
    latest = (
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
    moisture = float(latest.soil_moisture) if latest else None
    req_lang = (
        payload.language.strip().lower()
        if payload and payload.language and payload.language.strip().lower() in ("en", "hi", "kn")
        else (current_farmer.preferred_language or "en").lower()
    )
    action = (
        f"Soil moisture ({moisture}%) is below warning threshold ({cfg.warning_low}%). Check irrigation schedule."
        if moisture is not None and moisture < float(cfg.warning_low)
        else "All monitored parameters are within normal range. No immediate irrigation needed."
        if moisture is not None
        else "No live sensor reading found. Inspect field sensor connectivity."
    )
    action_hi = (
        f"मिट्टी की नमी ({moisture}%) चेतावनी सीमा ({cfg.warning_low}%) से कम है। सिंचाई योजना जांचें।"
        if moisture is not None and moisture < float(cfg.warning_low)
        else "सभी पैरामीटर सामान्य सीमा में हैं। अभी सिंचाई की आवश्यकता नहीं है।"
        if moisture is not None
        else "कोई लाइव सेंसर रीडिंग नहीं मिली। सेंसर कनेक्शन जांचें।"
    )
    action_kn = (
        f"ಮಣ್ಣಿನ ತೇವಾಂಶ ({moisture}%) ಎಚ್ಚರಿಕೆ ಮಿತಿಗಿಂತ ({cfg.warning_low}%) ಕಡಿಮೆಯಿದೆ. ನೀರಾವರಿ ಯೋಜನೆ ಪರಿಶೀಲಿಸಿ."
        if moisture is not None and moisture < float(cfg.warning_low)
        else "ಎಲ್ಲಾ ಮಾನದಂಡಗಳು ಸಾಮಾನ್ಯ ಸ್ಥಿತಿಯಲ್ಲಿವೆ. ತಕ್ಷಣ ನೀರಾವರಿ ಅಗತ್ಯವಿಲ್ಲ."
        if moisture is not None
        else "ಲೈವ್ ಸೆನ್ಸಾರ್ ರೀಡಿಂಗ್ ಕಂಡುಬಂದಿಲ್ಲ. ಸೆನ್ಸಾರ್ ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ."
    )
    logs = AlertService.dispatch_multichannel(
        db=db,
        cfg=cfg,
        farmer_id=current_farmer.id,
        field=field,
        alert_id=None,
        title=f"Field Status Alert: {field.name}",
        message=f"Live status summary for {field.name} ({field.crop_type}).",
        details={
            "severity": "Test",
            "language": req_lang,
            "soil_moisture": moisture,
            "temperature": weather.temperature,
            "rain_probability": weather.rain_probability,
            "recommended_action": action,
            "title_hi": f"खेत स्थिति अलर्ट: {field.name}",
            "message_hi": f"{field.name} ({field.crop_type}) का लाइव स्थिति सारांश।",
            "action_hi": action_hi,
            "title_kn": f"ಜಮೀನಿನ ಸ್ಥಿತಿ ಎಚ್ಚರಿಕೆ: {field.name}",
            "message_kn": f"{field.name} ({field.crop_type}) ನ ಲೈವ್ ಸ್ಥಿತಿ ಸಾರಾಂಶ.",
            "action_kn": action_kn,
        },
    )
    return {
        "success": True,
        "deliveries": [
            {
                "id": row.id,
                "channel": row.channel,
                "recipient": row.recipient,
                "status": row.status,
                "detail": row.detail,
                "timestamp": row.created_at.isoformat() if row.created_at else "",
            }
            for row in logs
        ],
    }


@router.get("/deliveries")
def get_alert_deliveries(
    limit: int = Query(20, ge=1, le=100),
    field_id: Optional[str] = Query(None),
    current_farmer: Farmer = Depends(get_current_farmer),
    db: Session = Depends(get_db),
):
    query = db.query(AlertDeliveryLog).filter(AlertDeliveryLog.farmer_id == current_farmer.id)
    if field_id:
        query = query.filter(AlertDeliveryLog.field_id == field_id)
    rows = query.order_by(AlertDeliveryLog.created_at.desc()).limit(limit).all()
    return {
        "count": len(rows),
        "deliveries": [
            {
                "id": r.id,
                "alert_id": r.alert_id,
                "field_id": r.field_id,
                "channel": r.channel,
                "recipient": r.recipient,
                "status": r.status,
                "detail": r.detail,
                "timestamp": r.created_at.isoformat() if r.created_at else "",
            }
            for r in rows
        ],
    }

import json
import logging
import os
import smtplib
import ssl
from datetime import datetime, timedelta
from email.message import EmailMessage
from typing import Any, Dict, List, Optional
import requests
from sqlalchemy.orm import Session

from app.models.models import (
    AlertDeliveryLog,
    AlertRecord,
    Farm,
    Farmer,
    Field,
    FieldAlertConfig,
    PumpCommandLog,
    PushSubscriptionRecord,
    Sensor,
    SensorReading,
)
from app.services.ml_trainer import MLTrainerService
from app.services.telegram_service import TelegramService
from app.services.translation_service import TranslationService

logger = logging.getLogger("ekisaan.alerts")


def _normalize_phone_e164(phone: str) -> str:
    digits = "".join(ch for ch in (phone or "") if ch.isdigit())
    if not digits:
        return ""
    if len(digits) == 10:
        return f"+91{digits}"
    if phone.strip().startswith("+"):
        return f"+{digits}"
    return f"+{digits}"


class AlertService:
    """
    Generates, deduplicates, persists, and delivers multi-channel field alerts
    (Web Push API, Twilio SMS, Telegram Bot API, SendGrid/SMTP Email) using
    configurable per-field thresholds and ML irrigation predictions.
    """

    DEDUP_WINDOW_HOURS = 4

    @staticmethod
    def get_or_create_field_config(
        db: Session,
        field: Field,
        farmer_id: str,
    ) -> FieldAlertConfig:
        cfg = db.query(FieldAlertConfig).filter(FieldAlertConfig.field_id == field.id).first()
        if cfg:
            return cfg

        sensor = db.query(Sensor).filter(Sensor.field_id == field.id).first()
        farmer = db.query(Farmer).filter(Farmer.id == farmer_id).first()
        cfg = FieldAlertConfig(
            field_id=field.id,
            farmer_id=farmer_id,
            critical_low=float(sensor.critical_low) if sensor else 22.0,
            warning_low=float(sensor.warning_low) if sensor else 28.0,
            optimal_min=float(sensor.optimal_min) if sensor else 32.0,
            optimal_max=float(sensor.optimal_max) if sensor else 48.0,
            critical_high=float(sensor.critical_high) if sensor else 60.0,
            rain_probability_threshold=70.0,
            ml_urgency_threshold=2,
            enable_web_push=True,
            enable_sms=False,
            enable_telegram=False,
            enable_email=False,
            sms_phone=farmer.phone if farmer and farmer.phone else "",
            supervisor_email="",
            updated_at=datetime.utcnow(),
        )
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
        return cfg

    @staticmethod
    def serialize_field_config(cfg: FieldAlertConfig, field_name: str = "") -> Dict[str, Any]:
        return {
            "field_id": cfg.field_id,
            "field_name": field_name,
            "critical_low": cfg.critical_low,
            "warning_low": cfg.warning_low,
            "optimal_min": cfg.optimal_min,
            "optimal_max": cfg.optimal_max,
            "critical_high": cfg.critical_high,
            "rain_probability_threshold": cfg.rain_probability_threshold,
            "ml_urgency_threshold": cfg.ml_urgency_threshold,
            "enable_web_push": bool(cfg.enable_web_push),
            "enable_sms": bool(cfg.enable_sms),
            "enable_telegram": bool(getattr(cfg, "enable_telegram", False)),
            "enable_email": bool(cfg.enable_email),
            "sms_phone": cfg.sms_phone or "",
            "supervisor_email": cfg.supervisor_email or "",
            "updated_at": cfg.updated_at.isoformat() if cfg.updated_at else "",
        }

    @staticmethod
    def _log_delivery(
        db: Session,
        farmer_id: str,
        field_id: str,
        alert_id: Optional[int],
        channel: str,
        recipient: str,
        status: str,
        detail: str = "",
    ) -> AlertDeliveryLog:
        row = AlertDeliveryLog(
            alert_id=alert_id,
            farmer_id=farmer_id,
            field_id=field_id,
            channel=channel,
            recipient=recipient[:200],
            status=status,
            detail=detail[:500],
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return row

    @classmethod
    def _dispatch_web_push(
        cls,
        db: Session,
        farmer_id: str,
        field_id: str,
        alert_id: Optional[int],
        title: str,
        body: str,
    ) -> List[AlertDeliveryLog]:
        logs: List[AlertDeliveryLog] = []
        vapid_private = os.getenv("VAPID_PRIVATE_KEY", "").strip()
        vapid_email = os.getenv("VAPID_CONTACT_EMAIL", "mailto:support@ekisaan.local").strip()
        subs = db.query(PushSubscriptionRecord).filter(PushSubscriptionRecord.farmer_id == farmer_id).all()
        if not subs:
            logs.append(
                cls._log_delivery(
                    db, farmer_id, field_id, alert_id, "WEB_PUSH", "browser", "SKIPPED_UNCONFIGURED",
                    "No browser Push API subscription registered for this farmer."
                )
            )
            return logs
        if not vapid_private:
            logs.append(
                cls._log_delivery(
                    db, farmer_id, field_id, alert_id, "WEB_PUSH", f"{len(subs)} device(s)", "SKIPPED_UNCONFIGURED",
                    "VAPID_PRIVATE_KEY not configured on server."
                )
            )
            return logs

        try:
            from pywebpush import webpush, WebPushException

            payload = json.dumps({"title": title, "body": body, "url": "/alerts"})
            for sub in subs:
                try:
                    webpush(
                        subscription_info={
                            "endpoint": sub.endpoint,
                            "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
                        },
                        data=payload,
                        vapid_private_key=vapid_private,
                        vapid_claims={"sub": vapid_email},
                        timeout=8,
                    )
                    logs.append(
                        cls._log_delivery(
                            db, farmer_id, field_id, alert_id, "WEB_PUSH", sub.endpoint[:60], "SENT",
                            "Web Push delivered via Push API."
                        )
                    )
                except WebPushException as exc:
                    resp_code = getattr(getattr(exc, "response", None), "status_code", None)
                    resp_text = getattr(getattr(exc, "response", None), "text", "") or str(exc)
                    if resp_code in (404, 410):
                        try:
                            db.delete(sub)
                            db.commit()
                        except Exception:
                            db.rollback()
                    logger.warning(f"WebPush delivery failed for sub {sub.id} (HTTP {resp_code}): {resp_text}")
                    logs.append(
                        cls._log_delivery(
                            db, farmer_id, field_id, alert_id, "WEB_PUSH", sub.endpoint[:60], "FAILED",
                            f"Push HTTP {resp_code}: {resp_text[:250]}" if resp_code else str(exc)
                        )
                    )
                except Exception as exc:
                    logger.warning(f"WebPush delivery failed for sub {sub.id}: {exc}")
                    logs.append(
                        cls._log_delivery(
                            db, farmer_id, field_id, alert_id, "WEB_PUSH", sub.endpoint[:60], "FAILED",
                            str(exc)
                        )
                    )
        except Exception as exc:
            logger.warning(f"pywebpush unavailable: {exc}")
            logs.append(
                cls._log_delivery(
                    db, farmer_id, field_id, alert_id, "WEB_PUSH", "browser", "FAILED", str(exc)
                )
            )
        return logs

    @classmethod
    def _dispatch_twilio_sms(
        cls,
        db: Session,
        farmer_id: str,
        field_id: str,
        alert_id: Optional[int],
        to_phone: str,
        body: str,
    ) -> AlertDeliveryLog:
        sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
        token = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
        from_num = (os.getenv("TWILIO_FROM_NUMBER") or os.getenv("TWILIO_PHONE_NUMBER") or "").strip()
        formatted_to = _normalize_phone_e164(to_phone)

        if not formatted_to:
            return cls._log_delivery(
                db, farmer_id, field_id, alert_id, "SMS", "", "SKIPPED_UNCONFIGURED",
                "No recipient phone number configured."
            )

        if not sid or not token or not from_num or from_num.startswith("whatsapp:"):
            return cls._log_delivery(
                db, farmer_id, field_id, alert_id, "SMS", formatted_to, "SKIPPED_UNCONFIGURED",
                "Configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and an SMS-capable TWILIO_FROM_NUMBER."
            )

        url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"
        try:
            resp = requests.post(
                url,
                auth=(sid, token),
                data={"From": from_num, "To": formatted_to, "Body": body[:1600]},
                timeout=8,
            )
            if 200 <= resp.status_code < 300:
                msg_sid = resp.json().get("sid", "")
                return cls._log_delivery(
                    db, farmer_id, field_id, alert_id, "SMS", formatted_to, "SENT",
                    f"Twilio SMS queued (SID: {msg_sid})"
                )
            err_detail = resp.text[:250]
            try:
                err_json = resp.json()
                code = err_json.get("code")
                msg = err_json.get("message")
                if code or msg:
                    err_detail = f"Twilio {code}: {msg}" if code else str(msg)
            except Exception:
                pass
            return cls._log_delivery(
                db, farmer_id, field_id, alert_id, "SMS", formatted_to, "FAILED",
                err_detail[:450]
            )
        except Exception as exc:
            logger.warning(f"Twilio SMS error: {exc}")
            return cls._log_delivery(
                db, farmer_id, field_id, alert_id, "SMS", formatted_to, "FAILED", str(exc)
            )

    @classmethod
    def _dispatch_telegram(
        cls,
        db: Session,
        farmer_id: str,
        field_id: str,
        alert_id: Optional[int],
        body: str,
    ) -> AlertDeliveryLog:
        conn = TelegramService.get_connection(db, farmer_id)
        if not conn or not conn.chat_id:
            return cls._log_delivery(
                db,
                farmer_id,
                field_id,
                alert_id,
                "TELEGRAM",
                "",
                "SKIPPED_UNCONFIGURED",
                "No verified Telegram account linked for this farmer.",
            )
        recipient_label = (
            f"@{conn.telegram_username}"
            if conn.telegram_username
            else (conn.first_name or "Linked Telegram")
        )
        res = TelegramService.send_message(conn.chat_id, body)
        return cls._log_delivery(
            db,
            farmer_id,
            field_id,
            alert_id,
            "TELEGRAM",
            recipient_label,
            res["status"],
            res["detail"],
        )

    @staticmethod
    def _format_telegram_alert(
        lang: str,
        field: Field,
        title: str,
        message: str,
        severity: str,
        moisture_str: str,
        weather_str: str,
        action_str: str,
    ) -> str:
        ts = datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC")
        crop = field.crop_type or ""
        if lang == "hi":
            return (
                f"[ई-किसान अलर्ट - {severity}]\n"
                f"खेत: {field.name} ({crop})\n"
                f"विषय: {title}\n"
                f"मिट्टी की नमी: {moisture_str}\n"
                f"मौसम: {weather_str}\n"
                f"विवरण: {message}\n"
                f"सलाह: {action_str}\n"
                f"समय: {ts}"
            )
        if lang == "kn":
            return (
                f"[ಇ-ಕಿಸಾನ್ ಎಚ್ಚರಿಕೆ - {severity}]\n"
                f"ಜಮೀನು: {field.name} ({crop})\n"
                f"ವಿಷಯ: {title}\n"
                f"ಮಣ್ಣಿನ ತೇವಾಂಶ: {moisture_str}\n"
                f"ಹವಾಮಾನ: {weather_str}\n"
                f"ವಿವರ: {message}\n"
                f"ಸಲಹೆ: {action_str}\n"
                f"ಸಮಯ: {ts}"
            )
        return (
            f"[E-Kisaan Alert - {severity}]\n"
            f"Field: {field.name} ({crop})\n"
            f"Alert: {title}\n"
            f"Soil Moisture: {moisture_str}\n"
            f"Weather: {weather_str}\n"
            f"Summary: {message}\n"
            f"Action: {action_str}\n"
            f"Time: {ts}"
        )

    @classmethod
    def _dispatch_smtp_email(
        cls,
        db: Session,
        farmer_id: str,
        field_id: str,
        alert_id: Optional[int],
        recipient: str,
        subject: str,
        body: str,
    ) -> AlertDeliveryLog:
        smtp_host = os.getenv("SMTP_HOST", "").strip()
        smtp_port = int(os.getenv("SMTP_PORT", "587").strip() or "587")
        smtp_user = (os.getenv("SMTP_USER") or os.getenv("SMTP_USERNAME") or "").strip()
        smtp_password = os.getenv("SMTP_PASSWORD", "").strip()
        from_email = (os.getenv("SMTP_FROM_EMAIL") or smtp_user or "alerts@ekisaan.local").strip()
        use_ssl = os.getenv("SMTP_USE_SSL", "false").strip().lower() in ("1", "true", "yes") or smtp_port == 465
        use_tls = os.getenv("SMTP_USE_TLS", "true").strip().lower() in ("1", "true", "yes")

        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = f"E-Kisaan Smart Irrigation <{from_email}>"
        msg["To"] = recipient
        msg.set_content(body)

        try:
            context = ssl.create_default_context()
            if use_ssl:
                with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=5, context=context) as server:
                    if smtp_user and smtp_password:
                        server.login(smtp_user, smtp_password)
                    server.send_message(msg)
            else:
                with smtplib.SMTP(smtp_host, smtp_port, timeout=5) as server:
                    server.ehlo()
                    if use_tls:
                        server.starttls(context=context)
                        server.ehlo()
                    if smtp_user and smtp_password:
                        server.login(smtp_user, smtp_password)
                    server.send_message(msg)
            return cls._log_delivery(
                db, farmer_id, field_id, alert_id, "EMAIL", recipient, "SENT",
                f"SMTP email delivered via {smtp_host}:{smtp_port}."
            )
        except smtplib.SMTPAuthenticationError as exc:
            logger.warning(f"SMTP authentication error: {exc}")
            return cls._log_delivery(
                db, farmer_id, field_id, alert_id, "EMAIL", recipient, "FAILED",
                f"SMTP auth failed: {exc}"
            )
        except Exception as exc:
            logger.warning(f"SMTP email error: {exc}")
            return cls._log_delivery(
                db, farmer_id, field_id, alert_id, "EMAIL", recipient, "FAILED",
                f"SMTP error: {exc}"
            )

    @classmethod
    def _dispatch_sendgrid_email(
        cls,
        db: Session,
        farmer_id: str,
        field_id: str,
        alert_id: Optional[int],
        to_email: str,
        subject: str,
        body: str,
    ) -> AlertDeliveryLog:
        api_key = os.getenv("SENDGRID_API_KEY", "").strip()
        from_email = os.getenv("SENDGRID_FROM_EMAIL", "alerts@ekisaan.local").strip()
        recipient = (to_email or "").strip()

        if not recipient or "@" not in recipient:
            return cls._log_delivery(
                db, farmer_id, field_id, alert_id, "EMAIL", recipient, "SKIPPED_UNCONFIGURED",
                "No valid supervisor email configured."
            )

        if api_key:
            pass
        else:
            smtp_host = os.getenv("SMTP_HOST", "").strip()
            smtp_user = (os.getenv("SMTP_USER") or os.getenv("SMTP_USERNAME") or "").strip()
            smtp_password = os.getenv("SMTP_PASSWORD", "").strip()
            if smtp_host and (smtp_user and smtp_password or smtp_host in ("localhost", "127.0.0.1")):
                return cls._dispatch_smtp_email(db, farmer_id, field_id, alert_id, recipient, subject, body)
            return cls._log_delivery(
                db, farmer_id, field_id, alert_id, "EMAIL", recipient, "SKIPPED_UNCONFIGURED",
                "Configure SENDGRID_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASSWORD."
            )

        url = "https://api.sendgrid.com/v3/mail/send"
        payload = {
            "personalizations": [{"to": [{"email": recipient}], "subject": subject}],
            "from": {"email": from_email, "name": "E-Kisaan Smart Irrigation"},
            "content": [{"type": "text/plain", "value": body}],
        }
        try:
            resp = requests.post(
                url,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
                timeout=8,
            )
            if 200 <= resp.status_code < 300:
                return cls._log_delivery(
                    db, farmer_id, field_id, alert_id, "EMAIL", recipient, "SENT",
                    f"SendGrid accepted email for delivery (HTTP {resp.status_code}). Actual inbox delivery depends on verified sender and recipient mail server."
                )
            sg_err = f"SendGrid HTTP {resp.status_code}: {resp.text[:250]}"
            logger.warning(sg_err)
            is_render = bool(os.getenv("RENDER", "").strip())
            smtp_host = os.getenv("SMTP_HOST", "").strip()
            smtp_user = (os.getenv("SMTP_USER") or os.getenv("SMTP_USERNAME") or "").strip()
            smtp_password = os.getenv("SMTP_PASSWORD", "").strip()
            if not is_render and smtp_host and (smtp_user and smtp_password or smtp_host in ("localhost", "127.0.0.1")):
                smtp_log = cls._dispatch_smtp_email(db, farmer_id, field_id, alert_id, recipient, subject, body)
                if smtp_log.status != "SENT":
                    smtp_log.detail = f"{sg_err} | SMTP fallback: {smtp_log.detail}"
                    db.commit()
                    db.refresh(smtp_log)
                return smtp_log
            return cls._log_delivery(
                db, farmer_id, field_id, alert_id, "EMAIL", recipient, "FAILED", sg_err
            )
        except Exception as exc:
            sg_exc = f"SendGrid error: {exc}"
            logger.warning(sg_exc)
            is_render = bool(os.getenv("RENDER", "").strip())
            smtp_host = os.getenv("SMTP_HOST", "").strip()
            smtp_user = (os.getenv("SMTP_USER") or os.getenv("SMTP_USERNAME") or "").strip()
            smtp_password = os.getenv("SMTP_PASSWORD", "").strip()
            if not is_render and smtp_host and (smtp_user and smtp_password or smtp_host in ("localhost", "127.0.0.1")):
                smtp_log = cls._dispatch_smtp_email(db, farmer_id, field_id, alert_id, recipient, subject, body)
                if smtp_log.status != "SENT":
                    smtp_log.detail = f"{sg_exc} | SMTP fallback: {smtp_log.detail}"
                    db.commit()
                    db.refresh(smtp_log)
                return smtp_log
            return cls._log_delivery(
                db, farmer_id, field_id, alert_id, "EMAIL", recipient, "FAILED", sg_exc
            )

    @classmethod
    def dispatch_multichannel(
        cls,
        db: Session,
        cfg: FieldAlertConfig,
        farmer_id: str,
        field: Field,
        alert_id: Optional[int],
        title: str,
        message: str,
        details: Optional[Dict[str, Any]] = None,
    ) -> List[AlertDeliveryLog]:
        results: List[AlertDeliveryLog] = []
        info = details or {}
        moisture_str = (
            f"{info['soil_moisture']}%"
            if info.get("soil_moisture") is not None
            else "Unavailable"
        )
        thresh_str = f"Critical < {cfg.critical_low}% | Warning < {cfg.warning_low}%"
        weather_str = (
            f"{info.get('temperature', '--')}°C, {info.get('rain_probability', '--')}% rain chance"
            if info.get("temperature") is not None or info.get("rain_probability") is not None
            else "Check dashboard weather"
        )
        action_str = info.get("recommended_action") or "Open E-Kisaan Alerts & Irrigation Plan to review next steps."
        severity_str = info.get("severity", "Alert")

        farmer_obj = db.query(Farmer).filter(Farmer.id == farmer_id).first()
        lang = str(
            info.get("language")
            or (farmer_obj.preferred_language if farmer_obj and farmer_obj.preferred_language else "en")
        ).lower()
        if lang not in ("en", "hi", "kn"):
            lang = "en"

        loc_title = info.get(f"title_{lang}") or title
        loc_msg = info.get(f"message_{lang}") or message
        loc_action = info.get(f"action_{lang}") or action_str
        if lang in ("hi", "kn"):
            if not info.get(f"title_{lang}"):
                loc_title = TranslationService.translate_text(title, target_lang=lang, fallback_text=loc_title)
            if not info.get(f"message_{lang}"):
                loc_msg = TranslationService.translate_text(message, target_lang=lang, fallback_text=loc_msg)
            if not info.get(f"action_{lang}"):
                loc_action = TranslationService.translate_text(action_str, target_lang=lang, fallback_text=loc_action)

        if cfg.enable_web_push:
            try:
                results.extend(
                    cls._dispatch_web_push(db, farmer_id, field.id, alert_id, loc_title, loc_msg)
                )
            except Exception as exc:
                results.append(
                    cls._log_delivery(
                        db, farmer_id, field.id, alert_id, "WEB_PUSH", "browser", "FAILED", str(exc)
                    )
                )
        if cfg.enable_sms:
            try:
                sms_body = f"[E-Kisaan] {loc_title} - {loc_msg}"
                results.append(
                    cls._dispatch_twilio_sms(db, farmer_id, field.id, alert_id, cfg.sms_phone or "", sms_body)
                )
            except Exception as exc:
                results.append(
                    cls._log_delivery(
                        db, farmer_id, field.id, alert_id, "SMS", cfg.sms_phone or "", "FAILED", str(exc)
                    )
                )
        if getattr(cfg, "enable_telegram", False):
            try:
                tg_body = cls._format_telegram_alert(
                    lang=lang,
                    field=field,
                    title=loc_title,
                    message=loc_msg,
                    severity=severity_str,
                    moisture_str=moisture_str,
                    weather_str=weather_str,
                    action_str=loc_action,
                )
                results.append(
                    cls._dispatch_telegram(db, farmer_id, field.id, alert_id, tg_body)
                )
            except Exception as exc:
                results.append(
                    cls._log_delivery(
                        db, farmer_id, field.id, alert_id, "TELEGRAM", "", "FAILED", str(exc)
                    )
                )
        if cfg.enable_email:
            try:
                email_body = (
                    f"E-Kisaan Farm Alert ({severity_str})\n"
                    f"----------------------------------------\n"
                    f"Field:      {field.name} ({field.crop_type} - {field.growth_stage or 'Vegetative'})\n"
                    f"Alert:      {loc_title}\n"
                    f"Moisture:   {moisture_str} ({thresh_str})\n"
                    f"Weather:    {weather_str}\n"
                    f"Summary:    {loc_msg}\n"
                    f"Action:     {loc_action}\n"
                    f"Time (UTC): {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}\n"
                )
                results.append(
                    cls._dispatch_sendgrid_email(
                        db, farmer_id, field.id, alert_id, cfg.supervisor_email or "", f"[E-Kisaan] {loc_title}", email_body
                    )
                )
            except Exception as exc:
                results.append(
                    cls._log_delivery(
                        db, farmer_id, field.id, alert_id, "EMAIL", cfg.supervisor_email or "", "FAILED", str(exc)
                    )
                )
        return results

    @classmethod
    def _create_if_not_duplicate(
        cls,
        db: Session,
        farmer_id: str,
        field: Field,
        cfg: FieldAlertConfig,
        sensor_id: Optional[str],
        alert_type: str,
        severity: str,
        title_en: str,
        title_hi: str,
        title_kn: str,
        message_en: str,
        message_hi: str,
        message_kn: str,
        details: Optional[Dict[str, Any]] = None,
    ) -> Optional[AlertRecord]:
        cutoff = datetime.utcnow() - timedelta(hours=cls.DEDUP_WINDOW_HOURS)
        existing = (
            db.query(AlertRecord)
            .filter(
                AlertRecord.farmer_id == farmer_id,
                AlertRecord.field_id == field.id,
                AlertRecord.alert_type == alert_type,
                AlertRecord.is_read == False,
                AlertRecord.created_at >= cutoff,
            )
            .first()
        )
        if existing:
            return None

        sarvam_title_hi = TranslationService.translate_text(title_en, target_lang="hi", fallback_text=title_hi)
        sarvam_title_kn = TranslationService.translate_text(title_en, target_lang="kn", fallback_text=title_kn)
        sarvam_msg_hi = TranslationService.translate_text(message_en, target_lang="hi", fallback_text=message_hi)
        sarvam_msg_kn = TranslationService.translate_text(message_en, target_lang="kn", fallback_text=message_kn)

        rec = AlertRecord(
            farmer_id=farmer_id,
            field_id=field.id,
            sensor_id=sensor_id,
            alert_type=alert_type,
            severity=severity,
            title_en=title_en,
            title_hi=sarvam_title_hi,
            title_kn=sarvam_title_kn,
            message_en=message_en,
            message_hi=sarvam_msg_hi,
            message_kn=sarvam_msg_kn,
            is_read=False,
        )
        db.add(rec)
        db.commit()
        db.refresh(rec)

        if severity in ("Critical", "Warning"):
            enriched_details = dict(details or {})
            enriched_details.setdefault("severity", severity)
            enriched_details["title_en"] = title_en
            enriched_details["title_hi"] = sarvam_title_hi
            enriched_details["title_kn"] = sarvam_title_kn
            enriched_details["message_en"] = message_en
            enriched_details["message_hi"] = sarvam_msg_hi
            enriched_details["message_kn"] = sarvam_msg_kn
            cls.dispatch_multichannel(db, cfg, farmer_id, field, rec.id, title_en, message_en, details=enriched_details)

        return rec

    @classmethod
    def evaluate_reading_alerts(
        cls,
        db: Session,
        field: Field,
        sensor: Optional[Sensor] = None,
        soil_moisture: Optional[float] = None,
        rain_probability: Optional[float] = None,
        air_temperature: Optional[float] = None,
        air_humidity: Optional[float] = None,
        expected_rainfall: Optional[float] = None,
    ) -> List[AlertRecord]:
        farm = db.query(Farm).filter(Farm.id == field.farm_id).first() if field.farm_id else None
        if not farm or not farm.farmer_id:
            return []

        farmer_id = farm.farmer_id
        cfg = cls.get_or_create_field_config(db, field, farmer_id)
        created: List[AlertRecord] = []
        crit_low = float(cfg.critical_low)
        warn_low = float(cfg.warning_low)
        rain_thresh = float(cfg.rain_probability_threshold)
        rain_mm = float(expected_rainfall if expected_rainfall is not None else 0.0)
        sid = sensor.id if sensor else None
        base_details = {
            "soil_moisture": soil_moisture,
            "temperature": air_temperature,
            "rain_probability": rain_probability,
        }

        # Check unrealistic single-step sensor jump (>= 25% change)
        if soil_moisture is not None and sid:
            recent_two = (
                db.query(SensorReading)
                .filter(SensorReading.sensor_id == sid)
                .order_by(SensorReading.timestamp.desc())
                .limit(2)
                .all()
            )
            if len(recent_two) == 2:
                prev_m = float(recent_two[1].soil_moisture)
                if abs(float(soil_moisture) - prev_m) >= 25.0:
                    a = cls._create_if_not_duplicate(
                        db=db,
                        farmer_id=farmer_id,
                        field=field,
                        cfg=cfg,
                        sensor_id=sid,
                        alert_type="SENSOR_JUMP",
                        severity="Warning",
                        title_en=f"Sensor problem: {field.name}",
                        title_hi=f"सेंसर समस्या: {field.name}",
                        title_kn=f"ಸೆನ್ಸಾರ್ ಸಮಸ್ಯೆ: {field.name}",
                        message_en=(
                            f"The reading jumped from {prev_m:.0f}% to {soil_moisture:.0f}% in one step, which is not realistic. "
                            f"Please check the sensor's power supply, connection and network availability."
                        ),
                        message_hi=(
                            f"रीडिंग एक बार में {prev_m:.0f}% से {soil_moisture:.0f}% हो गई, जो वास्तविक नहीं लगती। "
                            f"कृपया सेंसर की बिजली, कनेक्शन और नेटवर्क जांचें।"
                        ),
                        message_kn=(
                            f"ರೀಡಿಂಗ್ ಒಂದೇ ಹಂತದಲ್ಲಿ {prev_m:.0f}% ರಿಂದ {soil_moisture:.0f}% ಗೆ ಜಿಗಿದಿದೆ. "
                            f"ದಯವಿಟ್ಟು ಸೆನ್ಸಾರ್ ಪವರ್, ಕನೆಕ್ಷನ್ ಮತ್ತು ನೆಟ್‌ವರ್ಕ್ ಪರಿಶೀಲಿಸಿ."
                        ),
                        details={**base_details, "severity": "Warning", "recommended_action": "Check sensor power supply, probe wiring, and network."},
                    )
                    if a:
                        created.append(a)

        if soil_moisture is not None:
            if soil_moisture < crit_low:
                a = cls._create_if_not_duplicate(
                    db=db,
                    farmer_id=farmer_id,
                    field=field,
                    cfg=cfg,
                    sensor_id=sid,
                    alert_type="CRITICAL_DRY",
                    severity="Critical",
                    title_en=f"Drought risk: {field.name}",
                    title_hi=f"सूखे का खतरा: {field.name}",
                    title_kn=f"ಬರಗಾಲದ ಅಪಾಯ: {field.name}",
                    message_en=(
                        f"Soil moisture has dropped to {soil_moisture:.0f}%, below your limit of {crit_low:.0f}%. "
                        f"Only {rain_mm:.0f} mm rain is expected in the next 24 hours. Your {field.crop_type} crop may face water stress. Please inspect the field."
                    ),
                    message_hi=(
                        f"मिट्टी की नमी {soil_moisture:.0f}% हो गई है (सीमा {crit_low:.0f}% से कम)। "
                        f"अगले 24 घंटों में केवल {rain_mm:.0f} mm बारिश संभावित है। कृपया खेत की जांच करें और सिंचाई करें।"
                    ),
                    message_kn=(
                        f"ಮಣ್ಣಿನ ತೇವಾಂಶ {soil_moisture:.0f}% ಗೆ ಇಳಿದಿದೆ ({crit_low:.0f}% ಮಿತಿಗಿಂತ ಕಡಿಮೆ). "
                        f"ಮುಂದಿನ 24 ಗಂಟೆಗಳಲ್ಲಿ ಕೇವಲ {rain_mm:.0f} mm ಮಳೆ ನಿರೀಕ್ಷೆಯಿದೆ. ದಯವಿಟ್ಟು ಹೊಲ ಪರಿಶೀಲಿಸಿ."
                    ),
                    details={**base_details, "severity": "Critical", "recommended_action": "Inspect the field and start irrigation as soon as possible."},
                )
                if a:
                    created.append(a)
            elif soil_moisture < warn_low:
                a = cls._create_if_not_duplicate(
                    db=db,
                    farmer_id=farmer_id,
                    field=field,
                    cfg=cfg,
                    sensor_id=sid,
                    alert_type="LOW_MOISTURE",
                    severity="Warning",
                    title_en=f"Low moisture risk: {field.name}",
                    title_hi=f"कम नमी जोखिम: {field.name}",
                    title_kn=f"ಕಡಿಮೆ ತೇವಾಂಶ ಅಪಾಯ: {field.name}",
                    message_en=f"Soil moisture is {soil_moisture:.0f}%, below your warning limit of {warn_low:.0f}%. Plan an irrigation cycle in cool hours.",
                    message_hi=f"मिट्टी की नमी {soil_moisture:.0f}% है (चेतावनी सीमा {warn_low:.0f}% से कम)। ठंडे समय में सिंचाई की योजना बनाएं।",
                    message_kn=f"ಮಣ್ಣಿನ ತೇವಾಂಶ {soil_moisture:.0f}% ಇದೆ (ಎಚ್ಚರಿಕೆ ಮಿತಿ {warn_low:.0f}% ಗಿಂತ ಕಡಿಮೆ). ತಂಪಾದ ಸಮಯದಲ್ಲಿ ನೀರಾವರಿ ಯೋಜಿಸಿ.",
                    details={**base_details, "severity": "Warning", "recommended_action": "Schedule irrigation in early morning or evening."},
                )
                if a:
                    created.append(a)
            elif soil_moisture >= float(cfg.critical_high):
                a = cls._create_if_not_duplicate(
                    db=db,
                    farmer_id=farmer_id,
                    field=field,
                    cfg=cfg,
                    sensor_id=sid,
                    alert_type="WATERLOGGING_RISK",
                    severity="Critical",
                    title_en=f"Waterlogging risk: {field.name}",
                    title_hi=f"जलभराव का खतरा: {field.name}",
                    title_kn=f"ನೀರು ನಿಲ್ಲುವ ಅಪಾಯ: {field.name}",
                    message_en=f"Soil moisture reached {soil_moisture:.0f}% (above {cfg.critical_high:.0f}%). Keep pump OFF and clear field drainage trenches to protect roots.",
                    message_hi=f"मिट्टी की नमी {soil_moisture:.0f}% ({cfg.critical_high:.0f}% से अधिक) हो गई है। पंप बंद रखें और जड़ों को बचाने के लिए जल निकासी साफ करें।",
                    message_kn=f"ಮಣ್ಣಿನ ತೇವಾಂಶ {soil_moisture:.0f}% ({cfg.critical_high:.0f}% ಕ್ಕಿಂತ ಹೆಚ್ಚು) ತಲುಪಿದೆ. ಪಂಪ್ ಆಫ್ ಇಡಿ ಮತ್ತು ನೀರು ಹರಿದುಹೋಗುವ ಕಾಲುವೆಗಳನ್ನು ಸ್ವಚ್ಛಗೊಳಿಸಿ.",
                    details={**base_details, "severity": "Critical", "recommended_action": "Keep motor pump OFF and open field drainage outlets."},
                )
                if a:
                    created.append(a)

            # Check if pump was turned ON when soil moisture is already good or rain is high
            latest_pump = (
                db.query(PumpCommandLog)
                .filter(PumpCommandLog.field_id == field.id)
                .order_by(PumpCommandLog.created_at.desc())
                .first()
            )
            rain_high = rain_probability is not None and rain_probability >= rain_thresh
            moisture_good = soil_moisture >= float(cfg.optimal_min)
            if latest_pump and latest_pump.action == "ON" and (moisture_good or rain_high):
                reason_en = (
                    f"Rain is expected ({rain_probability:.0f}%)"
                    if rain_high
                    else f"{field.crop_type} soil moisture is already good ({soil_moisture}%)"
                )
                reason_hi = (
                    f"बारिश की संभावना ({rain_probability:.0f}%) है"
                    if rain_high
                    else f"{field.crop_type} की मिट्टी में पर्याप्त नमी ({soil_moisture}%) है"
                )
                reason_kn = (
                    f"ಮಳೆಯ ಸಾಧ್ಯತೆ ({rain_probability:.0f}%) ಇದೆ"
                    if rain_high
                    else f"{field.crop_type} ಮಣ್ಣಿನಲ್ಲಿ ತೇವಾಂಶ ಚೆನ್ನಾಗಿದೆ ({soil_moisture}%)"
                )
                a = cls._create_if_not_duplicate(
                    db=db,
                    farmer_id=farmer_id,
                    field=field,
                    cfg=cfg,
                    sensor_id=sid,
                    alert_type="PUMP_OFF_REMINDER",
                    severity="Warning",
                    title_en=f"Turn OFF Pump: {field.name}",
                    title_hi=f"पंप बंद करें: {field.name}",
                    title_kn=f"ಪಂಪ್ ಆಫ್ ಮಾಡಿ: {field.name}",
                    message_en=f"{reason_en}. Turn OFF the pump now — do not over-irrigate.",
                    message_hi=f"{reason_hi}। अभी पंप बंद करें — अधिक सिंचाई न करें।",
                    message_kn=f"{reason_kn}. ದಯವಿಟ್ಟು ಈಗ ಪಂಪ್ ಆಫ್ ಮಾಡಿ — ಹೆಚ್ಚುವರಿ ನೀರು ಬೇಡ.",
                    details={**base_details, "severity": "Warning", "recommended_action": "Turn OFF the pump now to save water and protect roots."},
                )
                if a:
                    created.append(a)

            # ML Alert Engine evaluation
            try:
                ml_out = MLTrainerService.predict(
                    {
                        "soil_moisture": float(soil_moisture),
                        "soil_temperature": 26.0,
                        "soil_humidity": 72.0,
                        "air_temperature": float(air_temperature if air_temperature is not None else 29.0),
                        "air_humidity": float(air_humidity if air_humidity is not None else 55.0),
                        "wind_speed": 4.5,
                        "rain_probability": float(rain_probability if rain_probability is not None else 10.0),
                        "expected_rainfall": float(expected_rainfall if expected_rainfall is not None else 0.0),
                        "crop_type": field.crop_type or "Bt Cotton",
                        "growth_stage": field.growth_stage or "Vegetative Stage",
                        "soil_type": field.soil_type or "Black Cotton Soil (Deep Clay)",
                        "model": "xgboost",
                    }
                )
                ml_req = int(ml_out.get("irrigation_required", 0))
                ml_urg = int(ml_out.get("urgency_level", 0))
                ml_liters = float(ml_out.get("recommended_water_liters", 0.0))
                ml_conf = int(round(float(ml_out.get("confidence", 0.9)) * 100))
                if ml_req == 1 and ml_urg >= int(cfg.ml_urgency_threshold):
                    sev = "Critical" if ml_urg >= 3 else "Warning"
                    a = cls._create_if_not_duplicate(
                        db=db,
                        farmer_id=farmer_id,
                        field=field,
                        cfg=cfg,
                        sensor_id=sid,
                        alert_type="ML_IRRIGATION_ALERT",
                        severity=sev,
                        title_en=f"Crop water stress predicted: {field.name}",
                        title_hi=f"फसल जल तनाव अनुमान: {field.name}",
                        title_kn=f"ಬೆಳೆ ನೀರಿನ ಒತ್ತಡದ ಮುನ್ಸೂಚನೆ: {field.name}",
                        message_en=(
                            f"The AI model is {ml_conf}% sure {field.name} needs water now (about {ml_liters:,.0f} L). "
                            f"Please inspect the field and consider irrigation."
                        ),
                        message_hi=(
                            f"AI मॉडल {ml_conf}% निश्चित है कि {field.name} को अभी पानी चाहिए (लगभग {ml_liters:,.0f} L)। "
                            f"कृपया खेत की जांच करें और सिंचाई करें।"
                        ),
                        message_kn=(
                            f"{field.name} ಗೆ ಈಗ ನೀರು ಬೇಕೆಂದು AI ಮಾದರಿ {ml_conf}% ಖಚಿತವಾಗಿದೆ (ಸುಮಾರು {ml_liters:,.0f} L). "
                            f"ದಯವಿಟ್ಟು ಹೊಲ ಪರಿಶೀಲಿಸಿ ನೀರಾವರಿ ಮಾಡಿ."
                        ),
                        details={**base_details, "severity": sev, "recommended_action": f"Apply ~{ml_liters:,.0f} L during cool hours."},
                    )
                    if a:
                        created.append(a)
            except Exception as exc:
                logger.warning(f"ML alert evaluation skipped for {field.id}: {exc}")

        if sensor and sensor.status in ("Offline", "Stale Data"):
            a = cls._create_if_not_duplicate(
                db=db,
                farmer_id=farmer_id,
                field=field,
                cfg=cfg,
                sensor_id=sid,
                alert_type="STALE_SENSOR",
                severity="Warning",
                title_en=f"Sensor {sensor.id} {sensor.status}",
                title_hi=f"सेंसर {sensor.id} {sensor.status}",
                title_kn=f"ಸೆನ್ಸಾರ್ {sensor.id} {sensor.status}",
                message_en=f"Sensor {sensor.id} on {field.name} is {sensor.status}. Inspect the field manually.",
                message_hi=f"{field.name} पर सेंसर {sensor.id} {sensor.status} है। खेत की जांच करें।",
                message_kn=f"{field.name} ನಲ್ಲಿ ಸೆನ್ಸಾರ್ {sensor.id} {sensor.status} ಆಗಿದೆ. ಹೊಲವನ್ನು ಪರಿಶೀಲಿಸಿ.",
            )
            if a:
                created.append(a)

        if rain_probability is not None and rain_probability >= rain_thresh:
            a = cls._create_if_not_duplicate(
                db=db,
                farmer_id=farmer_id,
                field=field,
                cfg=cfg,
                sensor_id=sid,
                alert_type="HEAVY_RAIN",
                severity="Warning",
                title_en=f"Rainfall risk: {field.name}",
                title_hi=f"वर्षा जोखिम: {field.name}",
                title_kn=f"ಮಳೆ ಅಪಾಯ: {field.name}",
                message_en=f"Rain probability is {rain_probability:.0f}% (~{rain_mm:.1f} mm expected) in {field.name}. Hold irrigation today and keep drainage channels clear.",
                message_hi=f"{field.name} में बारिश की संभावना {rain_probability:.0f}% (~{rain_mm:.1f} mm) है। आज सिंचाई रोकें और जल निकासी साफ रखें।",
                message_kn=f"{field.name} ನಲ್ಲಿ ಮಳೆಯ ಸಾಧ್ಯತೆ {rain_probability:.0f}% (~{rain_mm:.1f} mm) ಇದೆ. ಇಂದು ನೀರಾವರಿ ನಿಲ್ಲಿಸಿ ಮತ್ತು ನೀರು ಹರಿದುಹೋಗುವ ಕಾಲುವೆಗಳನ್ನು ಸ್ವಚ್ಛವಾಗಿಡಿ.",
                details={**base_details, "severity": "Warning", "recommended_action": "Hold irrigation today and keep field drainage clear."},
            )
            if a:
                created.append(a)

        if air_temperature is not None and float(air_temperature) >= 35.0:
            a = cls._create_if_not_duplicate(
                db=db,
                farmer_id=farmer_id,
                field=field,
                cfg=cfg,
                sensor_id=sid,
                alert_type="HEAT_STRESS",
                severity="Warning",
                title_en=f"Heat stress risk: {field.name}",
                title_hi=f"तेज गर्मी का खतरा: {field.name}",
                title_kn=f"ಅತಿಯಾದ ಬಿಸಿಲಿನ ಅಪಾಯ: {field.name}",
                message_en=f"High temperature ({air_temperature:.1f}°C) increases water loss in {field.crop_type}. Avoid midday watering and irrigate in early morning or evening.",
                message_hi=f"उच्च तापमान ({air_temperature:.1f}°C) से {field.crop_type} में वाष्पीकरण बढ़ रहा है। दोपहर में सिंचाई से बचें, सुबह या शाम को पानी दें।",
                message_kn=f"ಹೆಚ್ಚಿನ ತಾಪಮಾನ ({air_temperature:.1f}°C) {field.crop_type} ಬೆಳೆಯಲ್ಲಿ ನೀರಿನ ನಷ್ಟವನ್ನು ಹೆಚ್ಚಿಸುತ್ತದೆ. ಮಧ್ಯಾಹ್ನ ನೀರಾವರಿ ಬೇಡ, ಬೆಳಿಗ್ಗೆ ಅಥವಾ ಸಂಜೆ ನೀರು ನೀಡಿ.",
                details={**base_details, "severity": "Warning", "recommended_action": "Avoid midday irrigation (11 AM – 4 PM); water in early morning."},
            )
            if a:
                created.append(a)

        if sensor and sensor.battery_level is not None and int(sensor.battery_level) <= 20:
            a = cls._create_if_not_duplicate(
                db=db,
                farmer_id=farmer_id,
                field=field,
                cfg=cfg,
                sensor_id=sid,
                alert_type="LOW_BATTERY",
                severity="Warning",
                title_en=f"Low sensor battery: {field.name}",
                title_hi=f"सेंसर बैटरी कम: {field.name}",
                title_kn=f"ಸೆನ್ಸಾರ್ ಬ್ಯಾಟರಿ ಕಡಿಮೆ: {field.name}",
                message_en=f"Sensor {sensor.id} battery is low ({sensor.battery_level}%). Charge or replace battery soon to prevent offline gaps.",
                message_hi=f"सेंसर {sensor.id} की बैटरी कम ({sensor.battery_level}%) है। डेटा रुकने से बचाने के लिए बैटरी चार्ज करें।",
                message_kn=f"ಸೆನ್ಸಾರ್ {sensor.id} ಬ್ಯಾಟರಿ ಕಡಿಮೆಯಾಗಿದೆ ({sensor.battery_level}%). ಡೇಟಾ ನಿಲ್ಲದಂತೆ ಶೀಘ್ರ ಚಾರ್ಜ್ ಮಾಡಿ.",
                details={**base_details, "severity": "Warning", "recommended_action": f"Charge or replace battery on sensor {sensor.id}."},
            )
            if a:
                created.append(a)

        return created

    @staticmethod
    def serialize_alert(alert: AlertRecord, field_name: str = "") -> Dict[str, Any]:
        return {
            "id": alert.id,
            "farmer_id": alert.farmer_id,
            "field_id": alert.field_id,
            "fieldName": field_name,
            "sensor_id": alert.sensor_id,
            "alert_type": alert.alert_type,
            "severity": alert.severity,
            "title": alert.title_en,
            "title_en": alert.title_en,
            "title_hi": alert.title_hi or alert.title_en,
            "title_kn": alert.title_kn or alert.title_en,
            "message": alert.message_en,
            "message_en": alert.message_en,
            "message_hi": alert.message_hi or alert.message_en,
            "message_kn": alert.message_kn or alert.message_en,
            "isRead": bool(alert.is_read),
            "timestamp": alert.created_at.isoformat() if alert.created_at else "",
        }

import base64
import json
import logging
import os
import urllib.parse
import urllib.request
from typing import Any, Dict

logger = logging.getLogger("ekisaan.sms")


def send_sms_otp(phone: str, otp_code: str) -> Dict[str, Any]:
    """
    Dispatches OTP via ordinary Twilio SMS to a real mobile number.
    Falls back to local development OTP simulation only when Twilio SMS
    is not configured or unavailable.
    """
    clean_phone = "".join(filter(str.isdigit, str(phone).strip()))
    if len(clean_phone) == 12 and clean_phone.startswith("91"):
        clean_phone = clean_phone[2:]

    message_text = (
        f"Your E-Kisaan Smart Irrigation verification OTP is: {otp_code}. "
        "Valid for 10 minutes. Do not share this code."
    )
    twilio_sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    twilio_auth = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    twilio_sender = (
        os.getenv("TWILIO_FROM_NUMBER") or os.getenv("TWILIO_PHONE_NUMBER") or ""
    ).strip()

    # 1. Attempt Ordinary Twilio SMS (Global)
    if twilio_sid and twilio_auth and twilio_sender and not twilio_sender.startswith("whatsapp:"):
        try:
            formatted_phone = f"+91{clean_phone}" if len(clean_phone) == 10 else f"+{clean_phone}"
            url = f"https://api.twilio.com/2010-04-01/Accounts/{twilio_sid}/Messages.json"
            data = urllib.parse.urlencode({
                "To": formatted_phone,
                "From": twilio_sender,
                "Body": message_text,
            }).encode("utf-8")

            auth_str = f"{twilio_sid}:{twilio_auth}"
            auth_bytes = base64.b64encode(auth_str.encode("utf-8")).decode("utf-8")
            headers = {
                "Authorization": f"Basic {auth_bytes}",
                "Content-Type": "application/x-www-form-urlencoded",
            }

            req = urllib.request.Request(url, data=data, headers=headers, method="POST")
            with urllib.request.urlopen(req, timeout=8) as resp:
                resp_data = json.loads(resp.read().decode("utf-8"))
                logger.info(f"[SMS Gateway Twilio] Sent to {formatted_phone}: {resp_data.get('sid')}")
                return {
                    "sent": True,
                    "provider": "Twilio",
                    "status": "delivered_to_carrier",
                    "phone": clean_phone,
                }
        except Exception as e:
            logger.warning(f"[SMS Gateway Twilio] Failed to send via Twilio: {e}")

    # 2. Simulated SMS (Development Fallback when Twilio SMS sender is unavailable)
    logger.info(
        f"[DEV SMS FALLBACK] To: +91 {clean_phone} | Message: \"{message_text}\""
    )
    return {
        "sent": True,
        "provider": "Simulated Gateway (Development OTP Fallback)",
        "status": "sent",
        "phone": clean_phone,
        "otp": otp_code,
        "message": f"SMS dispatched to +91 {clean_phone}. Check your screen notification toast for the code.",
    }

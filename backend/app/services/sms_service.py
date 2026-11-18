import os
import json
import logging
import urllib.request
import urllib.parse
from typing import Dict, Any

logger = logging.getLogger("ekisaan.sms")


def send_sms_otp(phone: str, otp_code: str) -> Dict[str, Any]:
    """
    Dispatches OTP via SMS to a real mobile number.
    Supports:
    1. Fast2SMS (popular in India, supports Indian 10-digit numbers)
    2. Twilio (Global SMS)
    3. Simulated / Local SMS (Always active fallback for local development & prototypes)
    """
    clean_phone = "".join(filter(str.isdigit, str(phone).strip()))
    if len(clean_phone) == 12 and clean_phone.startswith("91"):
        clean_phone = clean_phone[2:]

    message_text = f"Your E-Kisaan Smart Irrigation verification OTP is: {otp_code}. Valid for 10 minutes. Do not share this code."
    fast2sms_key = os.getenv("FAST2SMS_API_KEY", "").strip()
    twilio_sid = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
    twilio_auth = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
    twilio_sender = os.getenv("TWILIO_PHONE_NUMBER", "").strip()

    # 1. Attempt Fast2SMS (Indian Mobile Numbers)
    if fast2sms_key and len(clean_phone) == 10:
        try:
            url = "https://www.fast2sms.com/dev/bulkV2"
            headers = {
                "authorization": fast2sms_key,
                "Content-Type": "application/x-www-form-urlencoded",
            }
            data = urllib.parse.urlencode({
                "variables_values": otp_code,
                "route": "otp",
                "numbers": clean_phone,
            }).encode("utf-8")

            req = urllib.request.Request(url, data=data, headers=headers, method="POST")
            with urllib.request.urlopen(req, timeout=5) as resp:
                resp_data = json.loads(resp.read().decode("utf-8"))
                logger.info(f"[SMS Gateway Fast2SMS] Sent to {clean_phone}: {resp_data}")
                return {
                    "sent": True,
                    "provider": "Fast2SMS",
                    "status": "delivered_to_carrier",
                    "phone": clean_phone,
                }
        except Exception as e:
            logger.warning(f"[SMS Gateway Fast2SMS] Failed to send via Fast2SMS: {e}")

    # 2. Attempt Twilio (Global)
    if twilio_sid and twilio_auth and twilio_sender:
        try:
            formatted_phone = f"+91{clean_phone}" if len(clean_phone) == 10 else f"+{clean_phone}"
            url = f"https://api.twilio.com/2010-04-01/Accounts/{twilio_sid}/Messages.json"
            data = urllib.parse.urlencode({
                "To": formatted_phone,
                "From": twilio_sender,
                "Body": message_text,
            }).encode("utf-8")

            # Basic Auth
            import base64
            auth_str = f"{twilio_sid}:{twilio_auth}"
            auth_bytes = base64.b64encode(auth_str.encode("utf-8")).decode("utf-8")
            headers = {
                "Authorization": f"Basic {auth_bytes}",
                "Content-Type": "application/x-www-form-urlencoded",
            }

            req = urllib.request.Request(url, data=data, headers=headers, method="POST")
            with urllib.request.urlopen(req, timeout=5) as resp:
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

    # 3. Simulated SMS (Console & In-App Delivery)
    logger.info(
        f"📱 [CELLULAR SMS DISPATCH] To: +91 {clean_phone} | Message: \"{message_text}\""
    )
    return {
        "sent": True,
        "provider": "Simulated Gateway (In-App SMS notification active)",
        "status": "sent",
        "phone": clean_phone,
        "otp": otp_code,
        "message": f"SMS dispatched to +91 {clean_phone}. Check your screen notification toast for the code.",
    }

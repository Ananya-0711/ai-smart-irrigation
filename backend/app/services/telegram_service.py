import logging
import os
import secrets
import threading
from datetime import datetime, timedelta
from typing import Any, Dict, Optional

import requests
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.models import TelegramConnection, TelegramLinkToken

logger = logging.getLogger("ekisaan.telegram")


def _sanitize_error(detail: str, token: str = "") -> str:
    text = str(detail or "Unknown Telegram error")
    if token:
        text = text.replace(token, "[REDACTED_TOKEN]")
    return text[:450]


class TelegramService:
    """
    Handles Telegram Bot API messaging, bot verification (getMe),
    single-use deep-link account verification, and single-worker long polling
    for local development without a public HTTPS webhook.
    """

    BASE_API = "https://api.telegram.org"
    _poll_lock = threading.Lock()
    _sync_lock = threading.Lock()
    _stop_event = threading.Event()
    _poll_thread: Optional[threading.Thread] = None
    _last_update_id: int = 0
    _cached_bot_username: str = ""

    @classmethod
    def _get_token(cls) -> str:
        return os.getenv("TELEGRAM_BOT_TOKEN", "").strip()

    @classmethod
    def _get_configured_username(cls) -> str:
        env_user = os.getenv("TELEGRAM_BOT_USERNAME", "").strip().lstrip("@")
        return env_user or cls._cached_bot_username

    @classmethod
    def is_configured(cls) -> bool:
        return bool(cls._get_token())

    @classmethod
    def get_bot_info(cls) -> Dict[str, Any]:
        token = cls._get_token()
        if not token:
            return {"configured": False, "ok": False, "username": None, "error": "TELEGRAM_BOT_TOKEN not configured."}

        url = f"{cls.BASE_API}/bot{token}/getMe"
        try:
            resp = requests.get(url, timeout=6)
            data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
            if resp.status_code == 200 and data.get("ok"):
                result = data.get("result") or {}
                username = str(result.get("username") or "").strip()
                if username:
                    cls._cached_bot_username = username
                return {
                    "configured": True,
                    "ok": True,
                    "username": username or cls._get_configured_username() or None,
                    "first_name": result.get("first_name", ""),
                }
            if resp.status_code == 429:
                retry_after = (data.get("parameters") or {}).get("retry_after", 30)
                return {
                    "configured": True,
                    "ok": False,
                    "username": cls._get_configured_username() or None,
                    "error": f"Telegram rate limit reached. Retry after {retry_after}s.",
                }
            desc = data.get("description") or f"HTTP {resp.status_code}"
            return {
                "configured": True,
                "ok": False,
                "username": cls._get_configured_username() or None,
                "error": _sanitize_error(desc, token),
            }
        except Exception as exc:
            return {
                "configured": True,
                "ok": False,
                "username": cls._get_configured_username() or None,
                "error": _sanitize_error(str(exc), token),
            }

    @classmethod
    def send_message(cls, chat_id: str, text: str) -> Dict[str, Any]:
        token = cls._get_token()
        clean_chat_id = str(chat_id or "").strip()
        if not token:
            return {
                "ok": False,
                "status": "SKIPPED_UNCONFIGURED",
                "message_id": None,
                "detail": "TELEGRAM_BOT_TOKEN is not configured on the server.",
            }
        if not clean_chat_id:
            return {
                "ok": False,
                "status": "SKIPPED_UNCONFIGURED",
                "message_id": None,
                "detail": "No verified Telegram Chat ID linked for this farmer.",
            }

        url = f"{cls.BASE_API}/bot{token}/sendMessage"
        try:
            resp = requests.post(
                url,
                json={"chat_id": clean_chat_id, "text": (text or "")[:4096]},
                timeout=8,
            )
            data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
            if resp.status_code == 200 and data.get("ok"):
                msg_id = (data.get("result") or {}).get("message_id")
                return {
                    "ok": True,
                    "status": "SENT",
                    "message_id": msg_id,
                    "detail": (
                        f"Telegram API accepted message (message_id: {msg_id}). "
                        "Device receipt is handled by Telegram."
                    ),
                }
            if resp.status_code == 429:
                retry_after = (data.get("parameters") or {}).get("retry_after", 30)
                return {
                    "ok": False,
                    "status": "FAILED",
                    "message_id": None,
                    "detail": f"Telegram rate limit (429). Retry after {retry_after}s.",
                }
            desc = data.get("description") or resp.text[:250] or f"HTTP {resp.status_code}"
            return {
                "ok": False,
                "status": "FAILED",
                "message_id": None,
                "detail": _sanitize_error(f"Telegram HTTP {resp.status_code}: {desc}", token),
            }
        except requests.Timeout:
            return {
                "ok": False,
                "status": "FAILED",
                "message_id": None,
                "detail": "Telegram API request timed out.",
            }
        except Exception as exc:
            return {
                "ok": False,
                "status": "FAILED",
                "message_id": None,
                "detail": _sanitize_error(str(exc), token),
            }

    @classmethod
    def create_link_token(cls, db: Session, farmer_id: str, ttl_minutes: int = 10) -> Dict[str, Any]:
        token = secrets.token_urlsafe(18)
        now = datetime.utcnow()
        expires_at = now + timedelta(minutes=ttl_minutes)
        rec = TelegramLinkToken(
            farmer_id=farmer_id,
            token=token,
            expires_at=expires_at,
            used_at=None,
            created_at=now,
        )
        db.add(rec)
        db.commit()
        db.refresh(rec)

        bot_username = cls._get_configured_username()
        if not bot_username and cls.is_configured():
            info = cls.get_bot_info()
            bot_username = info.get("username") or ""

        deep_link = (
            f"https://t.me/{bot_username}?start={token}"
            if bot_username
            else None
        )
        return {
            "token": token,
            "bot_username": bot_username or None,
            "deep_link": deep_link,
            "expires_at": expires_at.isoformat(),
        }

    @classmethod
    def process_start_command(
        cls,
        db: Session,
        token_value: str,
        chat_id: str,
        telegram_username: str = "",
        first_name: str = "",
    ) -> Dict[str, Any]:
        clean_token = str(token_value or "").strip()
        clean_chat_id = str(chat_id or "").strip()
        if not clean_token or not clean_chat_id:
            return {"linked": False, "reason": "Missing token or chat_id."}

        rec = (
            db.query(TelegramLinkToken)
            .filter(TelegramLinkToken.token == clean_token)
            .first()
        )
        now = datetime.utcnow()
        if not rec:
            return {"linked": False, "reason": "Invalid linking token."}
        if rec.used_at is not None:
            return {"linked": False, "reason": "Linking token has already been used."}
        if rec.expires_at < now:
            return {"linked": False, "reason": "Linking token has expired."}

        rec.used_at = now

        existing = (
            db.query(TelegramConnection)
            .filter(TelegramConnection.farmer_id == rec.farmer_id)
            .first()
        )
        if existing:
            existing.chat_id = clean_chat_id
            existing.telegram_username = (telegram_username or "")[:128]
            existing.first_name = (first_name or "")[:128]
            existing.is_active = True
            existing.updated_at = now
        else:
            existing = TelegramConnection(
                farmer_id=rec.farmer_id,
                chat_id=clean_chat_id,
                telegram_username=(telegram_username or "")[:128],
                first_name=(first_name or "")[:128],
                is_active=True,
                connected_at=now,
                updated_at=now,
            )
            db.add(existing)

        db.commit()
        cls.send_message(
            clean_chat_id,
            "E-Kisaan Telegram alerts connected! You will now receive field moisture, weather, and irrigation notifications here.",
        )
        return {"linked": True, "farmer_id": rec.farmer_id, "chat_id": clean_chat_id}

    @classmethod
    def get_connection(cls, db: Session, farmer_id: str) -> Optional[TelegramConnection]:
        return (
            db.query(TelegramConnection)
            .filter(
                TelegramConnection.farmer_id == farmer_id,
                TelegramConnection.is_active == True,
            )
            .first()
        )

    @classmethod
    def disconnect(cls, db: Session, farmer_id: str) -> bool:
        conn = (
            db.query(TelegramConnection)
            .filter(TelegramConnection.farmer_id == farmer_id)
            .first()
        )
        if not conn:
            return False
        db.delete(conn)
        db.commit()
        return True

    @classmethod
    def sync_updates(cls, db: Session, long_poll_seconds: int = 0) -> int:
        token = cls._get_token()
        if not token:
            return 0
        if not cls._sync_lock.acquire(blocking=False):
            return 0
        linked_count = 0
        try:
            params: Dict[str, Any] = {
                "timeout": max(0, int(long_poll_seconds)),
                "allowed_updates": ["message"],
            }
            if cls._last_update_id > 0:
                params["offset"] = cls._last_update_id + 1

            url = f"{cls.BASE_API}/bot{token}/getUpdates"
            resp = requests.get(url, params=params, timeout=max(8, long_poll_seconds + 5))
            data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
            if resp.status_code == 409:
                logger.warning("Telegram getUpdates conflict (409): another instance is polling this bot token.")
                return 0
            if resp.status_code != 200 or not data.get("ok"):
                return 0

            for update in data.get("result") or []:
                uid = int(update.get("update_id") or 0)
                if uid > cls._last_update_id:
                    cls._last_update_id = uid
                msg = update.get("message") or {}
                text = str(msg.get("text") or "").strip()
                if not text.startswith("/start"):
                    continue
                parts = text.split(maxsplit=1)
                if len(parts) < 2:
                    continue
                start_token = parts[1].strip()
                chat = msg.get("chat") or {}
                chat_id = str(chat.get("id") or "").strip()
                if not chat_id:
                    continue
                result = cls.process_start_command(
                    db=db,
                    token_value=start_token,
                    chat_id=chat_id,
                    telegram_username=str(chat.get("username") or ""),
                    first_name=str(chat.get("first_name") or ""),
                )
                if result.get("linked"):
                    linked_count += 1
            return linked_count
        except Exception as exc:
            logger.debug(f"Telegram getUpdates notice: {_sanitize_error(str(exc), token)}")
            return 0
        finally:
            cls._sync_lock.release()

    @classmethod
    def _poll_loop(cls) -> None:
        logger.info("Telegram single-worker long polling started.")
        while not cls._stop_event.is_set():
            if not cls.is_configured():
                cls._stop_event.wait(10)
                continue
            db = SessionLocal()
            try:
                cls.sync_updates(db, long_poll_seconds=15)
            except Exception as exc:
                logger.debug(f"Telegram poll loop notice: {_sanitize_error(str(exc), cls._get_token())}")
            finally:
                db.close()
            cls._stop_event.wait(1)
        logger.info("Telegram single-worker long polling stopped.")

    @classmethod
    def start_polling(cls) -> None:
        if os.getenv("DISABLE_TELEGRAM_POLLING", "0").strip().lower() in ("1", "true", "yes"):
            logger.info("Telegram polling disabled via DISABLE_TELEGRAM_POLLING.")
            return
        with cls._poll_lock:
            if cls._poll_thread and cls._poll_thread.is_alive():
                return
            cls._stop_event.clear()
            cls._poll_thread = threading.Thread(
                target=cls._poll_loop,
                name="telegram-long-poll",
                daemon=True,
            )
            cls._poll_thread.start()

    @classmethod
    def stop_polling(cls) -> None:
        with cls._poll_lock:
            cls._stop_event.set()
            if cls._poll_thread and cls._poll_thread.is_alive():
                cls._poll_thread.join(timeout=3)
            cls._poll_thread = None

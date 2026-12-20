import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

_ph = PasswordHasher()

MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128

_PROCESS_FALLBACK_JWT_SECRET = secrets.token_urlsafe(48)


def _get_jwt_secret() -> str:
    env_secret = os.getenv("JWT_SECRET_KEY", "").strip()
    return env_secret or _PROCESS_FALLBACK_JWT_SECRET


def validate_password(password: str) -> Optional[str]:
    """
    Validates password policy. Returns None if valid, or a user-facing error message.
    Allows strong passphrases while enforcing a minimum length of 8 characters.
    """
    if not isinstance(password, str) or not password or password.isspace():
        return "Password is required."
    if len(password) < MIN_PASSWORD_LENGTH:
        return f"Password must be at least {MIN_PASSWORD_LENGTH} characters long."
    if len(password) > MAX_PASSWORD_LENGTH:
        return f"Password must be at most {MAX_PASSWORD_LENGTH} characters long."
    return None


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(plain_password: str, password_hash: Optional[str]) -> bool:
    if not plain_password or not password_hash:
        return False
    try:
        return _ph.verify(password_hash, plain_password)
    except (VerifyMismatchError, InvalidHashError, Exception):
        return False


def create_access_jwt(farmer_id: str, expires_days: int = 30) -> str:
    now = datetime.now(timezone.utc)
    payload: Dict[str, Any] = {
        "sub": farmer_id,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=expires_days)).timestamp()),
        "jti": secrets.token_urlsafe(12),
    }
    return jwt.encode(payload, _get_jwt_secret(), algorithm="HS256")


def decode_access_jwt(token: str) -> Optional[Dict[str, Any]]:
    try:
        return jwt.decode(token, _get_jwt_secret(), algorithms=["HS256"])
    except Exception:
        return None

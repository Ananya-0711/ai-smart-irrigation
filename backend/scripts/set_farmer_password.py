"""
Administrator-assisted password migration script for existing OTP-based farmers.

Usage (from E-Kisaan/backend):
    .\\venv\\Scripts\\python.exe scripts/set_farmer_password.py --phone 9876543210
    .\\venv\\Scripts\\python.exe scripts/set_farmer_password.py --farmer-id FARMER_108
"""

import argparse
import getpass
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from dotenv import load_dotenv

load_dotenv(BACKEND_DIR / ".env")

from app.database import SessionLocal
from app.models.models import Farmer
from app.services.password_service import hash_password, validate_password


def _clean_phone(raw: str) -> str:
    digits = "".join(ch for ch in str(raw or "").strip() if ch.isdigit())
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    return digits


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Set or update password_hash for an existing E-Kisaan farmer."
    )
    parser.add_argument("--phone", help="Existing farmer 10-digit mobile number")
    parser.add_argument("--farmer-id", help="Existing farmer ID (e.g., FARMER_108)")
    args = parser.parse_args()

    if not args.phone and not args.farmer_id:
        print("Provide --phone <10-digit> or --farmer-id <id>.")
        return 1

    db = SessionLocal()
    try:
        farmer = None
        if args.farmer_id:
            farmer = db.query(Farmer).filter(Farmer.id == args.farmer_id.strip()).first()
        elif args.phone:
            clean = _clean_phone(args.phone)
            farmer = db.query(Farmer).filter(Farmer.phone == clean).first()

        if not farmer:
            print("Error: No matching farmer account found in the database.")
            return 1

        print(f"Found farmer: id={farmer.id}, name={farmer.name}, phone={farmer.phone}")
        if farmer.password_hash:
            confirm_replace = input(
                "This farmer already has a password configured. Replace it? (y/N): "
            ).strip().lower()
            if confirm_replace not in ("y", "yes"):
                print("Aborted without changes.")
                return 0

        pw1 = getpass.getpass("Enter new password (min 8 chars): ")
        pw2 = getpass.getpass("Confirm new password: ")

        if pw1 != pw2:
            print("Error: Passwords do not match.")
            return 1

        err = validate_password(pw1)
        if err:
            print(f"Error: {err}")
            return 1

        farmer.password_hash = hash_password(pw1)
        db.commit()
        print(f"Password successfully updated for farmer {farmer.id}. All existing records preserved.")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())

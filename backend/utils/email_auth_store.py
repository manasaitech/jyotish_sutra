"""
Email OTP verification & Email+Password authentication store.

Handles:
  - Cryptographically random 6-digit OTP generation with HMAC-SHA256 storage
  - Rate-limited resend cooldown (30s) & max 5 verification attempts per code
  - Postgres (`platform.email_otps`) persistence with atomic JSON fallback
  - Bcrypt password hashing & verification
"""

from __future__ import annotations

import datetime
import hashlib
import hmac
import json
import os
import secrets
import threading
import time
from pathlib import Path
from typing import Any, Dict, Optional

import bcrypt

OTP_TTL_SECONDS = 600
OTP_RESEND_COOLDOWN_SECONDS = 30
OTP_MAX_ATTEMPTS = 5

_OTP_LOCK = threading.Lock()
_OTP_TABLE_READY = False
_DEFAULT_OTP_FILE = Path(__file__).resolve().parent.parent / "data" / "email_otps.json"


def get_otp_store_file() -> Path:
    return _DEFAULT_OTP_FILE


def normalize_email(email: Optional[str]) -> str:
    return (email or "").strip().lower()


def hash_password(plain_password: str) -> str:
    return bcrypt.hashpw(plain_password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password_hash(plain_password: str, stored_hash: str) -> bool:
    if not plain_password or not stored_hash:
        return False
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), stored_hash.encode("utf-8"))
    except Exception:
        return False


def _otp_hmac_secret() -> bytes:
    raw = (
        os.environ.get("EMAIL_OTP_SECRET")
        or os.environ.get("FIREBASE_PRIVATE_KEY")
        or os.environ.get("RAZORPAY_KEY_SECRET")
        or "jyotishasutra_email_otp_dev_secret"
    )
    return raw.encode("utf-8")


def _hash_otp(email: str, otp_code: str) -> str:
    msg = f"{normalize_email(email)}:{otp_code.strip()}".encode("utf-8")
    return hmac.new(_otp_hmac_secret(), msg, hashlib.sha256).hexdigest()


def _ensure_otp_table() -> bool:
    global _OTP_TABLE_READY
    try:
        from sqlalchemy import text
        from db import engine

        if not _OTP_TABLE_READY:
            with engine.connect() as conn:
                conn.execute(text("CREATE SCHEMA IF NOT EXISTS platform"))
                conn.execute(
                    text(
                        """
                        CREATE TABLE IF NOT EXISTS platform.email_otps (
                            email VARCHAR(255) PRIMARY KEY,
                            otp_hash VARCHAR(128) NOT NULL,
                            purpose VARCHAR(32) NOT NULL DEFAULT 'login',
                            attempts INTEGER NOT NULL DEFAULT 0,
                            sent_at_epoch DOUBLE PRECISION NOT NULL,
                            expires_at_epoch DOUBLE PRECISION NOT NULL,
                            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                        )
                        """
                    )
                )
                conn.commit()
            _OTP_TABLE_READY = True
        return True
    except Exception:
        return False


def _read_otp_json() -> Dict[str, Dict[str, Any]]:
    f = get_otp_store_file()
    if not f.exists():
        return {}
    try:
        data = json.loads(f.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _write_otp_json(store: Dict[str, Dict[str, Any]]) -> None:
    f = get_otp_store_file()
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_suffix(".tmp")
    tmp.write_text(json.dumps(store, indent=2), encoding="utf-8")
    os.replace(tmp, f)


def _get_otp_record(email: str) -> Optional[Dict[str, Any]]:
    norm = normalize_email(email)
    if _ensure_otp_table():
        try:
            from sqlalchemy import text
            from db import engine

            with engine.connect() as conn:
                row = conn.execute(
                    text(
                        """
                        SELECT email, otp_hash, purpose, attempts, sent_at_epoch, expires_at_epoch
                        FROM platform.email_otps
                        WHERE email = :email
                        LIMIT 1
                        """
                    ),
                    {"email": norm},
                ).fetchone()
                if row:
                    return {
                        "email": row[0],
                        "otp_hash": row[1],
                        "purpose": row[2],
                        "attempts": int(row[3] or 0),
                        "sent_at_epoch": float(row[4] or 0),
                        "expires_at_epoch": float(row[5] or 0),
                    }
                return None
        except Exception:
            pass

    with _OTP_LOCK:
        store = _read_otp_json()
        rec = store.get(norm)
        return dict(rec) if isinstance(rec, dict) else None


def _upsert_otp_record(record: Dict[str, Any]) -> None:
    norm = normalize_email(record["email"])
    if _ensure_otp_table():
        try:
            from sqlalchemy import text
            from db import engine

            with engine.connect() as conn:
                conn.execute(
                    text(
                        """
                        INSERT INTO platform.email_otps
                            (email, otp_hash, purpose, attempts, sent_at_epoch, expires_at_epoch, updated_at)
                        VALUES
                            (:email, :otp_hash, :purpose, :attempts, :sent_at_epoch, :expires_at_epoch, NOW())
                        ON CONFLICT (email)
                        DO UPDATE SET
                            otp_hash = EXCLUDED.otp_hash,
                            purpose = EXCLUDED.purpose,
                            attempts = EXCLUDED.attempts,
                            sent_at_epoch = EXCLUDED.sent_at_epoch,
                            expires_at_epoch = EXCLUDED.expires_at_epoch,
                            updated_at = NOW()
                        """
                    ),
                    {
                        "email": norm,
                        "otp_hash": record["otp_hash"],
                        "purpose": record["purpose"],
                        "attempts": int(record.get("attempts") or 0),
                        "sent_at_epoch": float(record["sent_at_epoch"]),
                        "expires_at_epoch": float(record["expires_at_epoch"]),
                    },
                )
                conn.commit()
            return
        except Exception:
            pass

    with _OTP_LOCK:
        store = _read_otp_json()
        store[norm] = dict(record)
        _write_otp_json(store)


def _delete_otp_record(email: str) -> None:
    norm = normalize_email(email)
    if _ensure_otp_table():
        try:
            from sqlalchemy import text
            from db import engine

            with engine.connect() as conn:
                conn.execute(
                    text("DELETE FROM platform.email_otps WHERE email = :email"),
                    {"email": norm},
                )
                conn.commit()
            return
        except Exception:
            pass

    with _OTP_LOCK:
        store = _read_otp_json()
        if norm in store:
            store.pop(norm, None)
            _write_otp_json(store)


def get_otp_challenge_purpose(email: str) -> Optional[str]:
    """Return the active OTP challenge purpose without consuming the challenge."""
    rec = _get_otp_record(email)
    if not rec:
        return None
    if time.time() > float(rec.get("expires_at_epoch") or 0):
        return None
    return str(rec.get("purpose") or "login")


def delete_email_otp_challenge(email: str) -> None:
    """Remove an OTP challenge (e.g., when email dispatch fails so cooldown isn't stuck)."""
    _delete_otp_record(email)


def create_email_otp_challenge(email: str, purpose: str = "login") -> Dict[str, Any]:
    """Generate and persist a 6-digit OTP challenge unless within 30s resend cooldown."""
    norm = normalize_email(email)
    now = time.time()
    existing = _get_otp_record(norm)
    if existing:
        elapsed = now - float(existing.get("sent_at_epoch") or 0)
        if elapsed < OTP_RESEND_COOLDOWN_SECONDS:
            retry_after = max(1, int(OTP_RESEND_COOLDOWN_SECONDS - elapsed))
            return {"ok": False, "retry_after": retry_after}

    otp_code = f"{secrets.randbelow(1_000_000):06d}"
    rec = {
        "email": norm,
        "otp_hash": _hash_otp(norm, otp_code),
        "purpose": purpose or "login",
        "attempts": 0,
        "sent_at_epoch": now,
        "expires_at_epoch": now + OTP_TTL_SECONDS,
    }
    _upsert_otp_record(rec)
    return {
        "ok": True,
        "otp_code": otp_code,
        "expires_in_seconds": OTP_TTL_SECONDS,
    }


def verify_email_otp_challenge(email: str, otp_code: str) -> Dict[str, Any]:
    """Validate 6-digit OTP against stored HMAC digest; consumes OTP on success or max attempts."""
    norm = normalize_email(email)
    code = (otp_code or "").strip()
    rec = _get_otp_record(norm)
    if not rec:
        return {"ok": False, "reason": "No verification code found. Please request a new OTP."}

    now = time.time()
    if now > float(rec.get("expires_at_epoch") or 0):
        _delete_otp_record(norm)
        return {"ok": False, "reason": "Verification code expired. Please request a new OTP."}

    attempts = int(rec.get("attempts") or 0)
    if attempts >= OTP_MAX_ATTEMPTS:
        _delete_otp_record(norm)
        return {"ok": False, "reason": "Too many incorrect attempts. Please request a new OTP."}

    expected = str(rec.get("otp_hash") or "")
    candidate = _hash_otp(norm, code)
    if not hmac.compare_digest(expected, candidate):
        rec["attempts"] = attempts + 1
        _upsert_otp_record(rec)
        remaining = max(0, OTP_MAX_ATTEMPTS - rec["attempts"])
        if remaining == 0:
            _delete_otp_record(norm)
            return {"ok": False, "reason": "Too many incorrect attempts. Please request a new OTP."}
        return {"ok": False, "reason": f"Incorrect OTP. {remaining} attempt(s) remaining."}

    purpose = str(rec.get("purpose") or "login")
    _delete_otp_record(norm)
    return {"ok": True, "purpose": purpose}

"""
Persistent cache and single-report credit ledger for "Know Your Year 2027".

Supports PostgreSQL (`comms.year2027_reports`) when available with an atomic
thread-safe JSON fallback (`backend/data/year2027_reports.json`) for local dev
and serverless environments.
"""

from __future__ import annotations

import base64
import datetime
import hashlib
import hmac
import json
import os
import re
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

_STORE_LOCK = threading.Lock()
_GUEST_LOCK = threading.Lock()
_DEFAULT_STORE_FILE = Path(__file__).resolve().parent.parent / "data" / "year2027_reports.json"
_DEFAULT_GUEST_PASS_FILE = Path(__file__).resolve().parent.parent / "data" / "year2027_guest_passes.json"
_TABLE_READY = False
_GUEST_TABLE_READY = False


def get_store_file() -> Path:
    return _DEFAULT_STORE_FILE


def get_guest_pass_file() -> Path:
    return _DEFAULT_GUEST_PASS_FILE


def _normalize_dob(dob_str: Optional[str]) -> str:
    s = (dob_str or "").strip()
    if re.match(r"^\d{2}/\d{2}/\d{4}$", s):
        dd, mm, yyyy = s.split("/")
        return f"{yyyy}-{mm}-{dd}"
    if re.match(r"^\d{2}-\d{2}-\d{4}$", s):
        dd, mm, yyyy = s.split("-")
        return f"{yyyy}-{mm}-{dd}"
    return s[:10]


def _normalize_tob(tob_str: Optional[str], unknown_time: bool) -> str:
    if unknown_time or not tob_str:
        return "unknown"
    raw = tob_str.strip().upper()
    m = re.match(r"^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$", raw)
    if not m:
        return re.sub(r"\s+", "", raw)
    hh = int(m.group(1))
    mm = int(m.group(2))
    ampm = m.group(3)
    if ampm == "PM" and hh < 12:
        hh += 12
    elif ampm == "AM" and hh == 12:
        hh = 0
    return f"{hh:02d}:{mm:02d}"


def build_year2027_profile_key(
    full_name: str,
    dob_str: str,
    tob_str: Optional[str],
    unknown_time: bool,
    latitude: float,
    longitude: float,
) -> str:
    """Compute a deterministic cache key per person's birth details (excluding optional focus filters)."""
    norm_name = re.sub(r"\s+", " ", (full_name or "").strip().lower())
    norm_dob = _normalize_dob(dob_str)
    norm_tob = _normalize_tob(tob_str, bool(unknown_time))
    lat_r = round(float(latitude or 0.0), 2)
    lon_r = round(float(longitude or 0.0), 2)
    raw = f"{norm_name}|{norm_dob}|{norm_tob}|{lat_r:.2f},{lon_r:.2f}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


def _ensure_postgres_table() -> bool:
    global _TABLE_READY
    try:
        from sqlalchemy import text
        from db import engine

        if not _TABLE_READY:
            with engine.connect() as conn:
                conn.execute(text("CREATE SCHEMA IF NOT EXISTS comms"))
                conn.execute(
                    text(
                        """
                        CREATE TABLE IF NOT EXISTS comms.year2027_reports (
                            report_id VARCHAR(32) PRIMARY KEY,
                            owner_uid VARCHAR(128) NOT NULL,
                            profile_key VARCHAR(64) NOT NULL,
                            full_name VARCHAR(120) NOT NULL,
                            dob VARCHAR(32),
                            tob VARCHAR(32),
                            place_name VARCHAR(255),
                            report_json JSONB NOT NULL,
                            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                            CONSTRAINT uq_y27_owner_profile UNIQUE (owner_uid, profile_key)
                        )
                        """
                    )
                )
                conn.commit()
            _TABLE_READY = True
        return True
    except Exception:
        return False


def _read_json_store() -> List[Dict[str, Any]]:
    store_file = get_store_file()
    if not store_file.exists():
        return []
    try:
        data = json.loads(store_file.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def _write_json_store(rows: List[Dict[str, Any]]) -> None:
    store_file = get_store_file()
    store_file.parent.mkdir(parents=True, exist_ok=True)
    tmp = store_file.with_suffix(".tmp")
    tmp.write_text(json.dumps(rows, indent=2), encoding="utf-8")
    os.replace(tmp, store_file)


def get_cached_report_for_user(owner_uid: str, profile_key: str) -> Optional[Dict[str, Any]]:
    """Return cached 2027 report entry for (owner_uid, profile_key), if present."""
    if not owner_uid or not profile_key:
        return None

    if _ensure_postgres_table():
        try:
            from sqlalchemy import text
            from db import engine

            with engine.connect() as conn:
                row = conn.execute(
                    text(
                        """
                        SELECT report_id, owner_uid, profile_key, full_name, dob, tob, place_name, report_json, created_at
                        FROM comms.year2027_reports
                        WHERE owner_uid = :owner_uid AND profile_key = :profile_key
                        LIMIT 1
                        """
                    ),
                    {"owner_uid": owner_uid, "profile_key": profile_key},
                ).fetchone()
                if row:
                    rep = row[7] if isinstance(row[7], dict) else json.loads(row[7])
                    return {
                        "report_id": row[0],
                        "owner_uid": row[1],
                        "profile_key": row[2],
                        "full_name": row[3],
                        "dob": row[4],
                        "tob": row[5],
                        "place_name": row[6],
                        "report": rep,
                        "created_at": row[8].isoformat() if hasattr(row[8], "isoformat") else str(row[8]),
                    }
        except Exception:
            pass

    with _STORE_LOCK:
        rows = _read_json_store()
        for item in rows:
            if item.get("owner_uid") == owner_uid and item.get("profile_key") == profile_key:
                return dict(item)
    return None


def list_cached_reports_for_user(owner_uid: str) -> List[Dict[str, Any]]:
    """List all cached 2027 reports owned by a user, newest first."""
    if not owner_uid:
        return []

    if _ensure_postgres_table():
        try:
            from sqlalchemy import text
            from db import engine

            with engine.connect() as conn:
                rows = conn.execute(
                    text(
                        """
                        SELECT report_id, owner_uid, profile_key, full_name, dob, tob, place_name, report_json, created_at
                        FROM comms.year2027_reports
                        WHERE owner_uid = :owner_uid
                        ORDER BY updated_at DESC, created_at DESC
                        """
                    ),
                    {"owner_uid": owner_uid},
                ).fetchall()
                results: List[Dict[str, Any]] = []
                for row in rows:
                    rep = row[7] if isinstance(row[7], dict) else json.loads(row[7])
                    results.append(
                        {
                            "report_id": row[0],
                            "owner_uid": row[1],
                            "profile_key": row[2],
                            "full_name": row[3],
                            "dob": row[4],
                            "tob": row[5],
                            "place_name": row[6],
                            "report": rep,
                            "created_at": row[8].isoformat() if hasattr(row[8], "isoformat") else str(row[8]),
                        }
                    )
                return results
        except Exception:
            pass

    with _STORE_LOCK:
        rows = [dict(r) for r in _read_json_store() if r.get("owner_uid") == owner_uid]
        rows.sort(key=lambda r: str(r.get("updated_at") or r.get("created_at") or ""), reverse=True)
        return rows


def save_cached_report_for_user(
    owner_uid: str,
    profile_key: str,
    report_data: Dict[str, Any],
) -> Dict[str, Any]:
    """Persist a generated 2027 report into Postgres/JSON cache for future visits."""
    natal = report_data.get("natal") or {}
    now_iso = datetime.datetime.utcnow().isoformat() + "Z"
    report_id = f"Y27R-{uuid.uuid4().hex[:10].upper()}"
    entry: Dict[str, Any] = {
        "report_id": report_id,
        "owner_uid": owner_uid,
        "profile_key": profile_key,
        "full_name": str(natal.get("full_name") or "Seeker"),
        "dob": str(natal.get("dob") or ""),
        "tob": str(natal.get("tob") or ""),
        "place_name": str(natal.get("place_name") or ""),
        "report": report_data,
        "created_at": now_iso,
        "updated_at": now_iso,
    }

    if _ensure_postgres_table():
        try:
            from sqlalchemy import text
            from db import engine

            with engine.connect() as conn:
                conn.execute(
                    text(
                        """
                        INSERT INTO comms.year2027_reports
                            (report_id, owner_uid, profile_key, full_name, dob, tob, place_name, report_json)
                        VALUES
                            (:report_id, :owner_uid, :profile_key, :full_name, :dob, :tob, :place_name, CAST(:report_json AS JSONB))
                        ON CONFLICT (owner_uid, profile_key)
                        DO UPDATE SET
                            full_name = EXCLUDED.full_name,
                            dob = EXCLUDED.dob,
                            tob = EXCLUDED.tob,
                            place_name = EXCLUDED.place_name,
                            report_json = EXCLUDED.report_json,
                            updated_at = NOW()
                        """
                    ),
                    {
                        "report_id": report_id,
                        "owner_uid": owner_uid,
                        "profile_key": profile_key,
                        "full_name": entry["full_name"][:120],
                        "dob": entry["dob"][:32],
                        "tob": entry["tob"][:32],
                        "place_name": entry["place_name"][:255],
                        "report_json": json.dumps(report_data),
                    },
                )
                conn.commit()
            return entry
        except Exception:
            pass

    with _STORE_LOCK:
        rows = _read_json_store()
        replaced = False
        for i, item in enumerate(rows):
            if item.get("owner_uid") == owner_uid and item.get("profile_key") == profile_key:
                entry["report_id"] = item.get("report_id") or report_id
                entry["created_at"] = item.get("created_at") or now_iso
                rows[i] = entry
                replaced = True
                break
        if not replaced:
            rows.append(entry)
        _write_json_store(rows)
    return entry


# ---------------------------------------------------------------------------
# GUEST PASS TOKEN & CREDIT LEDGER (ZERO-LOGIN ₹89 CHECKOUT ON /2027 & /know-your-2027)
# ---------------------------------------------------------------------------

def _get_guest_token_secret() -> bytes:
    raw = (
        os.environ.get("YEAR2027_GUEST_SECRET")
        or os.environ.get("RAZORPAY_KEY_SECRET")
        or os.environ.get("key_secret")
        or os.environ.get("FIREBASE_PRIVATE_KEY")
        or "jyotishasutra_y27_guest_dev_secret_key"
    )
    return raw.encode("utf-8")


def issue_guest_token(pass_id: str, ttl_seconds: int = 365 * 24 * 3600) -> str:
    """Mint an HMAC-SHA256 signed guest token bound to a server-verified paid pass_id."""
    now = int(time.time())
    payload = {"pid": pass_id, "iat": now, "exp": now + int(ttl_seconds)}
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = hmac.new(_get_guest_token_secret(), b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{b64}.{sig}"


def verify_guest_token(token: Optional[str]) -> Optional[str]:
    """Verify HMAC signature and expiry of a guest pass token; returns pass_id or None."""
    if not token or not isinstance(token, str) or "." not in token:
        return None
    try:
        b64, sig = token.strip().split(".", 1)
        expected_sig = hmac.new(_get_guest_token_secret(), b64.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            return None
        padded = b64 + "=" * (-len(b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
        pass_id = str(payload.get("pid") or "").strip()
        exp = int(payload.get("exp") or 0)
        if not pass_id or exp < int(time.time()):
            return None
        return pass_id
    except Exception:
        return None


def _ensure_guest_postgres_table() -> bool:
    global _GUEST_TABLE_READY
    try:
        from sqlalchemy import text
        from db import engine

        if not _GUEST_TABLE_READY:
            with engine.connect() as conn:
                conn.execute(text("CREATE SCHEMA IF NOT EXISTS comms"))
                conn.execute(
                    text(
                        """
                        CREATE TABLE IF NOT EXISTS comms.year2027_guest_passes (
                            pass_id VARCHAR(48) PRIMARY KEY,
                            credits_remaining INTEGER NOT NULL DEFAULT 0,
                            credited_payment_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
                            pending_order_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
                            customer_name VARCHAR(120),
                            customer_email VARCHAR(255),
                            customer_phone VARCHAR(40),
                            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                        )
                        """
                    )
                )
                conn.commit()
            _GUEST_TABLE_READY = True
        return True
    except Exception:
        return False


def _read_guest_json_store() -> Dict[str, Dict[str, Any]]:
    store_file = get_guest_pass_file()
    if not store_file.exists():
        return {}
    try:
        data = json.loads(store_file.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _write_guest_json_store(data: Dict[str, Dict[str, Any]]) -> None:
    store_file = get_guest_pass_file()
    store_file.parent.mkdir(parents=True, exist_ok=True)
    tmp = store_file.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    os.replace(tmp, store_file)


def _load_guest_record(pass_id: str) -> Optional[Dict[str, Any]]:
    if not pass_id:
        return None
    if _ensure_guest_postgres_table():
        try:
            from sqlalchemy import text
            from db import engine

            with engine.connect() as conn:
                row = conn.execute(
                    text(
                        """
                        SELECT pass_id, credits_remaining, credited_payment_ids, pending_order_ids,
                               customer_name, customer_email, customer_phone
                        FROM comms.year2027_guest_passes
                        WHERE pass_id = :pass_id
                        LIMIT 1
                        """
                    ),
                    {"pass_id": pass_id},
                ).fetchone()
                if row:
                    credited = row[2] if isinstance(row[2], list) else json.loads(row[2] or "[]")
                    pending = row[3] if isinstance(row[3], list) else json.loads(row[3] or "[]")
                    return {
                        "pass_id": row[0],
                        "credits_remaining": int(row[1] or 0),
                        "credited_payment_ids": list(credited),
                        "pending_order_ids": list(pending),
                        "customer_name": row[4],
                        "customer_email": row[5],
                        "customer_phone": row[6],
                    }
        except Exception:
            pass

    with _GUEST_LOCK:
        store = _read_guest_json_store()
        rec = store.get(pass_id)
        return dict(rec) if isinstance(rec, dict) else None


def _save_guest_record(record: Dict[str, Any]) -> None:
    pass_id = str(record["pass_id"])
    if _ensure_guest_postgres_table():
        try:
            from sqlalchemy import text
            from db import engine

            with engine.connect() as conn:
                conn.execute(
                    text(
                        """
                        INSERT INTO comms.year2027_guest_passes
                            (pass_id, credits_remaining, credited_payment_ids, pending_order_ids,
                             customer_name, customer_email, customer_phone)
                        VALUES
                            (:pass_id, :credits_remaining, CAST(:credited_payment_ids AS JSONB),
                             CAST(:pending_order_ids AS JSONB), :customer_name, :customer_email, :customer_phone)
                        ON CONFLICT (pass_id)
                        DO UPDATE SET
                            credits_remaining = EXCLUDED.credits_remaining,
                            credited_payment_ids = EXCLUDED.credited_payment_ids,
                            pending_order_ids = EXCLUDED.pending_order_ids,
                            customer_name = COALESCE(EXCLUDED.customer_name, comms.year2027_guest_passes.customer_name),
                            customer_email = COALESCE(EXCLUDED.customer_email, comms.year2027_guest_passes.customer_email),
                            customer_phone = COALESCE(EXCLUDED.customer_phone, comms.year2027_guest_passes.customer_phone),
                            updated_at = NOW()
                        """
                    ),
                    {
                        "pass_id": pass_id,
                        "credits_remaining": int(record.get("credits_remaining") or 0),
                        "credited_payment_ids": json.dumps(record.get("credited_payment_ids") or []),
                        "pending_order_ids": json.dumps(record.get("pending_order_ids") or []),
                        "customer_name": (record.get("customer_name") or "")[:120] or None,
                        "customer_email": (record.get("customer_email") or "")[:255] or None,
                        "customer_phone": (record.get("customer_phone") or "")[:40] or None,
                    },
                )
                conn.commit()
            return
        except Exception:
            pass

    with _GUEST_LOCK:
        store = _read_guest_json_store()
        store[pass_id] = dict(record)
        _write_guest_json_store(store)


def record_guest_pending_order(
    order_id: str,
    existing_token: Optional[str] = None,
    customer: Optional[Dict[str, Optional[str]]] = None,
) -> str:
    """Attach a pending Razorpay guest order to an existing or newly minted guest pass_id."""
    verified_pid = verify_guest_token(existing_token)
    rec = _load_guest_record(verified_pid) if verified_pid else None
    cust = customer or {}
    if not rec:
        pass_id = f"gp_{uuid.uuid4().hex[:16]}"
        rec = {
            "pass_id": pass_id,
            "credits_remaining": 0,
            "credited_payment_ids": [],
            "pending_order_ids": [],
            "customer_name": cust.get("name"),
            "customer_email": cust.get("email"),
            "customer_phone": cust.get("phone"),
        }
    else:
        pass_id = str(rec["pass_id"])
        if cust.get("name"):
            rec["customer_name"] = cust.get("name")
        if cust.get("email"):
            rec["customer_email"] = cust.get("email")
        if cust.get("phone"):
            rec["customer_phone"] = cust.get("phone")

    pending = list(rec.get("pending_order_ids") or [])
    if order_id and order_id not in pending:
        pending.append(order_id)
    rec["pending_order_ids"] = pending[-20:]
    if cust.get("gateway_key_id") or cust.get("origin"):
        meta_extras = dict(rec.get("order_meta") or {})
        meta_extras[order_id] = {
            "key_id": cust.get("gateway_key_id"),
            "origin": cust.get("origin"),
        }
        rec["order_meta"] = meta_extras
        if cust.get("gateway_key_id"):
            rec["last_key_id"] = cust.get("gateway_key_id")
        if cust.get("origin"):
            rec["last_origin"] = cust.get("origin")
    _save_guest_record(rec)
    return pass_id


def credit_guest_pass_for_payment(
    pass_id: Optional[str],
    order_id: str,
    payment_id: str,
    customer: Optional[Dict[str, Optional[str]]] = None,
) -> Dict[str, Any]:
    """Credit +1 Year-2027 report on a verified guest Razorpay payment (idempotent by payment_id)."""
    pid = (pass_id or "").strip() or f"gp_{uuid.uuid4().hex[:16]}"
    rec = _load_guest_record(pid)
    cust = customer or {}
    if not rec:
        rec = {
            "pass_id": pid,
            "credits_remaining": 0,
            "credited_payment_ids": [],
            "pending_order_ids": [order_id] if order_id else [],
            "customer_name": cust.get("name"),
            "customer_email": cust.get("email"),
            "customer_phone": cust.get("phone"),
        }

    credited = list(rec.get("credited_payment_ids") or [])
    if payment_id not in credited:
        credited.append(payment_id)
        rec["credited_payment_ids"] = credited
        rec["credits_remaining"] = int(rec.get("credits_remaining") or 0) + 1
    pending = [oid for oid in (rec.get("pending_order_ids") or []) if oid != order_id]
    rec["pending_order_ids"] = pending
    if order_id:
        rec["last_order_id"] = order_id
    if payment_id:
        rec["last_payment_id"] = payment_id
    if cust.get("gateway_key_id"):
        rec["last_key_id"] = cust.get("gateway_key_id")
    if cust.get("origin"):
        rec["last_origin"] = cust.get("origin")
    if cust.get("name"):
        rec["customer_name"] = cust.get("name")
    if cust.get("email"):
        rec["customer_email"] = cust.get("email")
    if cust.get("phone"):
        rec["customer_phone"] = cust.get("phone")
    _save_guest_record(rec)

    token = issue_guest_token(pid)
    return {
        "pass_id": pid,
        "owner_uid": f"guest_{pid}",
        "credits_remaining": int(rec["credits_remaining"]),
        "guest_token": token,
        "customer_email": rec.get("customer_email"),
        "customer_name": rec.get("customer_name"),
        "origin": rec.get("last_origin"),
    }


def resolve_public_frontend_url(origin_hint: Optional[str] = None) -> str:
    """Return a valid public HTTPS origin (preserving jyotishasutra.com vs krishnayanai subdomain, never localhost)."""
    if origin_hint and isinstance(origin_hint, str):
        cand = origin_hint.strip().rstrip("/")
        if (
            cand.startswith("https://")
            and "localhost" not in cand
            and "127.0.0.1" not in cand
            and ("jyotishasutra" in cand.lower() or "krishnayanai" in cand.lower())
        ):
            return cand
    env_url = (os.environ.get("FRONTEND_URL") or "").strip().rstrip("/")
    if env_url.startswith("https://") and "localhost" not in env_url and "127.0.0.1" not in env_url:
        return env_url
    return "https://jyotishasutra.com"


def get_guest_record_for_email(pass_id: str) -> Optional[Dict[str, Any]]:
    """Load guest metadata (email, latest order/payment IDs) safely for dispatching the report link email."""
    return _load_guest_record(pass_id)


def get_guest_pass_state(token: Optional[str]) -> Optional[Dict[str, Any]]:
    """Validate guest token and compute access + credit + cached report state."""
    pass_id = verify_guest_token(token)
    if not pass_id:
        return None
    rec = _load_guest_record(pass_id)
    if not rec:
        return None
    owner_uid = f"guest_{pass_id}"
    cached_count = len(list_cached_reports_for_user(owner_uid))
    credits_remaining = max(0, int(rec.get("credits_remaining") or 0))
    can_generate_new = credits_remaining > 0
    has_access = can_generate_new or cached_count > 0
    return {
        "pass_id": pass_id,
        "owner_uid": owner_uid,
        "credits_remaining": credits_remaining,
        "cached_report_count": cached_count,
        "can_generate_new": can_generate_new,
        "has_access": has_access,
        "reason": "guest_pass" if has_access else "locked",
        "tier": "guest",
    }


def consume_guest_pass_credit(pass_id: str) -> int:
    """Decrement a guest pass credit by 1 after generating & caching their report."""
    rec = _load_guest_record(pass_id)
    if not rec:
        return 0
    remaining = max(0, int(rec.get("credits_remaining") or 0) - 1)
    rec["credits_remaining"] = remaining
    _save_guest_record(rec)
    return remaining

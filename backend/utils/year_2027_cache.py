"""
Persistent cache and single-report credit ledger for "Know Your Year 2027".

Supports PostgreSQL (`comms.year2027_reports`) when available with an atomic
thread-safe JSON fallback (`backend/data/year2027_reports.json`) for local dev
and serverless environments.
"""

from __future__ import annotations

import datetime
import hashlib
import json
import os
import re
import threading
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

_STORE_LOCK = threading.Lock()
_DEFAULT_STORE_FILE = Path(__file__).resolve().parent.parent / "data" / "year2027_reports.json"
_TABLE_READY = False


def get_store_file() -> Path:
    return _DEFAULT_STORE_FILE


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

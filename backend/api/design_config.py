"""
Design Configuration & Feature Flag API.

Manages the single `active_design` setting (`design_1` | `design_2` | `design_3`)
stored in `platform.system_settings`, with:
- Public read endpoint (`GET /api/config/design`)
- Server-verified admin preview (`?preview=design_2`)
- Admin-only update endpoint (`PUT /api/admin/design`)
- Safe fallback to `design_1` when missing, invalid, or unbuilt
"""

import os
from datetime import datetime, timezone
from typing import Any, Dict, Literal, Optional

from dotenv import dotenv_values
from fastapi import APIRouter, Depends, Header, Query, Response
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from api.campaign import require_admin_user
from core.auth import verify_firebase_token
from db import engine, get_db
from db.models.authorization import Role, UserRole
from db.models.identity import User
from db.models.system import SystemSetting

router = APIRouter()

ACTIVE_DESIGN_KEY = "active_design"
DEFAULT_DESIGN = "design_2"
VALID_DESIGNS = ("design_1", "design_2", "design_3")
BUILT_DESIGNS = {"design_1", "design_2", "design_3"}

DESIGN_CATALOG = [
    {"id": "design_1", "label": "Design 1 — Classic Vedic (Live)", "built": True},
    {"id": "design_2", "label": "Design 2 — Bright Bento Studio", "built": True},
    {"id": "design_3", "label": "Design 3 — Blue, White & Yellow", "built": True},
]


class DesignUpdateRequest(BaseModel):
    active_design: Literal["design_1", "design_2", "design_3"]


def ensure_system_settings_table() -> None:
    """Create platform.system_settings if missing and seed default active_design."""
    with engine.connect() as conn:
        conn.execute(text("CREATE SCHEMA IF NOT EXISTS platform"))
        conn.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS platform.system_settings (
                    key VARCHAR(100) PRIMARY KEY,
                    value VARCHAR(255) NOT NULL,
                    updated_by VARCHAR(255),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    CONSTRAINT ck_system_settings_active_design
                        CHECK (key != 'active_design' OR value IN ('design_1', 'design_2', 'design_3'))
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO platform.system_settings (key, value)
                VALUES ('active_design', 'design_2')
                ON CONFLICT (key) DO NOTHING
                """
            )
        )
        conn.commit()


def _resolve_built_design(candidate: Optional[str]) -> str:
    """Return candidate only if it is valid and built; otherwise fall back to design_1."""
    if candidate in BUILT_DESIGNS:
        return candidate
    return DEFAULT_DESIGN


def _is_admin_from_claims(db: Session, claims: Optional[Dict[str, Any]]) -> bool:
    """Verify whether verified Firebase token claims belong to an admin user."""
    if not claims or not claims.get("uid"):
        return False

    firebase_uid = claims["uid"]
    email = (claims.get("email") or "").strip().lower()
    admin_email = os.environ.get("ADMIN_EMAIL", "anmol dixit091@gmail.com").strip().lower()

    try:
        user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
        if user:
            admin_role = db.query(Role).filter(Role.name == "admin").first()
            if admin_role:
                has_role = (
                    db.query(UserRole)
                    .filter(UserRole.user_id == user.id, UserRole.role_id == admin_role.id)
                    .first()
                )
                if has_role:
                    return True
            if user.email and user.email.strip().lower() == admin_email:
                return True
    except Exception as exc:
        print(f"[DesignConfig] Admin lookup error: {exc}")

    return bool(email and admin_email and email == admin_email)


def _read_local_override() -> Optional[str]:
    """
    Allow a local-only `.env` override (`LOCAL_DESIGN_OVERRIDE=design_2`) when ENV != 'production'
    so local development can test design_2 without altering the shared production database.
    """
    if os.environ.get("ENV") == "production":
        return None

    candidate = os.environ.get("LOCAL_DESIGN_OVERRIDE")
    if not candidate:
        env_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".env"))
        if os.path.exists(env_path):
            candidate = dotenv_values(env_path).get("LOCAL_DESIGN_OVERRIDE")

    if candidate in VALID_DESIGNS:
        return candidate
    return None


def _read_configured_design(db: Session) -> str:
    """Read raw active_design value from DB (or local non-prod override), falling back to design_1."""
    local_override = _read_local_override()
    if local_override:
        return local_override

    try:
        row = db.query(SystemSetting).filter(SystemSetting.key == ACTIVE_DESIGN_KEY).first()
        if row and row.value in VALID_DESIGNS:
            return row.value
    except Exception as exc:
        print(f"[DesignConfig] Failed reading active_design from DB, falling back: {exc}")
    return DEFAULT_DESIGN


@router.get("/config/design")
def get_design_config(
    response: Response,
    preview: Optional[str] = Query(None, description="Optional admin-only design preview override"),
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """
    Return the active UI design flag.
    - Normal users always receive the DB active_design (falling back to design_1 if missing/invalid/unbuilt).
    - Authenticated admins may pass ?preview=design_2 to preview built designs without mutating DB state.
    """
    response.headers["Cache-Control"] = "no-store"

    configured_design = _read_configured_design(db)
    resolved_design = _resolve_built_design(configured_design)

    is_admin = False
    if authorization:
        parts = authorization.split(" ")
        if len(parts) == 2 and parts[0].lower() == "bearer":
            try:
                claims = verify_firebase_token(parts[1])
                is_admin = _is_admin_from_claims(db, claims)
            except Exception:
                is_admin = False

    is_preview = False
    effective_design = resolved_design

    if preview and is_admin:
        effective_design = _resolve_built_design(preview.strip())
        is_preview = True

    return {
        "active_design": effective_design,
        "configured_design": configured_design,
        "is_preview": is_preview,
        "is_admin": is_admin,
        "available_designs": DESIGN_CATALOG,
    }


@router.put("/admin/design")
def update_design_config(
    req: DesignUpdateRequest,
    current_admin: User = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    """Admin-only endpoint to switch the global active_design without redeploying."""
    try:
        ensure_system_settings_table()
    except Exception as exc:
        print(f"[DesignConfig] Table ensure note: {exc}")

    now = datetime.now(timezone.utc)
    setting = db.query(SystemSetting).filter(SystemSetting.key == ACTIVE_DESIGN_KEY).first()
    if setting:
        setting.value = req.active_design
        setting.updated_by = current_admin.email
        setting.updated_at = now
    else:
        setting = SystemSetting(
            key=ACTIVE_DESIGN_KEY,
            value=req.active_design,
            updated_by=current_admin.email,
            updated_at=now,
        )
        db.add(setting)

    db.commit()
    db.refresh(setting)

    return {
        "success": True,
        "active_design": _resolve_built_design(setting.value),
        "configured_design": setting.value,
        "updated_by": setting.updated_by,
        "updated_at": setting.updated_at.isoformat() if setting.updated_at else None,
        "available_designs": DESIGN_CATALOG,
    }

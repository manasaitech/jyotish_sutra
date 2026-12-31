import os
from fastapi import APIRouter, Depends, HTTPException
from typing import Dict, Any, Optional
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import text
from datetime import datetime

from core.auth import require_current_user, verify_firebase_token
from core.constants import CURRENT_POLICY_VERSION
from db import get_db
from db.models.identity import User, UserPreference
from db.models.authorization import Role, UserRole

router = APIRouter()

class TokenVerifyRequest(BaseModel):
    token: str

@router.post("/auth/verify")
def verify_token_endpoint(req: TokenVerifyRequest, db: Session = Depends(get_db)):
    """
    Endpoint for verifying Firebase ID token, provisioning the user in PostgreSQL
    if they are signing in for the first time, and returning profile details.
    """
    # 1. Verify Firebase Token
    claims = verify_firebase_token(req.token)
    if not claims or "uid" not in claims:
        raise HTTPException(status_code=401, detail="Invalid Firebase Token")

    firebase_uid = claims["uid"]
    email = claims.get("email")
    display_name = claims.get("name", "Astro User")

    # 2. Check if user already exists in platform.users
    user = db.query(User).filter(User.firebase_uid == firebase_uid).first()

    if not user:
        # Check if email is already in use by a legacy account without firebase_uid linked
        if email:
            user = db.query(User).filter(User.email == email).first()
            if user:
                # Link Firebase account to the existing profile
                user.firebase_uid = firebase_uid
                user.display_name = user.display_name or display_name
                user.last_login_at = datetime.utcnow()
                db.commit()
                print(f"Linked existing email {email} to Firebase UID {firebase_uid}")

        if not user:
            # Create new user record
            user = User(
                firebase_uid=firebase_uid,
                email=email or f"firebase_{firebase_uid}@jyotishasutra.ai",
                display_name=display_name,
                email_verified=claims.get("email_verified", False),
                status="active",
                last_login_at=datetime.utcnow()
            )
            db.add(user)
            db.flush() # Populate user.id

            # Create User Preferences record with initial policy agreement
            prefs = UserPreference(
                user_id=user.id,
                custom_settings={
                    "agreed_policy_version": CURRENT_POLICY_VERSION,
                    "agreed_policy_at": datetime.utcnow().isoformat()
                }
            )
            db.add(prefs)

            # Assign Role based on configured ADMIN_EMAIL env variable
            admin_email = os.environ.get("ADMIN_EMAIL", "anmol dixit091@gmail.com")
            role_name = "admin" if email == admin_email else "user"
            
            role = db.query(Role).filter(Role.name == role_name).first()
            if role:
                user_role = UserRole(user_id=user.id, role_id=role.id, granted_by=user.id)
                db.add(user_role)

            db.commit()
            print(f"Created new user profile in database for {email} with role: {role_name}")
    else:
        # Update last login timestamp
        user.last_login_at = datetime.utcnow()
        db.commit()

    agreed_version, needs_reacceptance = check_policy_status(db, user.id)

    return {
        "success": True,
        "firebase_user": claims,
        "db_user": {
            "id": str(user.id),
            "email": user.email,
            "display_name": user.display_name,
            "status": user.status,
            "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
            "subscription_tier": get_user_subscription_tier(db, user.id),
            "subscription_expires_at": get_user_subscription_expiry(db, user.id),
            "year_2027_unlocked": has_year_2027_entitlement(db, user)[0],
            "prediction_requests_used": get_prediction_requests_used(db, user.id),
            "agreed_policy_version": agreed_version,
            "needs_policy_reacceptance": needs_reacceptance
        }
    }

def check_policy_status(db: Session, user_id) -> tuple[Optional[str], bool]:
    """Helper to get user's agreed policy version and check if policy reacceptance is needed."""
    try:
        prefs = db.query(UserPreference).filter(UserPreference.user_id == user_id).first()
        if prefs and prefs.custom_settings:
            agreed_version = prefs.custom_settings.get("agreed_policy_version")
            needs_reacceptance = (agreed_version != CURRENT_POLICY_VERSION)
            return agreed_version, needs_reacceptance
    except Exception as e:
        print(f"[Auth Service] Failed to check policy status: {e}")
    return None, True

def get_prediction_requests_used(db: Session, user_id) -> int:
    try:
        prefs = db.query(UserPreference).filter(UserPreference.user_id == user_id).first()
        if prefs and prefs.custom_settings:
            return prefs.custom_settings.get("prediction_requests_used", 0)
    except Exception as e:
        print(f"[Auth Service] Failed to retrieve prediction count: {e}")
    return 0

def get_user_subscription_tier(db: Session, user_id) -> str:
    from db.models.billing import Subscription, SubscriptionPlan
    from api.billing import seed_subscription_plans_if_needed
    try:
        seed_subscription_plans_if_needed(db)
    except Exception as e:
        print(f"[Auth Service] Suppressed plan seeding warning: {e}")
        
    sub = db.query(Subscription).filter(
        Subscription.user_id == user_id,
        Subscription.status == "active",
        (Subscription.current_period_end == None) | (Subscription.current_period_end > datetime.utcnow())
    ).first()
    if sub:
        plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.id == sub.plan_id).first()
        if plan:
            return plan.tier
    return "free"

def get_user_subscription_expiry(db: Session, user_id) -> Optional[str]:
    from db.models.billing import Subscription
    sub = db.query(Subscription).filter(
        Subscription.user_id == user_id,
        Subscription.status == "active",
        (Subscription.current_period_end == None) | (Subscription.current_period_end > datetime.utcnow())
    ).first()
    if sub and sub.current_period_end:
        return sub.current_period_end.isoformat() + "Z"
    return None


def get_year_2027_credit_state(
    db: Session, user: Optional[User], owner_uid: Optional[str] = None
) -> Dict[str, Any]:
    """
    Resolve both report-viewing entitlement and single-report credit balance for Know Your Year 2027.
    Strict 1 payment = 1 report invariant:
      - Paid plan ('standard', 'pro', 'enterprise') includes 1 primary report when cached_report_count == 0.
      - Each ₹89 purchase mints +1 credit; generating a new person's report consumes 1 credit and caches it.
      - Viewing/downloading PDF of already-cached reports stays permanently unlocked with zero extra charge.
    """
    if user is None:
        return {
            "has_access": False,
            "can_generate_new": False,
            "credits_remaining": 0,
            "cached_report_count": 0,
            "reason": "unauthenticated",
            "tier": "free",
        }

    uid = owner_uid or getattr(user, "firebase_uid", None) or str(user.id)
    try:
        tier = get_user_subscription_tier(db, user.id)
    except Exception:
        tier = "free"

    is_paid_plan = tier in ("standard", "pro", "enterprise")

    try:
        from backend.utils.year_2027_cache import list_cached_reports_for_user

        cached_reports = list_cached_reports_for_user(uid)
        cached_count = len(cached_reports)
    except Exception:
        cached_count = 0

    credits_remaining = 0
    prefs = None
    try:
        prefs = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    except Exception:
        prefs = None

    settings = prefs.custom_settings if (prefs and isinstance(prefs.custom_settings, dict)) else {}
    if "year_2027_credits" in settings:
        try:
            credits_remaining = max(0, int(settings.get("year_2027_credits") or 0))
        except Exception:
            credits_remaining = 0
    elif settings.get("year_2027_unlocked") is True:
        # Legacy single-unlock accounts created before credit tracking get 1 report if unused
        credits_remaining = 1 if cached_count == 0 else 0
    else:
        try:
            from api.year_2027 import YEAR_2027_PRICE_INR
            from db.models.billing import Payment

            payments = (
                db.query(Payment)
                .filter(
                    Payment.user_id == user.id,
                    Payment.status == "completed",
                    Payment.amount >= YEAR_2027_PRICE_INR,
                )
                .all()
            )
            y27_paid_count = 0
            for p in payments:
                meta = p.metadata_ if isinstance(p.metadata_, dict) else {}
                if meta.get("feature") == "year_2027" or str(p.gateway_order_id or "").startswith("y27_"):
                    y27_paid_count += 1
            if y27_paid_count > 0:
                credits_remaining = max(0, y27_paid_count - cached_count)
        except Exception:
            pass

    included_free_available = is_paid_plan and cached_count == 0
    can_generate_new = (credits_remaining > 0) or included_free_available
    has_access = (cached_count > 0) or can_generate_new

    if credits_remaining > 0:
        reason = "year_2027_pass"
    elif included_free_available:
        reason = "subscription"
    elif cached_count > 0:
        reason = "cached_report"
    else:
        reason = "locked"

    return {
        "has_access": has_access,
        "can_generate_new": can_generate_new,
        "credits_remaining": credits_remaining,
        "cached_report_count": cached_count,
        "included_free_available": included_free_available,
        "reason": reason,
        "tier": tier,
    }


def consume_year_2027_credit(db: Session, user: Optional[User], owner_uid: Optional[str] = None) -> int:
    """Decrement remaining single-report credit count by 1 after a new report is successfully generated."""
    if user is None:
        return 0
    from sqlalchemy.orm.attributes import flag_modified

    state = get_year_2027_credit_state(db, user, owner_uid=owner_uid)
    current = int(state.get("credits_remaining") or 0)
    if current <= 0:
        return 0

    try:
        prefs = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
        if not prefs:
            prefs = UserPreference(user_id=user.id, custom_settings={})
            db.add(prefs)
        settings = dict(prefs.custom_settings or {})
        new_balance = max(0, current - 1)
        settings["year_2027_credits"] = new_balance
        settings["year_2027_unlocked"] = True
        prefs.custom_settings = settings
        flag_modified(prefs, "custom_settings")
        db.commit()
        return new_balance
    except Exception:
        return max(0, current - 1)


def has_year_2027_entitlement(db: Session, user: Optional[User]) -> tuple[bool, str, str]:
    """
    Determine whether user has access to Know Your Year 2027 (viewing cached reports or generating new).
    Fail-closed when unauthenticated or locked with 0 credits & 0 cached reports.
    """
    state = get_year_2027_credit_state(db, user)
    return bool(state["has_access"]), str(state["reason"]), str(state["tier"])


@router.get("/auth/me")
def get_me(
    firebase_user: Dict[str, Any] = Depends(require_current_user),
    db: Session = Depends(get_db)
):
    """Protected endpoint returning both Firebase claims and Database profile details."""
    firebase_uid = firebase_user["uid"]
    user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
    
    if not user:
        raise HTTPException(status_code=404, detail="User profile not synced in database")

    agreed_version, needs_reacceptance = check_policy_status(db, user.id)

    return {
        "success": True,
        "firebase_user": firebase_user,
        "db_user": {
            "id": str(user.id),
            "email": user.email,
            "display_name": user.display_name,
            "status": user.status,
            "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
            "subscription_tier": get_user_subscription_tier(db, user.id),
            "subscription_expires_at": get_user_subscription_expiry(db, user.id),
            "year_2027_unlocked": has_year_2027_entitlement(db, user)[0],
            "prediction_requests_used": get_prediction_requests_used(db, user.id),
            "agreed_policy_version": agreed_version,
            "needs_policy_reacceptance": needs_reacceptance
        }
    }

@router.post("/auth/agree-policy")
def agree_policy_endpoint(
    firebase_user: Dict[str, Any] = Depends(require_current_user),
    db: Session = Depends(get_db)
):
    """Updates user's preferences to record consent for the current policy version."""
    firebase_uid = firebase_user["uid"]
    user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
    if not user:
        raise HTTPException(status_code=404, detail="User profile not synced in database")

    prefs = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if not prefs:
        prefs = UserPreference(user_id=user.id, custom_settings={})
        db.add(prefs)

    if not prefs.custom_settings:
        prefs.custom_settings = {}

    prefs.custom_settings["agreed_policy_version"] = CURRENT_POLICY_VERSION
    prefs.custom_settings["agreed_policy_at"] = datetime.utcnow().isoformat()
    
    from sqlalchemy.orm.attributes import flag_modified
    flag_modified(prefs, "custom_settings")
    db.commit()

    return {
        "success": True,
        "agreed_policy_version": CURRENT_POLICY_VERSION,
        "needs_policy_reacceptance": False
    }



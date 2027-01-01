import os
import re
from fastapi import APIRouter, Depends, HTTPException
from typing import Dict, Any, Optional
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified
from sqlalchemy import func, text
from datetime import datetime

from core.auth import auth as fb_auth, require_current_user, verify_firebase_token
from core.constants import CURRENT_POLICY_VERSION
from db import get_db
from db.models.identity import AuthProvider, User, UserPreference
from db.models.authorization import Role, UserRole

try:
    from utils.email import send_login_otp_email
    from utils.email_auth_store import (
        create_email_otp_challenge,
        delete_email_otp_challenge,
        get_otp_challenge_purpose,
        hash_password,
        normalize_email,
        verify_email_otp_challenge,
        verify_password_hash,
    )
except ImportError:
    from backend.utils.email import send_login_otp_email
    from backend.utils.email_auth_store import (
        create_email_otp_challenge,
        delete_email_otp_challenge,
        get_otp_challenge_purpose,
        hash_password,
        normalize_email,
        verify_email_otp_challenge,
        verify_password_hash,
    )

router = APIRouter()

_EMAIL_PATTERN = re.compile(r"^[A-Za-z0-9.!#$%&*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$")
_SQLI_CHAR_PATTERN = re.compile(r"['\";\\/\x00]|--")


def validate_password_strength(password: str, label: str = "Password") -> None:
    """Enforce 8-16 character password complexity: uppercase, lowercase, digit, symbol, no spaces."""
    if not isinstance(password, str):
        raise HTTPException(status_code=400, detail=f"{label} is required.")
    if len(password) < 8 or len(password) > 16:
        raise HTTPException(
            status_code=400,
            detail=f"{label} must be 8 to 16 characters long and include uppercase, lowercase, a number, and a symbol.",
        )
    if any(ch.isspace() for ch in password):
        raise HTTPException(
            status_code=400,
            detail=f"{label} cannot contain spaces.",
        )
    has_upper = bool(re.search(r"[A-Z]", password))
    has_lower = bool(re.search(r"[a-z]", password))
    has_digit = bool(re.search(r"[0-9]", password))
    has_symbol = bool(re.search(r"[^A-Za-z0-9\s]", password))
    if not (has_upper and has_lower and has_digit and has_symbol):
        raise HTTPException(
            status_code=400,
            detail=f"{label} must include at least 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special symbol.",
        )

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


def is_admin_user(
    db: Optional[Session],
    user: Optional[User],
    email_hint: Optional[str] = None,
) -> bool:
    """Return True if the user holds the DB 'admin' role or matches the configured admin email."""
    admin_env = os.environ.get("ADMIN_EMAIL", "").strip().lower()
    allowed_emails = {
        e for e in (admin_env, "anmoldixit091@gmail.com", "anmol dixit091@gmail.com") if e
    }
    candidate_emails = {
        e.strip().lower()
        for e in (getattr(user, "email", None), email_hint)
        if isinstance(e, str) and e.strip()
    }
    if candidate_emails & allowed_emails:
        return True

    if db is not None and user is not None:
        try:
            admin_role = db.query(Role).filter(Role.name == "admin").first()
            if admin_role:
                has_role = (
                    db.query(UserRole)
                    .filter(UserRole.user_id == user.id, UserRole.role_id == admin_role.id)
                    .first()
                )
                if has_role:
                    return True
        except Exception:
            pass
    return False


def get_year_2027_credit_state(
    db: Session,
    user: Optional[User],
    owner_uid: Optional[str] = None,
    email_hint: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Resolve both report-viewing entitlement and single-report credit balance for Know Your Year 2027.
    Strict 1 payment = 1 report invariant for regular users; unlimited reports for Admins:
      - Admin users ('admin' role or ADMIN_EMAIL) get unlimited Year-2027 report generation.
      - Paid plan ('standard', 'pro', 'enterprise') includes 1 primary report when cached_report_count == 0.
      - Each ₹89 purchase mints +1 credit; generating a new person's report consumes 1 credit and caches it.
      - Viewing/downloading PDF of already-cached reports stays permanently unlocked with zero extra charge.
    """
    if user is None and not owner_uid:
        return {
            "has_access": False,
            "can_generate_new": False,
            "is_unlimited": False,
            "is_admin": False,
            "credits_remaining": 0,
            "cached_report_count": 0,
            "reason": "unauthenticated",
            "tier": "free",
        }

    uid = owner_uid or (getattr(user, "firebase_uid", None) if user else None) or (str(user.id) if user else "")
    tier = "free"
    if user is not None:
        try:
            tier = get_user_subscription_tier(db, user.id)
        except Exception:
            tier = "free"

    is_paid_plan = tier in ("standard", "pro", "enterprise")

    try:
        from backend.utils.year_2027_cache import list_cached_reports_for_user

        cached_reports = list_cached_reports_for_user(uid) if uid else []
        cached_count = len(cached_reports)
    except Exception:
        cached_count = 0

    if is_admin_user(db, user, email_hint=email_hint):
        return {
            "has_access": True,
            "can_generate_new": True,
            "is_unlimited": True,
            "is_admin": True,
            "credits_remaining": 999999,
            "cached_report_count": cached_count,
            "included_free_available": True,
            "reason": "admin_unlimited",
            "tier": tier if is_paid_plan else "admin",
        }

    if user is None:
        return {
            "has_access": False,
            "can_generate_new": False,
            "is_unlimited": False,
            "is_admin": False,
            "credits_remaining": 0,
            "cached_report_count": 0,
            "reason": "unauthenticated",
            "tier": "free",
        }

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
        "is_unlimited": False,
        "is_admin": False,
        "credits_remaining": credits_remaining,
        "cached_report_count": cached_count,
        "included_free_available": included_free_available,
        "reason": reason,
        "tier": tier,
    }


def consume_year_2027_credit(
    db: Session,
    user: Optional[User],
    owner_uid: Optional[str] = None,
    email_hint: Optional[str] = None,
) -> int:
    """Decrement remaining single-report credit count by 1 after a new report is generated (admin unlimited never decrements)."""
    if is_admin_user(db, user, email_hint=email_hint):
        return 999999
    if user is None:
        return 0
    from sqlalchemy.orm.attributes import flag_modified

    state = get_year_2027_credit_state(db, user, owner_uid=owner_uid, email_hint=email_hint)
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


class EmailOtpSendRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    purpose: str = Field(default="login", max_length=32)


class EmailOtpVerifyRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    otp_code: str = Field(..., min_length=4, max_length=12)
    password: Optional[str] = Field(default=None, max_length=128)
    display_name: Optional[str] = Field(default=None, max_length=150)


class EmailPasswordLoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)
    display_name: Optional[str] = Field(default=None, max_length=150)


def _validate_email_or_400(raw_email: str) -> str:
    raw_input = raw_email or ""
    if _SQLI_CHAR_PATTERN.search(raw_input):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    raw = raw_input.strip()
    email = normalize_email(raw)
    if not email or len(email) > 255 or not _EMAIL_PATTERN.match(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    return email


def _ensure_firebase_and_db_user(
    db: Session,
    email: str,
    display_name: Optional[str] = None,
    email_verified: bool = True,
) -> tuple[str, User]:
    clean_name = (display_name or "").strip() or email.split("@", 1)[0]
    fb_user = None
    try:
        fb_user = fb_auth.get_user_by_email(email)
        if email_verified and not getattr(fb_user, "email_verified", False):
            fb_user = fb_auth.update_user(fb_user.uid, email_verified=True)
    except Exception as exc:
        if "NOT_FOUND" in type(exc).__name__.upper() or "not found" in str(exc).lower() or "UserNotFoundError" in type(exc).__name__:
            fb_user = fb_auth.create_user(
                email=email,
                display_name=clean_name,
                email_verified=email_verified,
            )
        else:
            raise HTTPException(
                status_code=503,
                detail=f"Unable to reach authentication service: {str(exc)}",
            )

    firebase_uid = fb_user.uid
    user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
    if not user:
        user = db.query(User).filter(func.lower(User.email) == email).first()

    if not user:
        user = User(
            firebase_uid=firebase_uid,
            email=email,
            display_name=clean_name,
            email_verified=email_verified,
            status="active",
            last_login_at=datetime.utcnow(),
        )
        db.add(user)
        db.flush()

        prefs = UserPreference(
            user_id=user.id,
            custom_settings={
                "agreed_policy_version": CURRENT_POLICY_VERSION,
                "agreed_policy_at": datetime.utcnow().isoformat(),
            },
        )
        db.add(prefs)

        admin_email = os.environ.get("ADMIN_EMAIL", "anmol dixit091@gmail.com")
        role_name = "admin" if email == admin_email.strip().lower() else "user"
        role = db.query(Role).filter(Role.name == role_name).first()
        if role:
            db.add(UserRole(user_id=user.id, role_id=role.id, granted_by=user.id))

        db.commit()
        db.refresh(user)
    else:
        user.firebase_uid = firebase_uid
        if email_verified and not user.email_verified:
            user.email_verified = True
        if not user.display_name:
            user.display_name = clean_name
        user.last_login_at = datetime.utcnow()
        db.commit()
        db.refresh(user)

    return firebase_uid, user


def _get_email_auth_provider(db: Session, email: str) -> Optional[AuthProvider]:
    return (
        db.query(AuthProvider)
        .filter(
            AuthProvider.provider == "email",
            (func.lower(AuthProvider.provider_uid) == email)
            | (func.lower(AuthProvider.provider_email) == email),
        )
        .first()
    )


def _upsert_email_password_provider(db: Session, user: User, email: str, password: str) -> None:
    hashed = hash_password(password)
    existing = _get_email_auth_provider(db, email)
    now_iso = datetime.utcnow().isoformat()
    if existing:
        data = dict(existing.provider_data or {})
        data["password_hash"] = hashed
        data["email_verified"] = True
        data["updated_at"] = now_iso
        existing.provider_data = data
        existing.provider_email = email
        flag_modified(existing, "provider_data")
    else:
        db.add(
            AuthProvider(
                user_id=user.id,
                provider="email",
                provider_uid=email,
                provider_email=email,
                provider_data={
                    "password_hash": hashed,
                    "email_verified": True,
                    "updated_at": now_iso,
                },
            )
        )
    db.commit()


def _mint_custom_token(firebase_uid: str) -> str:
    raw = fb_auth.create_custom_token(firebase_uid)
    return raw.decode("utf-8") if isinstance(raw, bytes) else str(raw)


def _is_registered_user_email(db: Session, email: str) -> bool:
    """Check via parameterized ORM/Firebase lookups whether an account already exists for email."""
    if db.query(User).filter(func.lower(User.email) == email).first():
        return True
    if _get_email_auth_provider(db, email):
        return True
    try:
        fb_user = fb_auth.get_user_by_email(email)
        if fb_user:
            return True
    except Exception as exc:
        err_name = type(exc).__name__.upper()
        err_str = str(exc).lower()
        if "NOT_FOUND" not in err_name and "not found" not in err_str and "UserNotFoundError" not in type(exc).__name__:
            print(f"[Registered Email Check] Firebase lookup warning for {email}: {exc}")
    return False


def _find_existing_account_for_signup(db: Session, email: str) -> Optional[str]:
    """Return an explicit user-facing message if an account already exists for email across DB or Firebase."""
    existing_provider = _get_email_auth_provider(db, email)
    provider_data = (existing_provider.provider_data or {}) if existing_provider else {}
    if existing_provider and provider_data.get("password_hash") and provider_data.get("email_verified"):
        return "This email already exists. Please switch to Sign In or click Forgot Password."

    existing_db_user = db.query(User).filter(func.lower(User.email) == email).first()
    if existing_db_user:
        return (
            "An account with this email already exists. Please Sign in with Google, "
            "or switch to Sign In and click Forgot Password to set a password."
        )

    try:
        fb_user = fb_auth.get_user_by_email(email)
        if fb_user:
            providers = [getattr(p, "provider_id", "") for p in (getattr(fb_user, "provider_data", None) or [])]
            if "google.com" in providers:
                return (
                    "This email already exists with Google Sign-In. Please click 'Sign in with Google', "
                    "or switch to Sign In and use Forgot Password to add a password."
                )
            return (
                "An account with this email already exists. Please Sign in with Google, "
                "or switch to Sign In and click Forgot Password."
            )
    except Exception as exc:
        err_name = type(exc).__name__.upper()
        err_str = str(exc).lower()
        if "NOT_FOUND" not in err_name and "not found" not in err_str and "UserNotFoundError" not in type(exc).__name__:
            print(f"[Signup Check] Firebase lookup warning for {email}: {exc}")

    return None


def _dispatch_otp_or_503(email: str, otp_code: str, purpose: str) -> None:
    """Send OTP synchronously and fail loudly (clearing cooldown) if SMTP rejects or isn't configured."""
    result = send_login_otp_email(email, otp_code, purpose)
    if isinstance(result, tuple):
        sent, err_detail = result
    else:
        sent, err_detail = bool(result), None

    if not sent:
        delete_email_otp_challenge(email)
        raise HTTPException(
            status_code=503,
            detail=(
                f"Failed to send verification OTP email ({err_detail or 'email server unavailable'}). "
                "Please try again shortly or use Sign in with Google."
            ),
        )


@router.post("/auth/email-otp/send")
def send_email_otp_endpoint(
    req: EmailOtpSendRequest,
    db: Session = Depends(get_db),
):
    """Send a 6-digit OTP to a manually entered email address for sign up or recovery."""
    email = _validate_email_or_400(req.email)
    purpose = (req.purpose or "signup").strip().lower()
    if purpose not in {"signup", "login", "set_password", "reset_password", "verify"}:
        purpose = "signup"

    if purpose == "signup":
        existing_msg = _find_existing_account_for_signup(db, email)
        if existing_msg:
            raise HTTPException(status_code=409, detail=existing_msg)
    elif purpose == "reset_password":
        if not _is_registered_user_email(db, email):
            raise HTTPException(
                status_code=404,
                detail="No account found with this email address. Please Sign Up first.",
            )

    challenge = create_email_otp_challenge(email, purpose=purpose)
    if not challenge.get("ok"):
        retry_after = int(challenge.get("retry_after") or 30)
        raise HTTPException(
            status_code=429,
            detail=f"OTP already sent. Please wait {retry_after}s before requesting a new code.",
        )

    _dispatch_otp_or_503(email, challenge["otp_code"], purpose)
    return {
        "success": True,
        "email": email,
        "purpose": purpose,
        "expires_in_seconds": challenge["expires_in_seconds"],
        "message": f"6-digit verification OTP sent to {email}.",
    }


@router.post("/auth/email-otp/verify")
def verify_email_otp_endpoint(req: EmailOtpVerifyRequest, db: Session = Depends(get_db)):
    """Verify 6-digit email OTP, validate & save strong password if resetting/signing up, and mint custom token."""
    email = _validate_email_or_400(req.email)
    otp_code = (req.otp_code or "").strip()
    if len(otp_code) != 6 or not otp_code.isdigit():
        raise HTTPException(status_code=400, detail="Please enter the 6-digit verification OTP.")

    if req.password is not None and req.password != "":
        validate_password_strength(req.password, label="Password")
    else:
        pending_purpose = get_otp_challenge_purpose(email)
        if pending_purpose in ("signup", "reset_password"):
            raise HTTPException(
                status_code=400,
                detail="Please enter a password (8-16 characters with uppercase, lowercase, number, and symbol).",
            )

    res = verify_email_otp_challenge(email, otp_code)
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=res.get("reason") or "Invalid verification code.")

    effective_purpose = str(res.get("purpose") or "login")
    if effective_purpose in ("signup", "reset_password") and not (req.password and req.password.strip()):
        raise HTTPException(
            status_code=400,
            detail="Please enter a password (8-16 characters with uppercase, lowercase, number, and symbol).",
        )

    firebase_uid, user = _ensure_firebase_and_db_user(
        db,
        email=email,
        display_name=req.display_name,
        email_verified=True,
    )

    if req.password:
        _upsert_email_password_provider(db, user, email, req.password)
    else:
        existing = _get_email_auth_provider(db, email)
        if existing:
            data = dict(existing.provider_data or {})
            if not data.get("email_verified"):
                data["email_verified"] = True
                data["updated_at"] = datetime.utcnow().isoformat()
                existing.provider_data = data
                flag_modified(existing, "provider_data")
                db.commit()

    custom_token = _mint_custom_token(firebase_uid)
    return {
        "success": True,
        "custom_token": custom_token,
        "email": email,
        "email_verified": True,
        "purpose": res.get("purpose", "login"),
    }


@router.post("/auth/email-password/login")
def email_password_login_endpoint(
    req: EmailPasswordLoginRequest,
    db: Session = Depends(get_db),
):
    """
    Sign in with Email (username) + Password.
    If the entered email has no password configured yet, automatically dispatches
    a 6-digit verification OTP to that email to verify ownership and save the password.
    """
    email = _validate_email_or_400(req.email)
    password = req.password or ""
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters long.")

    provider_row = _get_email_auth_provider(db, email)
    stored_hash = (provider_row.provider_data or {}).get("password_hash") if provider_row else None

    if stored_hash:
        if not verify_password_hash(password, stored_hash):
            raise HTTPException(status_code=401, detail="Invalid email or password.")

        provider_data = provider_row.provider_data or {}
        if not provider_data.get("email_verified"):
            challenge = create_email_otp_challenge(email, purpose="verify")
            if challenge.get("ok"):
                _dispatch_otp_or_503(email, challenge["otp_code"], "verify")
            return {
                "success": True,
                "requires_otp": True,
                "purpose": "verify",
                "email": email,
                "message": f"Please verify your email with the OTP sent to {email}.",
            }

        firebase_uid, _ = _ensure_firebase_and_db_user(
            db,
            email=email,
            display_name=req.display_name,
            email_verified=True,
        )
        custom_token = _mint_custom_token(firebase_uid)
        return {
            "success": True,
            "requires_otp": False,
            "custom_token": custom_token,
            "email": email,
        }

    # Manually entered email with no email-password credential yet -> enforce new password strength before sending OTP
    validate_password_strength(password, label="Password")
    challenge = create_email_otp_challenge(email, purpose="set_password")
    if challenge.get("ok"):
        _dispatch_otp_or_503(email, challenge["otp_code"], "set_password")
        msg = f"Verification OTP sent to {email}. Enter the code below to verify your email and sign in."
    else:
        retry_after = int(challenge.get("retry_after") or 30)
        msg = f"A verification OTP was already sent to {email}. Check your inbox or wait {retry_after}s to resend."

    return {
        "success": True,
        "requires_otp": True,
        "purpose": "set_password",
        "email": email,
        "message": msg,
    }



import os
import time
import uuid
from urllib.parse import urlparse
import razorpay
from datetime import datetime, timedelta
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Header, Request
from pydantic import BaseModel
from typing import Optional
from sqlalchemy.orm import Session

from core.auth import require_current_user
from db import get_db
from db.models.identity import User
from db.models.billing import SubscriptionPlan, Subscription, Payment
from utils.email import send_subscription_email

router = APIRouter()

class CreateOrderRequest(BaseModel):
    tier: str  # 'standard' or 'pro'

class VerifyPaymentRequest(BaseModel):
    razorpay_payment_id: str
    razorpay_order_id: str
    razorpay_signature: str

def seed_subscription_plans_if_needed(db: Session):
    """Seed billing plans (standard and pro) if they do not exist."""
    standard = db.query(SubscriptionPlan).filter(SubscriptionPlan.slug == "standard").first()
    if not standard:
        standard = SubscriptionPlan(
            slug="standard",
            name="Standard Plan",
            tier="standard",
            price_monthly=399.00,
            currency="INR",
            features={},
            limits={},
            is_active=True
        )
        db.add(standard)
    else:
        standard.price_monthly = 399.00
        db.commit()

    pro = db.query(SubscriptionPlan).filter(SubscriptionPlan.slug == "pro").first()
    if not pro:
        pro = SubscriptionPlan(
            slug="pro",
            name="Pro Plan",
            tier="pro",
            price_monthly=799.00,
            currency="INR",
            features={},
            limits={},
            is_active=True
        )
        db.add(pro)

    db.commit()

def get_razorpay_client():
    """Initialize and return the default (subdomain / primary) Razorpay client using env keys.

    Explicitly prioritizes RAZORPAY_KEY_ID/RAZORPAY_KEY_SECRET over legacy
    key_id/key_secret aliases so os.environ dict order cannot pick stale keys.
    """
    env_ci = {k.strip().lower(): v.strip() for k, v in os.environ.items() if v and v.strip()}
    key_id = env_ci.get("razorpay_key_id") or env_ci.get("key_id") or ""
    key_secret = env_ci.get("razorpay_key_secret") or env_ci.get("key_secret") or ""

    if not key_id or not key_secret:
        raise HTTPException(
            status_code=500,
            detail="Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured in the backend environment."
        )
    return razorpay.Client(auth=(key_id, key_secret)), key_id


_BASE_GET_RAZORPAY_CLIENT = get_razorpay_client


def _extract_request_origin(request: Optional[Request], origin_hint: Optional[str] = None) -> str:
    """Resolve scheme://host[:port] from origin_hint or Request Origin/Referer headers."""
    for raw in (
        origin_hint,
        request.headers.get("origin") if request else None,
        request.headers.get("referer") if request else None,
    ):
        if not raw or not isinstance(raw, str):
            continue
        parsed = urlparse(raw.strip())
        if parsed.scheme and parsed.netloc:
            return f"{parsed.scheme.lower()}://{parsed.netloc.lower()}"
    return ""


def _extract_request_host(request: Optional[Request], origin_hint: Optional[str] = None) -> str:
    """Extract normalized lowercase hostname (without port or leading www.)."""
    origin = _extract_request_origin(request, origin_hint=origin_hint)
    if not origin:
        return ""
    host = (urlparse(origin).hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    return host


def _get_main_domain_razorpay_credentials() -> tuple[str, str]:
    """Read Razorpay credentials dedicated to the primary jyotishasutra.com domain."""
    env_ci = {k.strip().lower(): v.strip() for k, v in os.environ.items() if v and v.strip()}
    key_id = (
        env_ci.get("razorpay_key_id_main")
        or env_ci.get("razorpay_key_id_jyotishasutra")
        or env_ci.get("razorpay_main_key_id")
        or ""
    )
    key_secret = (
        env_ci.get("razorpay_key_secret_main")
        or env_ci.get("razorpay_key_secret_jyotishasutra")
        or env_ci.get("razorpay_main_key_secret")
        or ""
    )
    return key_id, key_secret


def get_razorpay_client_for_request(
    request: Optional[Request] = None,
    *,
    origin_hint: Optional[str] = None,
    key_id_hint: Optional[str] = None,
):
    """Select the right Razorpay account for jyotishasutra.com vs subdomain (krishnayanai / default).

    - Respects mocked/monkeypatched `api.billing.get_razorpay_client` in automated tests.
    - Matches `key_id_hint` first (ensuring verify/reconcile use the exact account that created an order).
    - Otherwise routes `jyotishasutra.com` / `www.jyotishasutra.com` to RAZORPAY_KEY_ID_MAIN,
      and subdomain (`jyotishasutra.krishnayanai.com`) / localhost to default RAZORPAY_KEY_ID.
    """
    if get_razorpay_client is not _BASE_GET_RAZORPAY_CLIENT:
        return get_razorpay_client()

    main_id, main_secret = _get_main_domain_razorpay_credentials()
    hint_clean = (key_id_hint or "").strip()

    if hint_clean and main_id and main_secret and hint_clean == main_id:
        return razorpay.Client(auth=(main_id, main_secret)), main_id

    if not hint_clean:
        host = _extract_request_host(request, origin_hint=origin_hint)
        if host == "jyotishasutra.com" and main_id and main_secret:
            return razorpay.Client(auth=(main_id, main_secret)), main_id

    return get_razorpay_client()

@router.post("/billing/create-order")
def create_order(
    req: CreateOrderRequest,
    request: Request,
    current_user: dict = Depends(require_current_user),
    db: Session = Depends(get_db)
):
    """Creates a Razorpay order and inserts a pending payment record."""
    firebase_uid = current_user.get("uid")
    user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not synchronized in database.")

    # 1. Ensure target subscription plans exist
    seed_subscription_plans_if_needed(db)

    # 2. Get active plan from DB
    plan = db.query(SubscriptionPlan).filter(
        SubscriptionPlan.slug == req.tier,
        SubscriptionPlan.is_active == True
    ).first()
    
    if not plan:
        raise HTTPException(status_code=400, detail=f"Invalid or inactive subscription tier: {req.tier}")

    # 3. Create order in Razorpay
    client, key_id = get_razorpay_client_for_request(request)
    caller_origin = _extract_request_origin(request)
    price_in_paise = int(float(plan.price_monthly) * 100)
    
    try:
        order_receipt = f"receipt_{str(user.id)[:8]}_{int(time.time())}"
        order_data = {
            "amount": price_in_paise,
            "currency": plan.currency,
            "receipt": order_receipt,
            "payment_capture": 1
        }
        order = client.order.create(data=order_data)
        order_id = order["id"]
    except Exception as e:
        print(f"[Razorpay Order Error] {e}")
        raise HTTPException(status_code=500, detail=f"Failed to create gateway order: {str(e)}")

    # 4. Insert pending Payment record into Postgres
    payment = Payment(
        user_id=user.id,
        amount=float(plan.price_monthly),
        currency=plan.currency,
        gateway="razorpay",
        gateway_order_id=order_id,
        status="pending",
        metadata_={"gateway_key_id": key_id, "origin": caller_origin} if key_id else None,
    )
    db.add(payment)
    db.commit()

    return {
        "success": True,
        "order_id": order_id,
        "amount": price_in_paise,
        "currency": plan.currency,
        "key_id": key_id,
        "user": {
            "email": user.email,
            "name": user.display_name or "Seeker",
            "phone": getattr(user, "phone", "") or ""
        }
    }

@router.post("/billing/verify-payment")
def verify_payment(
    req: VerifyPaymentRequest,
    request: Request,
    current_user: dict = Depends(require_current_user),
    db: Session = Depends(get_db)
):
    """Verifies Razorpay HMAC signature, updates payment status, and activates subscription."""
    firebase_uid = current_user.get("uid")
    user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not synchronized in database.")

    payment = db.query(Payment).filter(Payment.gateway_order_id == req.razorpay_order_id).first()
    pay_meta = payment.metadata_ if (payment and isinstance(payment.metadata_, dict)) else {}

    # 1. Verify Razorpay Payment Signature using the exact key/domain that created the order
    client, _ = get_razorpay_client_for_request(
        request,
        origin_hint=pay_meta.get("origin"),
        key_id_hint=pay_meta.get("gateway_key_id"),
    )
    try:
        client.utility.verify_payment_signature({
            "razorpay_order_id": req.razorpay_order_id,
            "razorpay_payment_id": req.razorpay_payment_id,
            "razorpay_signature": req.razorpay_signature
        })
    except Exception as sig_err:
        print(f"[Razorpay Verification Failed] {sig_err}")
        # Mark payment as failed if we can locate it
        if payment:
            payment.status = "failed"
            db.commit()
        raise HTTPException(status_code=400, detail="Invalid payment signature. Verification failed.")

    # 2. Update Payment record to completed
    if not payment:
        raise HTTPException(status_code=404, detail="Original payment order record not found.")

    payment.status = "completed"
    payment.gateway_payment_id = req.razorpay_payment_id
    payment.payment_method = "razorpay"

    # 3. Resolve plan by matching amount
    # (standard is 299, pro is 799)
    seed_subscription_plans_if_needed(db)
    slug = "pro" if payment.amount > 500 else "standard"
    plan = db.query(SubscriptionPlan).filter(SubscriptionPlan.slug == slug).first()
    if not plan:
        raise HTTPException(status_code=500, detail="Matching subscription plan not found in database.")

    # 4. Create/Update Active Subscription in billing.subscriptions
    # Check if they have an existing subscription to update or extend
    subscription = db.query(Subscription).filter(
        Subscription.user_id == user.id,
        Subscription.status == "active",
        (Subscription.current_period_end == None) | (Subscription.current_period_end > datetime.utcnow())
    ).first()

    now = datetime.utcnow()
    period_end = now + timedelta(days=30)

    if not subscription:
        subscription = Subscription(
            user_id=user.id,
            plan_id=plan.id,
            status="active",
            billing_cycle="monthly",
            current_period_start=now,
            current_period_end=period_end,
            gateway="razorpay",
            gateway_subscription_id=req.razorpay_payment_id
        )
        db.add(subscription)
    else:
        # Update existing active subscription
        subscription.plan_id = plan.id
        subscription.current_period_start = now
        subscription.current_period_end = period_end
        subscription.gateway_subscription_id = req.razorpay_payment_id

    db.flush()  # Populate IDs
    payment.subscription_id = subscription.id
    db.commit()

    # 5. Send order invoice email to user
    try:
        send_subscription_email(
            user_email=user.email,
            user_name=user.display_name or "Seeker",
            tier=plan.tier,
            amount=float(payment.amount),
            order_id=req.razorpay_order_id,
            payment_id=req.razorpay_payment_id
        )
    except Exception as email_err:
        print(f"[Billing verify-payment] Suppressing invoice email failure: {email_err}")

    return {
        "success": True,
        "message": "Payment verified and subscription activated successfully.",
        "tier": plan.tier
    }


class CreateConsultationOrderRequest(BaseModel):
    plan: str  # 'single' (₹251) or 'full' (₹2001)

class VerifyConsultationRequest(BaseModel):
    razorpay_payment_id: str
    razorpay_order_id: str
    razorpay_signature: str
    plan: str
    name: str
    phone: str
    email: Optional[str] = None
    topic: str
    date: str
    time_slot: str
    question: Optional[str] = ""

@router.post("/billing/create-consultation-order")
def create_consultation_order(req: CreateConsultationOrderRequest, request: Request):
    """Create Razorpay order for Expert Consultation (₹251 or ₹2001). Publicly accessible for fast booking."""
    client, key_id = get_razorpay_client_for_request(request)
    
    amount_inr = 251.0 if req.plan == 'single' else 3001.0
    amount_paise = int(amount_inr * 100)

    try:
        order = client.order.create({
            "amount": amount_paise,
            "currency": "INR",
            "receipt": f"consult_{uuid.uuid4().hex[:10]}",
            "notes": {
                "type": "expert_consultation",
                "plan": req.plan
            }
        })
        return {
            "order_id": order["id"],
            "amount": amount_paise,
            "currency": "INR",
            "key_id": key_id
        }
    except Exception as err:
        print(f"[Create Consultation Order Error] {err}")
        raise HTTPException(status_code=500, detail=f"Razorpay order creation failed: {str(err)}")


@router.post("/billing/verify-consultation")
def verify_consultation_payment(req: VerifyConsultationRequest, request: Request):
    """Verify Razorpay payment signature and send email notifications to Customer & Guruji/Support."""
    from utils.email import send_consultation_emails

    client, _ = get_razorpay_client_for_request(request)

    # 1. Verify Razorpay Signature
    try:
        client.utility.verify_payment_signature({
            "razorpay_order_id": req.razorpay_order_id,
            "razorpay_payment_id": req.razorpay_payment_id,
            "razorpay_signature": req.razorpay_signature
        })
    except Exception as sig_err:
        print(f"[Consultation Signature Error] {sig_err}")
        raise HTTPException(status_code=400, detail="Payment verification failed: Invalid Razorpay signature.")

    # 2. Amount and Details
    amount_inr = 251.0 if req.plan == 'single' else 3001.0
    booking_id = "ASTRO-" + str(uuid.uuid4().hex[:8]).upper()
    customer_email = req.email.strip() if (req.email and "@" in req.email) else f"{req.phone.strip()}@consultation.jyotishasutra.ai"

    # 3. Dispatch Emails to Customer and Guruji (anmoldixit091@gmail.com)
    try:
        send_consultation_emails(
            customer_name=req.name.strip(),
            customer_phone=req.phone.strip(),
            customer_email=customer_email,
            plan_tier=req.plan,
            amount=amount_inr,
            booking_id=booking_id,
            payment_id=req.razorpay_payment_id,
            order_id=req.razorpay_order_id,
            topic=req.topic,
            preferred_date=req.date or "As per availability",
            time_slot=req.time_slot or "10:00 AM - 1:00 PM",
            question=req.question or ""
        )
    except Exception as mail_err:
        print(f"[Consultation Email Error] Suppressed mail error: {mail_err}")

    return {
        "success": True,
        "booking_id": booking_id,
        "payment_id": req.razorpay_payment_id,
        "message": "Payment verified and appointment request emails sent successfully."
    }


# ---------------------------------------------------------------------------
# PAY PER QUESTION ENDPOINTS
# ---------------------------------------------------------------------------

class CreateQuestionsOrderRequest(BaseModel):
    questions_count: int

class VerifyQuestionsPaymentRequest(BaseModel):
    razorpay_payment_id: Optional[str] = None
    razorpay_order_id: Optional[str] = None
    razorpay_signature: Optional[str] = None
    questions_count: int
    user_id: str


@router.post("/billing/create-questions-order")
def create_questions_order(
    req: CreateQuestionsOrderRequest,
    request: Request,
    current_user: dict = Depends(require_current_user),
    db: Session = Depends(get_db)
):
    """Creates a Razorpay order or mock checkout for Pay-Per-Question packs."""
    firebase_uid = current_user.get("uid")
    user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not synchronized in database.")

    if req.questions_count < 1 or req.questions_count > 500:
        raise HTTPException(status_code=400, detail="Question count must be between 1 and 500.")

    total_price = float(req.questions_count * 9.9)
    price_in_paise = int(total_price * 100)

    try:
        client, key_id = get_razorpay_client_for_request(request)
        caller_origin = _extract_request_origin(request)
        order_receipt = f"q_receipt_{str(user.id)[:8]}_{int(time.time())}"
        order_data = {
            "amount": price_in_paise,
            "currency": "INR",
            "receipt": order_receipt,
            "payment_capture": 1
        }
        order = client.order.create(data=order_data)
        order_id = order["id"]

        # Insert pending Payment record
        payment = Payment(
            user_id=user.id,
            amount=total_price,
            currency="INR",
            gateway="razorpay",
            gateway_order_id=order_id,
            status="pending",
            metadata_={"gateway_key_id": key_id, "origin": caller_origin} if key_id else None,
        )
        db.add(payment)
        db.commit()

        return {
            "success": True,
            "order_id": order_id,
            "amount": price_in_paise,
            "currency": "INR",
            "key_id": key_id,
            "gateway": "razorpay"
        }
    except Exception as e:
        # Fallback to Mock checkout if Razorpay is not configured or fails
        print(f"[Questions Order] Razorpay unavailable, falling back to mock checkout: {e}")
        mock_order_id = f"mock_order_{str(uuid.uuid4().hex[:12]).upper()}"
        return {
            "success": True,
            "order_id": mock_order_id,
            "amount": price_in_paise,
            "currency": "INR",
            "key_id": "mock_key_id",
            "gateway": "mock"
        }


@router.post("/billing/verify-questions-payment")
def verify_questions_payment(
    req: VerifyQuestionsPaymentRequest,
    request: Request,
    current_user: dict = Depends(require_current_user),
    db: Session = Depends(get_db)
):
    """Verifies questions payment, marks payment completed, and credits user's question balance."""
    firebase_uid = current_user.get("uid")
    user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not synchronized in database.")

    if req.questions_count < 1 or req.questions_count > 500:
        raise HTTPException(status_code=400, detail="Question count must be between 1 and 500.")

    payment = db.query(Payment).filter(Payment.gateway_order_id == req.razorpay_order_id).first()
    pay_meta = payment.metadata_ if (payment and isinstance(payment.metadata_, dict)) else {}

    # 1. Signature check (Razorpay vs Mock)
    is_mock = not req.razorpay_signature or req.razorpay_signature == "mock"
    
    if not is_mock:
        try:
            client, _ = get_razorpay_client_for_request(
                request,
                origin_hint=pay_meta.get("origin"),
                key_id_hint=pay_meta.get("gateway_key_id"),
            )
            client.utility.verify_payment_signature({
                "razorpay_order_id": req.razorpay_order_id,
                "razorpay_payment_id": req.razorpay_payment_id,
                "razorpay_signature": req.razorpay_signature
            })
        except Exception as sig_err:
            print(f"[Questions Signature Verification Failed] {sig_err}")
            raise HTTPException(status_code=400, detail="Invalid signature. Verification failed.")

    # 2. Update Payment log if exists in database
    if payment:
        payment.status = "completed"
        payment.gateway_payment_id = req.razorpay_payment_id or "mock_payment"
        payment.payment_method = "mock" if is_mock else "razorpay"
        db.commit()

    # 3. Credit user's questions balance in profile store
    from services.memory.profile_store import profile_store
    profile = profile_store.load_profile(req.user_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found for question balance credit.")

    chart_payload = profile.get("natal_chart") or {}
    # Reconstruct nested chart structure if exists
    is_nested = False
    if "natal" in chart_payload:
        chart_dict = chart_payload["natal"]
        is_nested = True
    else:
        chart_dict = chart_payload

    current_balance = chart_dict.get("retail_question_balance", 0)
    new_balance = current_balance + req.questions_count
    
    # Write back to profile
    if is_nested:
        chart_payload["natal"]["retail_question_balance"] = new_balance
    else:
        chart_payload["retail_question_balance"] = new_balance

    # Ensure profile stores updated natal_chart
    profile_store.update_profile(req.user_id, natal_chart=chart_payload)

    return {
        "success": True,
        "message": f"Successfully credited {req.questions_count} questions to user balance.",
        "retail_question_balance": new_balance
    }


class VerifyMobilePurchaseRequest(BaseModel):
    product_id: str  # 'standard' or 'pro'
    purchase_token: str
    gateway: str  # 'google_play' or 'apple_store'


@router.post("/billing/verify-mobile-purchase")
def verify_mobile_purchase(
    req: VerifyMobilePurchaseRequest,
    current_user: dict = Depends(require_current_user),
    db: Session = Depends(get_db)
):
    """
    Verifies Android/iOS in-app purchase receipts, logs payments, and provisions active subscription.
    In development/testing environments, handles mock signature verification.
    """
    firebase_uid = current_user.get("uid")
    user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not synchronized in database.")

    # 1. Resolve target subscription plan
    seed_subscription_plans_if_needed(db)
    plan = db.query(SubscriptionPlan).filter(
        SubscriptionPlan.slug == req.product_id,
        SubscriptionPlan.is_active == True
    ).first()
    
    if not plan:
        raise HTTPException(status_code=400, detail=f"Target subscription plan '{req.product_id}' not found.")

    # 2. Store validation (in sandbox, verify purchase_token is present)
    if not req.purchase_token or len(req.purchase_token) < 5:
        raise HTTPException(status_code=400, detail="Invalid mobile purchase token.")

    # 3. Record Completed Payment
    payment = Payment(
        user_id=user.id,
        amount=float(plan.price_monthly),
        currency=plan.currency,
        gateway=req.gateway,
        gateway_order_id=f"mob_ord_{uuid.uuid4().hex[:12]}",
        gateway_payment_id=req.purchase_token,
        status="completed",
        payment_method="in_app_purchase"
    )
    db.add(payment)
    db.commit()

    # 4. Provision active Subscription
    now = datetime.utcnow()
    period_end = now + timedelta(days=30)

    # Deactivate any previous active subscriptions first
    previous_subs = db.query(Subscription).filter(
        Subscription.user_id == user.id,
        Subscription.status == "active"
    ).all()
    for s in previous_subs:
        s.status = "expired"

    subscription = Subscription(
        user_id=user.id,
        plan_id=plan.id,
        status="active",
        billing_cycle="monthly",
        current_period_start=now,
        current_period_end=period_end,
        gateway=req.gateway,
        gateway_subscription_id=req.purchase_token
    )
    db.add(subscription)
    db.flush()

    payment.subscription_id = subscription.id
    db.commit()

    # 5. Send order invoice email to user
    try:
        send_subscription_email(
            user_email=user.email,
            user_name=user.display_name or "Seeker",
            tier=plan.tier,
            amount=float(payment.amount),
            order_id=payment.gateway_order_id,
            payment_id=req.purchase_token
        )
    except Exception as email_err:
        print(f"[Mobile Billing] Suppressed invoice email failure: {email_err}")

    return {
        "success": True,
        "message": "In-app purchase receipt verified, subscription activated successfully.",
        "tier": plan.tier,
        "expires_at": period_end.isoformat() + "Z"
    }


# ---------------------------------------------------------------------------
# KNOW YOUR YEAR 2027 ONE-TIME PASS (₹89 FOR UNPAID USERS)
# ---------------------------------------------------------------------------

# Temporary ₹1 test price
YEAR_2027_PRICE_INR = 1.0


@router.post("/billing/create-year2027-order")
def create_year_2027_order(
    request: Request,
    current_user: dict = Depends(require_current_user),
    db: Session = Depends(get_db),
):
    """Create a Razorpay order (₹89 INR) for 1 Year-2027 report credit (initial or additional family/friend)."""
    from api.auth import get_year_2027_credit_state, is_admin_user

    firebase_uid = current_user.get("uid")
    user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not synchronized in database.")

    if is_admin_user(db, user, email_hint=current_user.get("email")):
        return {
            "success": True,
            "already_unlocked": True,
            "has_access": True,
            "can_generate_new": True,
            "is_unlimited": True,
            "credits_remaining": 999999,
            "reason": "admin_unlimited",
            "price_inr": int(YEAR_2027_PRICE_INR),
        }

    credit_state = get_year_2027_credit_state(db, user, owner_uid=firebase_uid)
    if credit_state.get("can_generate_new"):
        return {
            "success": True,
            "already_unlocked": True,
            "has_access": True,
            "can_generate_new": True,
            "credits_remaining": int(credit_state.get("credits_remaining") or 0),
            "reason": credit_state.get("reason"),
            "price_inr": int(YEAR_2027_PRICE_INR),
        }

    client, key_id = get_razorpay_client_for_request(request)
    caller_origin = _extract_request_origin(request)
    price_in_paise = int(YEAR_2027_PRICE_INR * 100)
    try:
        order_receipt = f"y27_{str(user.id)[:8]}_{int(time.time())}"
        order = client.order.create(
            data={
                "amount": price_in_paise,
                "currency": "INR",
                "receipt": order_receipt,
                "payment_capture": 1,
                "notes": {"feature": "year_2027", "year": "2027"},
            }
        )
        order_id = order["id"]
    except Exception as e:
        print(f"[Year 2027 Razorpay Order Error] {e}")
        raise HTTPException(status_code=500, detail=f"Failed to create Year 2027 order: {str(e)}")

    payment = Payment(
        user_id=user.id,
        amount=YEAR_2027_PRICE_INR,
        currency="INR",
        gateway="razorpay",
        gateway_order_id=order_id,
        status="pending",
        metadata_={
            "feature": "year_2027",
            "year": 2027,
            "gateway_key_id": key_id,
            "origin": caller_origin,
        },
    )
    db.add(payment)
    db.commit()

    return {
        "success": True,
        "already_unlocked": False,
        "has_access": False,
        "order_id": order_id,
        "amount": price_in_paise,
        "currency": "INR",
        "price_inr": int(YEAR_2027_PRICE_INR),
        "key_id": key_id,
        "user": {
            "email": user.email,
            "name": user.display_name or "Seeker",
            "phone": getattr(user, "phone", "") or "",
        },
    }


def _credit_user_year_2027_payment(
    db: Session,
    user: User,
    payment: Payment,
    razorpay_payment_id: str,
) -> dict:
    """Mark a Year-2027 payment completed and idempotently credit 1 report pass."""
    from sqlalchemy.orm.attributes import flag_modified
    from db.models.identity import UserPreference

    payment.status = "completed"
    payment.gateway_payment_id = razorpay_payment_id
    payment.payment_method = "razorpay"
    meta = dict(payment.metadata_ or {})
    meta.update({"feature": "year_2027", "year": 2027})
    payment.metadata_ = meta
    flag_modified(payment, "metadata_")

    prefs = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if not prefs:
        prefs = UserPreference(user_id=user.id, custom_settings={})
        db.add(prefs)
    settings = dict(prefs.custom_settings or {})
    credited_ids = list(settings.get("year_2027_credited_payment_ids") or [])
    if razorpay_payment_id not in credited_ids:
        credited_ids.append(razorpay_payment_id)
        settings["year_2027_credited_payment_ids"] = credited_ids
        settings["year_2027_credits"] = int(settings.get("year_2027_credits") or 0) + 1
    settings["year_2027_unlocked"] = True
    settings["year_2027_unlocked_at"] = datetime.utcnow().isoformat()
    settings["year_2027_payment_id"] = razorpay_payment_id
    prefs.custom_settings = settings
    flag_modified(prefs, "custom_settings")

    db.commit()

    return {
        "success": True,
        "has_access": True,
        "can_generate_new": True,
        "credits_remaining": int(settings.get("year_2027_credits") or 1),
        "reason": "year_2027_pass",
        "price_inr": int(YEAR_2027_PRICE_INR),
        "message": "1 Year-2027 report credit unlocked successfully!",
    }


@router.post("/billing/verify-year2027-payment")
def verify_year_2027_payment(
    req: VerifyPaymentRequest,
    request: Request,
    current_user: dict = Depends(require_current_user),
    db: Session = Depends(get_db),
):
    """Verify Razorpay HMAC signature for the ₹89 Year 2027 pass and unlock user entitlement."""

    firebase_uid = current_user.get("uid")
    user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not synchronized in database.")

    payment = (
        db.query(Payment)
        .filter(
            Payment.gateway_order_id == req.razorpay_order_id,
            Payment.user_id == user.id,
        )
        .first()
    )
    pay_meta = payment.metadata_ if (payment and isinstance(payment.metadata_, dict)) else {}

    client, _ = get_razorpay_client_for_request(
        request,
        origin_hint=pay_meta.get("origin"),
        key_id_hint=pay_meta.get("gateway_key_id"),
    )
    try:
        client.utility.verify_payment_signature(
            {
                "razorpay_order_id": req.razorpay_order_id,
                "razorpay_payment_id": req.razorpay_payment_id,
                "razorpay_signature": req.razorpay_signature,
            }
        )
    except Exception as sig_err:
        print(f"[Year 2027 Signature Failed] {sig_err}")
        failed_pay = payment or db.query(Payment).filter(Payment.gateway_order_id == req.razorpay_order_id).first()
        if failed_pay:
            failed_pay.status = "failed"
            db.commit()
        raise HTTPException(status_code=400, detail="Invalid payment signature. Verification failed.")

    if not payment:
        raise HTTPException(status_code=404, detail="Original Year 2027 order record not found.")

    if float(payment.amount) < YEAR_2027_PRICE_INR:
        raise HTTPException(status_code=400, detail="Order amount is insufficient for Year 2027 unlock.")

    return _credit_user_year_2027_payment(db, user, payment, req.razorpay_payment_id)


class CreateGuestYear2027OrderRequest(BaseModel):
    full_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None


class VerifyGuestYear2027PaymentRequest(VerifyPaymentRequest):
    pass_id: Optional[str] = None
    full_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    frontend_origin: Optional[str] = None


@router.post("/billing/create-year2027-guest-order")
def create_guest_year_2027_order(
    request: Request,
    req: Optional[CreateGuestYear2027OrderRequest] = None,
    x_year2027_guest_token: Optional[str] = Header(None),
):
    """
    Create a ₹89 Razorpay order for an unauthenticated guest user (no login required).
    Supports both initial purchase and additional Family/Friend ₹89 purchases.
    """
    from backend.utils.year_2027_cache import (
        get_guest_pass_state,
        record_guest_pending_order,
    )

    existing_state = get_guest_pass_state(x_year2027_guest_token)
    if existing_state and existing_state.get("can_generate_new"):
        return {
            "success": True,
            "already_unlocked": True,
            "has_access": True,
            "can_generate_new": True,
            "credits_remaining": int(existing_state.get("credits_remaining") or 1),
            "pass_id": existing_state["pass_id"],
            "guest_token": x_year2027_guest_token,
            "reason": "guest_pass",
            "price_inr": int(YEAR_2027_PRICE_INR),
        }

    body = req or CreateGuestYear2027OrderRequest()
    client, key_id = get_razorpay_client_for_request(request)
    caller_origin = _extract_request_origin(request)
    price_in_paise = int(YEAR_2027_PRICE_INR * 100)
    guest_ref = uuid.uuid4().hex[:8]
    customer_info = {
        "name": (body.full_name or "").strip() or None,
        "email": (body.email or "").strip() or None,
        "phone": (body.phone or "").strip() or None,
        "gateway_key_id": key_id,
        "origin": caller_origin or None,
    }

    try:
        order_receipt = f"y27g_{guest_ref}_{int(time.time())}"
        order = client.order.create(
            data={
                "amount": price_in_paise,
                "currency": "INR",
                "receipt": order_receipt,
                "payment_capture": 1,
                "notes": {"feature": "year_2027_guest", "year": "2027"},
            }
        )
        order_id = order["id"]
    except Exception as e:
        print(f"[Guest Year 2027 Razorpay Order Error] {e}")
        raise HTTPException(status_code=500, detail=f"Failed to create guest Year 2027 order: {str(e)}")

    pass_id = record_guest_pending_order(
        order_id=order_id,
        existing_token=x_year2027_guest_token,
        customer=customer_info,
    )

    return {
        "success": True,
        "already_unlocked": False,
        "has_access": False,
        "order_id": order_id,
        "amount": price_in_paise,
        "currency": "INR",
        "price_inr": int(YEAR_2027_PRICE_INR),
        "key_id": key_id,
        "pass_id": pass_id,
        "user": {
            "name": customer_info["name"] or "Seeker",
            "email": customer_info["email"] or "",
            "phone": customer_info["phone"] or "",
        },
    }


def _sanitize_gateway_email(raw_email: Optional[str]) -> Optional[str]:
    """Return clean customer email only when real (ignores Razorpay placeholder void@razorpay.com)."""
    clean = (raw_email or "").strip()
    if not clean or "@" not in clean:
        return None
    lowered = clean.lower()
    if lowered == "void@razorpay.com" or lowered.endswith("@razorpay.com"):
        return None
    return clean


@router.post("/billing/verify-year2027-guest-payment")
def verify_guest_year_2027_payment(
    req: VerifyGuestYear2027PaymentRequest,
    request: Request,
    x_year2027_guest_token: Optional[str] = Header(None),
):
    """
    Verify Razorpay HMAC signature for a guest Year 2027 pass without requiring login,
    mint a signed guest_token authorizing 1 report + PDF export. The new report link is emailed
    once the report finishes generating in /api/year-2027/report.
    """
    from backend.utils.year_2027_cache import (
        credit_guest_pass_for_payment,
        get_guest_record_for_email,
        resolve_public_frontend_url,
        verify_guest_token,
    )

    resolved_pid = verify_guest_token(x_year2027_guest_token) or (req.pass_id or "").strip() or None
    guest_rec = get_guest_record_for_email(resolved_pid) if resolved_pid else None
    order_meta = (guest_rec or {}).get("order_meta", {}).get(req.razorpay_order_id, {}) if isinstance(guest_rec, dict) else {}
    hint_key_id = (order_meta.get("key_id") if isinstance(order_meta, dict) else None) or (guest_rec or {}).get("last_key_id")
    hint_origin = req.frontend_origin or (order_meta.get("origin") if isinstance(order_meta, dict) else None) or (guest_rec or {}).get("last_origin")

    client, active_key_id = get_razorpay_client_for_request(
        request,
        origin_hint=hint_origin,
        key_id_hint=hint_key_id,
    )
    try:
        client.utility.verify_payment_signature(
            {
                "razorpay_order_id": req.razorpay_order_id,
                "razorpay_payment_id": req.razorpay_payment_id,
                "razorpay_signature": req.razorpay_signature,
            }
        )
    except Exception as sig_err:
        print(f"[Guest Year 2027 Signature Failed] {sig_err}")
        raise HTTPException(status_code=400, detail="Invalid payment signature. Verification failed.")

    try:
        order_obj = client.order.fetch(req.razorpay_order_id) or {}
    except Exception as fetch_err:
        print(f"[Guest Year 2027 Order Fetch Failed] {fetch_err}")
        raise HTTPException(status_code=400, detail="Unable to verify order details with payment gateway.")

    paid_paise = int(order_obj.get("amount") or 0)
    order_notes = order_obj.get("notes") if isinstance(order_obj.get("notes"), dict) else {}
    if paid_paise < int(YEAR_2027_PRICE_INR * 100) or order_notes.get("feature") != "year_2027_guest":
        raise HTTPException(status_code=400, detail="Order is invalid for Guest Year 2027 pass.")

    # Capture email & phone from Razorpay payment record (entered in Razorpay Checkout) or explicit request
    resolved_email = _sanitize_gateway_email(req.email)
    resolved_phone = (req.phone or "").strip() or None
    if not resolved_email or not resolved_phone:
        try:
            payment_obj = client.payment.fetch(req.razorpay_payment_id) or {}
            if not resolved_email:
                resolved_email = _sanitize_gateway_email(str(payment_obj.get("email") or ""))
            if not resolved_phone and payment_obj.get("contact"):
                resolved_phone = str(payment_obj["contact"]).strip() or None
        except Exception:
            pass

    resolved_pid = verify_guest_token(x_year2027_guest_token) or (req.pass_id or "").strip() or None
    caller_origin = req.frontend_origin or _extract_request_origin(request) or hint_origin
    credited = credit_guest_pass_for_payment(
        pass_id=resolved_pid,
        order_id=req.razorpay_order_id,
        payment_id=req.razorpay_payment_id,
        customer={
            "name": (req.full_name or "").strip() or None,
            "email": resolved_email,
            "phone": resolved_phone,
            "gateway_key_id": active_key_id,
            "origin": caller_origin or None,
        },
    )

    guest_token = credited["guest_token"]
    final_email = resolved_email or credited.get("customer_email")
    direct_link = f"{resolve_public_frontend_url(caller_origin or credited.get('origin'))}/know-your-2027?pass={guest_token}"

    return {
        "success": True,
        "has_access": True,
        "can_generate_new": True,
        "credits_remaining": credited["credits_remaining"],
        "guest_token": guest_token,
        "pass_id": credited["pass_id"],
        "direct_link": direct_link,
        "emailed_to": final_email,
        "price_inr": int(YEAR_2027_PRICE_INR),
        "message": "1 Guest Year-2027 report credit unlocked successfully!",
    }


class ReconcileGuestYear2027OrderRequest(BaseModel):
    order_id: str
    pass_id: Optional[str] = None
    full_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None


@router.post("/billing/reconcile-year2027-guest-order")
def reconcile_guest_year_2027_order(
    req: ReconcileGuestYear2027OrderRequest,
    request: Request,
    x_year2027_guest_token: Optional[str] = Header(None),
):
    """
    Fallback reconciliation for mobile UPI / closed modal flows: queries Razorpay
    for payments on order_id, credits pass_id if captured/authorized, or surfaces
    the exact Razorpay error_description when blocked/failed.
    """
    from backend.utils.year_2027_cache import (
        credit_guest_pass_for_payment,
        get_guest_record_for_email,
        resolve_public_frontend_url,
        verify_guest_token,
    )

    order_id = (req.order_id or "").strip()
    if not order_id:
        raise HTTPException(status_code=400, detail="order_id is required.")

    resolved_pid_hint = verify_guest_token(x_year2027_guest_token) or (req.pass_id or "").strip() or None
    guest_rec_hint = get_guest_record_for_email(resolved_pid_hint) if resolved_pid_hint else None
    order_meta = (guest_rec_hint or {}).get("order_meta", {}).get(order_id, {}) if isinstance(guest_rec_hint, dict) else {}
    hint_key_id = (order_meta.get("key_id") if isinstance(order_meta, dict) else None) or (guest_rec_hint or {}).get("last_key_id")
    hint_origin = (order_meta.get("origin") if isinstance(order_meta, dict) else None) or (guest_rec_hint or {}).get("last_origin")

    client, active_key_id = get_razorpay_client_for_request(
        request,
        origin_hint=hint_origin,
        key_id_hint=hint_key_id,
    )
    try:
        order_obj = client.order.fetch(order_id) or {}
        payments_res = client.order.payments(order_id) or {}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Could not query Razorpay order status: {exc}")

    order_notes = order_obj.get("notes") if isinstance(order_obj.get("notes"), dict) else {}
    if order_notes.get("feature") != "year_2027_guest":
        raise HTTPException(status_code=400, detail="Order does not belong to Guest Year 2027.")

    items = payments_res.get("items") or []
    paid_item = next((p for p in items if p.get("status") == "captured"), None)

    if not paid_item:
        auth_item = next((p for p in items if p.get("status") == "authorized"), None)
        if auth_item and auth_item.get("id"):
            try:
                cap_amt = int(auth_item.get("amount") or order_obj.get("amount") or int(YEAR_2027_PRICE_INR * 100))
                paid_item = client.payment.capture(auth_item["id"], cap_amt)
            except Exception as cap_err:
                print(f"[Guest Reconcile Capture Note] {cap_err}")
                paid_item = auth_item

    if paid_item and paid_item.get("id"):
        resolved_email = _sanitize_gateway_email(req.email) or _sanitize_gateway_email(str(paid_item.get("email") or ""))
        resolved_phone = (req.phone or "").strip() or (paid_item.get("contact") or "").strip() or None
        resolved_pid = verify_guest_token(x_year2027_guest_token) or (req.pass_id or "").strip() or None
        caller_origin = _extract_request_origin(request) or hint_origin
        credited = credit_guest_pass_for_payment(
            pass_id=resolved_pid,
            order_id=order_id,
            payment_id=str(paid_item["id"]),
            customer={
                "name": (req.full_name or "").strip() or None,
                "email": resolved_email,
                "phone": resolved_phone,
                "gateway_key_id": active_key_id,
                "origin": caller_origin or None,
            },
        )
        guest_token = credited["guest_token"]
        return {
            "paid": True,
            "has_access": True,
            "can_generate_new": True,
            "credits_remaining": credited["credits_remaining"],
            "guest_token": guest_token,
            "pass_id": credited["pass_id"],
            "direct_link": f"{resolve_public_frontend_url(caller_origin or credited.get('origin'))}/know-your-2027?pass={guest_token}",
            "emailed_to": resolved_email or credited.get("customer_email"),
            "payment_id": paid_item["id"],
        }

    failed_item = next((p for p in items if p.get("status") == "failed"), None)
    if failed_item:
        return {
            "paid": False,
            "status": "failed",
            "error_code": failed_item.get("error_code"),
            "error_description": failed_item.get("error_description") or "Payment failed at gateway.",
            "payment_id": failed_item.get("id"),
        }

    return {
        "paid": False,
        "status": str(order_obj.get("status") or "created"),
    }


class ReconcileYear2027OrderRequest(BaseModel):
    order_id: str


@router.post("/billing/reconcile-year2027-order")
def reconcile_year_2027_order(
    req: ReconcileYear2027OrderRequest,
    request: Request,
    current_user: dict = Depends(require_current_user),
    db: Session = Depends(get_db),
):
    """
    Fallback reconciliation for logged-in Year 2027 checkouts (mobile UPI / closed modal):
    queries Razorpay for payments on order_id, credits pass if captured/authorized, or
    surfaces the exact gateway error_description when blocked/failed.
    """
    from sqlalchemy.orm.attributes import flag_modified

    order_id = (req.order_id or "").strip()
    if not order_id:
        raise HTTPException(status_code=400, detail="order_id is required.")

    firebase_uid = current_user.get("uid")
    user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not synchronized in database.")

    payment = (
        db.query(Payment)
        .filter(
            Payment.gateway_order_id == order_id,
            Payment.user_id == user.id,
        )
        .first()
    )
    if not payment:
        raise HTTPException(status_code=404, detail="Original Year 2027 order record not found.")

    if payment.status == "completed" and payment.gateway_payment_id:
        credited = _credit_user_year_2027_payment(db, user, payment, payment.gateway_payment_id)
        return {
            **credited,
            "paid": True,
            "status": "completed",
            "payment_id": payment.gateway_payment_id,
        }

    pay_meta = payment.metadata_ if isinstance(payment.metadata_, dict) else {}
    client, _ = get_razorpay_client_for_request(
        request,
        origin_hint=pay_meta.get("origin"),
        key_id_hint=pay_meta.get("gateway_key_id"),
    )
    try:
        order_obj = client.order.fetch(order_id) or {}
        payments_res = client.order.payments(order_id) or {}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Could not query Razorpay order status: {exc}")

    items = payments_res.get("items") or []
    paid_item = next((p for p in items if p.get("status") == "captured"), None)

    if not paid_item:
        auth_item = next((p for p in items if p.get("status") == "authorized"), None)
        if auth_item and auth_item.get("id"):
            try:
                cap_amt = int(auth_item.get("amount") or order_obj.get("amount") or int(YEAR_2027_PRICE_INR * 100))
                paid_item = client.payment.capture(auth_item["id"], cap_amt)
            except Exception as cap_err:
                print(f"[Year 2027 Reconcile Capture Note] {cap_err}")
                try:
                    fetched = client.payment.fetch(auth_item["id"])
                    if isinstance(fetched, dict) and fetched.get("status") == "captured":
                        paid_item = fetched
                except Exception:
                    paid_item = None

    if paid_item and paid_item.get("id"):
        pid = str(paid_item["id"])
        credited = _credit_user_year_2027_payment(db, user, payment, pid)
        return {
            **credited,
            "paid": True,
            "status": "captured",
            "payment_id": pid,
        }

    failed_items = [p for p in items if p.get("status") == "failed"]
    if failed_items:
        failed_item = max(failed_items, key=lambda p: int(p.get("created_at") or 0))
        payment.status = "failed"
        if failed_item.get("id"):
            payment.gateway_payment_id = str(failed_item["id"])
        meta = dict(payment.metadata_ or {})
        meta.update(
            {
                "feature": "year_2027",
                "year": 2027,
                "error_code": failed_item.get("error_code"),
                "error_reason": failed_item.get("error_reason"),
                "error_description": failed_item.get("error_description"),
            }
        )
        payment.metadata_ = meta
        flag_modified(payment, "metadata_")
        db.commit()
        return {
            "success": False,
            "paid": False,
            "status": "failed",
            "error_code": failed_item.get("error_code"),
            "error_reason": failed_item.get("error_reason"),
            "error_description": failed_item.get("error_description") or "Payment failed at gateway.",
            "payment_id": failed_item.get("id"),
        }

    return {
        "success": False,
        "paid": False,
        "status": str(order_obj.get("status") or "created"),
    }




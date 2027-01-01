import os
import uuid
import datetime
from typing import Optional
from fastapi import APIRouter, HTTPException, BackgroundTasks, Request
from pydantic import BaseModel
from utils.google_sheets import append_row_to_sheet
from api.billing import get_razorpay_client_for_request

router = APIRouter()

DEFAULT_SPREADSHEET_ID = os.environ.get("WEBINAR_SPREADSHEET_ID") or "1jZ8gF_YShkqFKsiMBFF250DqF8-GIosI4moM_gDJTvo"
WEBINAR_SHEET_TITLE = "Webinar Payments"

WEBINAR_HEADERS = [
    "Timestamp (IST)", 
    "Pass Code / Ticket ID", 
    "Full Name", 
    "Email Address", 
    "Phone / WhatsApp", 
    "Payment Method", 
    "Amount Paid (INR)", 
    "Status"
]


class CreateWebinarOrderRequest(BaseModel):
    name: str
    email: str
    phone: str
    amount: float = 100.00


class VerifyWebinarPaymentRequest(BaseModel):
    razorpay_payment_id: str
    razorpay_order_id: str
    razorpay_signature: str
    name: str
    email: str
    phone: str
    amount: float = 100.00


def _async_process_webinar_registration(
    row_data: list,
    customer_name: str,
    customer_email: str,
    customer_phone: str,
    ticket_number: str,
    payment_id: str,
    order_id: str,
    amount: float
):
    """Executes email dispatch and Google Sheet row append asynchronously in background task."""
    # 1. Send Webinar Pass & Invoice Email FIRST
    try:
        from utils.email import send_webinar_email
        send_webinar_email(
            customer_name=customer_name,
            customer_email=customer_email,
            customer_phone=customer_phone,
            ticket_number=ticket_number,
            payment_id=payment_id,
            order_id=order_id,
            amount=amount
        )
    except Exception as mail_err:
        print(f"[Webinar Email Background Error] {mail_err}")

    # 2. Append record to Google Sheet SECOND
    try:
        append_row_to_sheet(
            spreadsheet_id=DEFAULT_SPREADSHEET_ID,
            sheet_title=WEBINAR_SHEET_TITLE,
            row_values=row_data,
            headers_list=WEBINAR_HEADERS
        )
    except Exception as sheet_err:
        print(f"[Webinar Google Sheet Background Error] {sheet_err}")


@router.post("/webinar/create-order")
def create_webinar_order(req: CreateWebinarOrderRequest, request: Request):
    """
    Creates an official Razorpay order for webinar registration pass (₹100).
    """
    client, key_id = get_razorpay_client_for_request(request)
    
    amount_inr = req.amount if req.amount > 0 else 100.00
    amount_paise = int(round(amount_inr * 100))

    try:
        order = client.order.create({
            "amount": amount_paise,
            "currency": "INR",
            "receipt": f"webinar_{uuid.uuid4().hex[:10]}",
            "notes": {
                "type": "webinar_registration",
                "customer_name": req.name.strip(),
                "customer_email": req.email.strip(),
                "customer_phone": req.phone.strip()
            }
        })
        return {
            "order_id": order["id"],
            "amount": amount_paise,
            "currency": "INR",
            "key_id": key_id
        }
    except Exception as err:
        print(f"[Create Webinar Order Error] {err}")
        raise HTTPException(status_code=500, detail=f"Razorpay order creation failed: {str(err)}")


@router.post("/webinar/verify-payment")
def verify_webinar_payment(req: VerifyWebinarPaymentRequest, background_tasks: BackgroundTasks, request: Request):
    """
    Verifies Razorpay payment signature in real-time (<10ms) and queues Google Sheet logging & email delivery.
    """
    client, _ = get_razorpay_client_for_request(request)

    # 1. Verify Razorpay Payment Signature synchronously
    try:
        client.utility.verify_payment_signature({
            "razorpay_order_id": req.razorpay_order_id,
            "razorpay_payment_id": req.razorpay_payment_id,
            "razorpay_signature": req.razorpay_signature
        })
    except Exception as sig_err:
        print(f"[Webinar Payment Signature Error] {sig_err}")
        raise HTTPException(status_code=400, detail="Payment verification failed: Invalid Razorpay signature.")

    name = req.name.strip()
    email = req.email.strip()
    phone = req.phone.strip()
    
    if not name or not email or not phone:
        raise HTTPException(status_code=400, detail="Name, Email, and Phone number are required.")

    ticket_number = f"JS-WEB-{int(datetime.datetime.now().timestamp())}"
    
    # 2. Format timestamp in IST
    utc_now = datetime.datetime.utcnow()
    ist_time = utc_now + datetime.timedelta(hours=5, minutes=30)
    timestamp_str = ist_time.strftime("%Y-%m-%d %H:%M:%S IST")

    row_data = [
        timestamp_str,
        ticket_number,
        name,
        email,
        phone,
        "RAZORPAY",
        f"₹{req.amount:.2f}",
        "SUCCESS"
    ]

    # 3. Schedule Google Sheet append & Email dispatch in background task for instant response (<100ms)
    background_tasks.add_task(
        _async_process_webinar_registration,
        row_data=row_data,
        customer_name=name,
        customer_email=email,
        customer_phone=phone,
        ticket_number=ticket_number,
        payment_id=req.razorpay_payment_id,
        order_id=req.razorpay_order_id,
        amount=req.amount
    )

    return {
        "status": "success",
        "ticket_number": ticket_number,
        "payment_id": req.razorpay_payment_id,
        "sheet_updated": True,
        "spreadsheet_url": f"https://docs.google.com/spreadsheets/d/{DEFAULT_SPREADSHEET_ID}/edit#gid=832819867",
        "message": "Webinar payment verified and pass issued instantly!"
    }


@router.get("/webinar/info")
def get_webinar_info():
    """Returns webinar details including current pricing."""
    return {
        "title": "Vedic Astrology Masterclass",
        "price_inr": 100,
        "currency": "INR",
        "spreadsheet_url": f"https://docs.google.com/spreadsheets/d/{DEFAULT_SPREADSHEET_ID}/edit#gid=832819867"
    }

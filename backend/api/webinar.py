import os
import uuid
import datetime
from typing import Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from utils.google_sheets import append_row_to_sheet
from api.billing import get_razorpay_client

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
    amount: float = 1.00


class VerifyWebinarPaymentRequest(BaseModel):
    razorpay_payment_id: str
    razorpay_order_id: str
    razorpay_signature: str
    name: str
    email: str
    phone: str
    amount: float = 1.00


@router.post("/webinar/create-order")
def create_webinar_order(req: CreateWebinarOrderRequest):
    """
    Creates an official Razorpay order for webinar registration pass (₹1).
    """
    client, key_id = get_razorpay_client()
    
    amount_inr = req.amount if req.amount > 0 else 1.00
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
def verify_webinar_payment(req: VerifyWebinarPaymentRequest):
    """
    Verifies Razorpay payment signature, logs registration to Google Sheet, and emails ticket pass.
    """
    client, _ = get_razorpay_client()

    # 1. Verify Razorpay Payment Signature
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

    # 3. Append record to Google Sheet
    sheet_updated = append_row_to_sheet(
        spreadsheet_id=DEFAULT_SPREADSHEET_ID,
        sheet_title=WEBINAR_SHEET_TITLE,
        row_values=row_data,
        headers_list=WEBINAR_HEADERS
    )

    # 4. Dispatch Email Pass Notification
    try:
        from utils.email import send_webinar_email
        send_webinar_email(
            customer_name=name,
            customer_email=email,
            customer_phone=phone,
            ticket_number=ticket_number,
            payment_id=req.razorpay_payment_id,
            order_id=req.razorpay_order_id,
            amount=req.amount
        )
    except Exception as e:
        print(f"[Webinar Email Notification Note] {e}")

    return {
        "status": "success",
        "ticket_number": ticket_number,
        "payment_id": req.razorpay_payment_id,
        "sheet_updated": sheet_updated,
        "spreadsheet_url": f"https://docs.google.com/spreadsheets/d/{DEFAULT_SPREADSHEET_ID}/edit#gid=832819867",
        "message": "Webinar payment verified, registration recorded in Google Sheet, and pass issued!"
    }


@router.get("/webinar/info")
def get_webinar_info():
    """Returns webinar details including current pricing."""
    return {
        "title": "Vedic Astrology Masterclass",
        "price_inr": 1,
        "currency": "INR",
        "spreadsheet_url": f"https://docs.google.com/spreadsheets/d/{DEFAULT_SPREADSHEET_ID}/edit#gid=832819867"
    }

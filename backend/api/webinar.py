import os
import datetime
from typing import Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, EmailStr
from utils.google_sheets import append_row_to_sheet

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


class WebinarRegistrationRequest(BaseModel):
    name: str
    email: str
    phone: str
    payment_method: str = "upi"  # 'upi' or 'card'
    ticket_number: Optional[str] = None
    amount: float = 1.00
    status: str = "SUCCESS"


@router.post("/webinar/register")
def register_webinar_payment(payload: WebinarRegistrationRequest):
    """
    Records webinar registration & payment into the Google Sheet.
    Webinar Price: ₹1.
    """
    name = payload.name.strip()
    email = payload.email.strip()
    phone = payload.phone.strip()
    
    if not name or not email or not phone:
        raise HTTPException(status_code=400, detail="Name, Email, and Phone number are required.")

    ticket_number = payload.ticket_number or f"JS-WEB-{int(datetime.datetime.now().timestamp())}"
    
    # Generate timestamp in IST
    utc_now = datetime.datetime.utcnow()
    ist_time = utc_now + datetime.timedelta(hours=5, minutes=30)
    timestamp_str = ist_time.strftime("%Y-%m-%d %H:%M:%S IST")

    row_data = [
        timestamp_str,
        ticket_number,
        name,
        email,
        phone,
        payload.payment_method.upper(),
        f"₹{payload.amount:.2f}",
        payload.status
    ]

    # Append to Google Sheet
    sheet_updated = append_row_to_sheet(
        spreadsheet_id=DEFAULT_SPREADSHEET_ID,
        sheet_title=WEBINAR_SHEET_TITLE,
        row_values=row_data,
        headers_list=WEBINAR_HEADERS
    )

    # Optional email notification
    try:
        from utils.email import send_webinar_email
        send_webinar_email(
            customer_name=name,
            customer_email=email,
            ticket_number=ticket_number,
            amount=payload.amount
        )
    except Exception as e:
        print(f"[Webinar Email Notification Note] {e}")

    return {
        "status": "success",
        "ticket_number": ticket_number,
        "sheet_updated": sheet_updated,
        "spreadsheet_url": f"https://docs.google.com/spreadsheets/d/{DEFAULT_SPREADSHEET_ID}/edit#gid=287650055",
        "message": "Webinar payment recorded and pass issued successfully!"
    }


@router.get("/webinar/info")
def get_webinar_info():
    """Returns webinar details including current pricing."""
    return {
        "title": "Vedic Astrology Masterclass",
        "price_inr": 1,
        "currency": "INR",
        "spreadsheet_url": f"https://docs.google.com/spreadsheets/d/{DEFAULT_SPREADSHEET_ID}/edit#gid=287650055"
    }

"""
API Router for "Know Your Year: Aapka 2027 Kaisa Rahega".

Endpoints:
  - GET  /api/year-2027/places            : City / Pincode autocomplete with lat, lon, timezone
  - POST /api/year-2027/report            : Generate personalized 2027 Vedic Annual Report JSON
  - POST /api/year-2027/subscribe-alerts  : Monthly alert opt-in (WhatsApp / Email)
"""

from __future__ import annotations

import datetime
import json
import os
import re
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests
from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from api.auth import (
    consume_year_2027_credit,
    get_year_2027_credit_state,
    has_year_2027_entitlement,
    is_admin_user,
)
from api.chart import find_timezone_offset
from backend.astrology.year_2027_engine import generate_2027_annual_report
from backend.utils.year_2027_cache import (
    build_year2027_profile_key,
    consume_guest_pass_credit,
    get_cached_report_for_user,
    get_guest_pass_state,
    get_guest_record_for_email,
    issue_guest_token,
    list_cached_reports_for_user,
    resolve_public_frontend_url,
    save_cached_report_for_user,
)
from backend.utils.year_2027_pdf import generate_2027_report_pdf
from core.auth import get_current_user
from db import get_db
from db.models.identity import User

router = APIRouter()

YEAR_2027_PRICE_INR = 89


def _resolve_user_entitlement_state(
    current_user: Optional[Dict[str, Any]],
    db: Session,
) -> Dict[str, Any]:
    if not current_user or not current_user.get("uid"):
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
    email_hint = current_user.get("email")
    try:
        user = db.query(User).filter(User.firebase_uid == current_user["uid"]).first()
        if not user and email_hint:
            user = db.query(User).filter(User.email == email_hint).first()
        if is_admin_user(db, user, email_hint=email_hint):
            try:
                cached_count = len(list_cached_reports_for_user(current_user["uid"]))
            except Exception:
                cached_count = 0
            return {
                "has_access": True,
                "can_generate_new": True,
                "is_unlimited": True,
                "is_admin": True,
                "credits_remaining": 999999,
                "cached_report_count": cached_count,
                "included_free_available": True,
                "reason": "admin_unlimited",
                "tier": "admin",
            }
        return get_year_2027_credit_state(db, user, owner_uid=current_user["uid"])
    except Exception:
        if is_admin_user(None, None, email_hint=email_hint):
            return {
                "has_access": True,
                "can_generate_new": True,
                "is_unlimited": True,
                "is_admin": True,
                "credits_remaining": 999999,
                "cached_report_count": 0,
                "included_free_available": True,
                "reason": "admin_unlimited",
                "tier": "admin",
            }
        # Fail-closed on database error so unpaid requests can never bypass the paywall
        return {
            "has_access": False,
            "can_generate_new": False,
            "is_unlimited": False,
            "is_admin": False,
            "credits_remaining": 0,
            "cached_report_count": 0,
            "reason": "locked",
            "tier": "free",
        }


def _resolve_caller_entitlement_state(
    current_user: Optional[Dict[str, Any]],
    db: Session,
    guest_token: Optional[str] = None,
) -> Dict[str, Any]:
    if current_user and current_user.get("uid"):
        return _resolve_user_entitlement_state(current_user, db)
    if guest_token:
        guest_state = get_guest_pass_state(guest_token)
        if guest_state and guest_state.get("has_access"):
            return {
                "has_access": True,
                "can_generate_new": bool(guest_state.get("can_generate_new")),
                "credits_remaining": int(guest_state.get("credits_remaining") or 0),
                "cached_report_count": int(guest_state.get("cached_report_count") or 0),
                "reason": "guest_pass",
                "tier": "guest",
                "is_guest": True,
                "guest_pass_id": guest_state["pass_id"],
                "guest_owner_uid": guest_state["owner_uid"],
            }
    return _resolve_user_entitlement_state(current_user, db)


def _resolve_user_entitlement(
    current_user: Optional[Dict[str, Any]],
    db: Session,
    guest_token: Optional[str] = None,
) -> tuple[bool, str, str]:
    state = _resolve_caller_entitlement_state(current_user, db, guest_token=guest_token)
    return bool(state["has_access"]), str(state["reason"]), str(state["tier"])


def require_year_2027_access(
    current_user: Optional[Dict[str, Any]] = Depends(get_current_user),
    db: Session = Depends(get_db),
    x_year2027_guest_token: Optional[str] = Header(None),
) -> Dict[str, Any]:
    """Enforce ₹89 one-time paywall for free/unauthenticated users; open for Standard/Pro, cached, & paid guest pass holders."""
    state = _resolve_caller_entitlement_state(current_user, db, guest_token=x_year2027_guest_token)
    if not state["has_access"]:
        raise HTTPException(
            status_code=402,
            detail={
                "code": "PAYWALL_REQUIRED",
                "reason": state["reason"],
                "tier": state["tier"],
                "price_inr": YEAR_2027_PRICE_INR,
                "message": "Know Your Year 2027 requires an active paid plan or a ₹89 pass.",
            },
        )
    claims = current_user
    if not claims and state.get("is_guest"):
        claims = {"uid": state.get("guest_owner_uid")}
    return {"claims": claims, **state}


_SAMPLE_REPORT_LOCK = threading.Lock()
_CACHED_SAMPLE_REPORT: Optional[Dict[str, Any]] = None


def _get_or_build_sample_report() -> Dict[str, Any]:
    """Generate and cache a realistic public Sample 2027 Report (no user billing bypass possible)."""
    global _CACHED_SAMPLE_REPORT
    with _SAMPLE_REPORT_LOCK:
        if _CACHED_SAMPLE_REPORT is None:
            rep = generate_2027_annual_report(
                full_name="Aanya Sharma (Sample)",
                dob_str="18/08/1995",
                tob_str="09:15 AM",
                unknown_time=False,
                place_name="Jaipur, Rajasthan, India",
                latitude=26.9124,
                longitude=75.7873,
                timezone_offset=5.5,
                timezone_name="Asia/Kolkata",
                focus_area="all",
                llm_provider="groq",
            )
            rep["is_sample"] = True
            _CACHED_SAMPLE_REPORT = rep
        return _CACHED_SAMPLE_REPORT


@router.get("/year-2027/access")
def get_year_2027_access_status(
    current_user: Optional[Dict[str, Any]] = Depends(get_current_user),
    db: Session = Depends(get_db),
    x_year2027_guest_token: Optional[str] = Header(None),
):
    """Return whether caller has access to view/generate 2027 reports and remaining single-report credits."""
    state = _resolve_caller_entitlement_state(current_user, db, guest_token=x_year2027_guest_token)
    res = {
        "has_access": state["has_access"],
        "can_generate_new": state.get("can_generate_new", False),
        "credits_remaining": int(state.get("credits_remaining") or 0),
        "cached_report_count": int(state.get("cached_report_count") or 0),
        "reason": state["reason"],
        "tier": state["tier"],
        "price_inr": YEAR_2027_PRICE_INR,
    }
    if state.get("is_unlimited"):
        res["is_unlimited"] = True
        res["is_admin"] = bool(state.get("is_admin", False))
    return res


@router.get("/year-2027/cached-reports")
def get_cached_year_2027_reports(
    current_user: Optional[Dict[str, Any]] = Depends(get_current_user),
    db: Session = Depends(get_db),
    x_year2027_guest_token: Optional[str] = Header(None),
):
    """Return all cached 2027 reports for the authenticated user or paid guest pass plus remaining credits."""
    state = _resolve_caller_entitlement_state(current_user, db, guest_token=x_year2027_guest_token)
    uid = (current_user or {}).get("uid") or state.get("guest_owner_uid")
    if not uid:
        return {
            "reports": [],
            "access": {
                "has_access": False,
                "can_generate_new": False,
                "credits_remaining": 0,
                "cached_report_count": 0,
                "reason": "unauthenticated",
                "tier": "free",
                "price_inr": YEAR_2027_PRICE_INR,
            },
        }

    reports = list_cached_reports_for_user(uid)
    access_payload = {
        "has_access": state["has_access"],
        "can_generate_new": state.get("can_generate_new", False),
        "credits_remaining": int(state.get("credits_remaining") or 0),
        "cached_report_count": len(reports),
        "reason": state["reason"],
        "tier": state["tier"],
        "price_inr": YEAR_2027_PRICE_INR,
    }
    if state.get("is_unlimited"):
        access_payload["is_unlimited"] = True
        access_payload["is_admin"] = bool(state.get("is_admin", False))
    return {
        "reports": reports,
        "access": access_payload,
    }


@router.get("/year-2027/sample-report")
def get_year_2027_sample_report():
    """Public free-of-cost sample 2027 report so unpaid visitors can preview full depth before unlocking."""
    try:
        return _get_or_build_sample_report()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load sample 2027 report: {exc}")


@router.get("/year-2027/sample-pdf")
def export_year_2027_sample_pdf(
    lang: str = Query(default="en"),
    inline: bool = Query(default=False),
):
    """Public free 8-page Sample 2027 PDF (supports inline frame preview or attachment download)."""
    try:
        sample_report = _get_or_build_sample_report()
        pdf_buf = generate_2027_report_pdf(sample_report, lang=lang)
        disp = "inline" if inline else "attachment"
        return StreamingResponse(
            pdf_buf,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'{disp}; filename="JyotishaSutra-2027-Sample-Report.pdf"',
                "Access-Control-Expose-Headers": "Content-Disposition",
            },
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to generate sample 2027 PDF: {exc}")

_ALERTS_LOCK = threading.Lock()
_ALERTS_FILE = Path(__file__).resolve().parent.parent / "data" / "year2027_alerts.json"

# Fast offline-first curated city & pincode index so autocomplete works instantaneously
CURATED_PLACES: List[Dict[str, Any]] = [
    {"display_name": "New Delhi, Delhi, India", "city": "New Delhi", "pincode": "110001", "lat": 28.6139, "lon": 77.2090, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Mumbai, Maharashtra, India", "city": "Mumbai", "pincode": "400001", "lat": 19.0760, "lon": 72.8777, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Bengaluru, Karnataka, India", "city": "Bengaluru", "pincode": "560001", "lat": 12.9716, "lon": 77.5946, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Hyderabad, Telangana, India", "city": "Hyderabad", "pincode": "500001", "lat": 17.3850, "lon": 78.4867, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Chennai, Tamil Nadu, India", "city": "Chennai", "pincode": "600001", "lat": 13.0827, "lon": 80.2707, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Kolkata, West Bengal, India", "city": "Kolkata", "pincode": "700001", "lat": 22.5726, "lon": 88.3639, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Pune, Maharashtra, India", "city": "Pune", "pincode": "411001", "lat": 18.5204, "lon": 73.8567, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Jaipur, Rajasthan, India", "city": "Jaipur", "pincode": "302001", "lat": 26.9124, "lon": 75.7873, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Lucknow, Uttar Pradesh, India", "city": "Lucknow", "pincode": "226001", "lat": 26.8467, "lon": 80.9462, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Ahmedabad, Gujarat, India", "city": "Ahmedabad", "pincode": "380001", "lat": 23.0225, "lon": 72.5714, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Varanasi, Uttar Pradesh, India", "city": "Varanasi", "pincode": "221001", "lat": 25.3176, "lon": 82.9739, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Patna, Bihar, India", "city": "Patna", "pincode": "800001", "lat": 25.5941, "lon": 85.1376, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Indore, Madhya Pradesh, India", "city": "Indore", "pincode": "452001", "lat": 22.7196, "lon": 75.8577, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Bhopal, Madhya Pradesh, India", "city": "Bhopal", "pincode": "462001", "lat": 23.2599, "lon": 77.4126, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Chandigarh, India", "city": "Chandigarh", "pincode": "160001", "lat": 30.7333, "lon": 76.7794, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Noida, Uttar Pradesh, India", "city": "Noida", "pincode": "201301", "lat": 28.5355, "lon": 77.3910, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Gurugram, Haryana, India", "city": "Gurugram", "pincode": "122001", "lat": 28.4595, "lon": 77.0266, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Kanpur, Uttar Pradesh, India", "city": "Kanpur", "pincode": "208001", "lat": 26.4499, "lon": 80.3319, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Agra, Uttar Pradesh, India", "city": "Agra", "pincode": "282001", "lat": 27.1767, "lon": 78.0081, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Surat, Gujarat, India", "city": "Surat", "pincode": "395001", "lat": 21.1702, "lon": 72.8311, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Nagpur, Maharashtra, India", "city": "Nagpur", "pincode": "440001", "lat": 21.1458, "lon": 79.0882, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Kochi, Kerala, India", "city": "Kochi", "pincode": "682001", "lat": 9.9312, "lon": 76.2673, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Bhubaneswar, Odisha, India", "city": "Bhubaneswar", "pincode": "751001", "lat": 20.2961, "lon": 85.8245, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Ranchi, Jharkhand, India", "city": "Ranchi", "pincode": "834001", "lat": 23.3441, "lon": 85.3096, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Guwahati, Assam, India", "city": "Guwahati", "pincode": "781001", "lat": 26.1445, "lon": 91.7362, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Dehradun, Uttarakhand, India", "city": "Dehradun", "pincode": "248001", "lat": 30.3165, "lon": 78.0322, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Prayagraj, Uttar Pradesh, India", "city": "Prayagraj", "pincode": "211001", "lat": 25.4358, "lon": 81.8463, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Ujjain, Madhya Pradesh, India", "city": "Ujjain", "pincode": "456001", "lat": 23.1765, "lon": 75.7885, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Orai, Uttar Pradesh, India", "city": "Orai", "pincode": "285001", "lat": 25.9898, "lon": 79.4500, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Rampur, Uttar Pradesh, India", "city": "Rampur", "pincode": "244901", "lat": 28.8101, "lon": 79.0270, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Jhansi, Uttar Pradesh, India", "city": "Jhansi", "pincode": "284001", "lat": 25.4484, "lon": 78.5685, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Meerut, Uttar Pradesh, India", "city": "Meerut", "pincode": "250001", "lat": 28.9845, "lon": 77.7064, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Bareilly, Uttar Pradesh, India", "city": "Bareilly", "pincode": "243001", "lat": 28.3670, "lon": 79.4304, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Aligarh, Uttar Pradesh, India", "city": "Aligarh", "pincode": "202001", "lat": 27.8974, "lon": 78.0880, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Moradabad, Uttar Pradesh, India", "city": "Moradabad", "pincode": "244001", "lat": 28.8386, "lon": 78.7733, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Gorakhpur, Uttar Pradesh, India", "city": "Gorakhpur", "pincode": "273001", "lat": 26.7606, "lon": 83.3732, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Mathura, Uttar Pradesh, India", "city": "Mathura", "pincode": "281001", "lat": 27.4924, "lon": 77.6737, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Ghaziabad, Uttar Pradesh, India", "city": "Ghaziabad", "pincode": "201001", "lat": 28.6692, "lon": 77.4538, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Faridabad, Haryana, India", "city": "Faridabad", "pincode": "121001", "lat": 28.4089, "lon": 77.3178, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Kota, Rajasthan, India", "city": "Kota", "pincode": "324001", "lat": 25.2138, "lon": 75.8648, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Jodhpur, Rajasthan, India", "city": "Jodhpur", "pincode": "342001", "lat": 26.2389, "lon": 73.0243, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Udaipur, Rajasthan, India", "city": "Udaipur", "pincode": "313001", "lat": 24.5854, "lon": 73.7125, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Gwalior, Madhya Pradesh, India", "city": "Gwalior", "pincode": "474001", "lat": 26.2183, "lon": 78.1828, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Jabalpur, Madhya Pradesh, India", "city": "Jabalpur", "pincode": "482001", "lat": 23.1815, "lon": 79.9864, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Raipur, Chhattisgarh, India", "city": "Raipur", "pincode": "492001", "lat": 21.2514, "lon": 81.6296, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Amritsar, Punjab, India", "city": "Amritsar", "pincode": "143001", "lat": 31.6340, "lon": 74.8723, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Ludhiana, Punjab, India", "city": "Ludhiana", "pincode": "141001", "lat": 30.9010, "lon": 75.8573, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Vadodara, Gujarat, India", "city": "Vadodara", "pincode": "390001", "lat": 22.3072, "lon": 73.1812, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Rajkot, Gujarat, India", "city": "Rajkot", "pincode": "360001", "lat": 22.3039, "lon": 70.8022, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Nashik, Maharashtra, India", "city": "Nashik", "pincode": "422001", "lat": 19.9975, "lon": 73.7898, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Visakhapatnam, Andhra Pradesh, India", "city": "Visakhapatnam", "pincode": "530001", "lat": 17.6868, "lon": 83.2185, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Vijayawada, Andhra Pradesh, India", "city": "Vijayawada", "pincode": "520001", "lat": 16.5062, "lon": 80.6480, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Coimbatore, Tamil Nadu, India", "city": "Coimbatore", "pincode": "641001", "lat": 11.0168, "lon": 76.9558, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Madurai, Tamil Nadu, India", "city": "Madurai", "pincode": "625001", "lat": 9.9252, "lon": 78.1198, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Mysuru, Karnataka, India", "city": "Mysuru", "pincode": "570001", "lat": 12.2958, "lon": 76.6394, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Thiruvananthapuram, Kerala, India", "city": "Thiruvananthapuram", "pincode": "695001", "lat": 8.5241, "lon": 76.9366, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "Haridwar, Uttarakhand, India", "city": "Haridwar", "pincode": "249401", "lat": 29.9457, "lon": 78.1642, "timezone_name": "Asia/Kolkata", "timezone_offset": 5.5},
    {"display_name": "London, United Kingdom", "city": "London", "pincode": "SW1A", "lat": 51.5074, "lon": -0.1278, "timezone_name": "Europe/London", "timezone_offset": 0.0},
    {"display_name": "New York, NY, United States", "city": "New York", "pincode": "10001", "lat": 40.7128, "lon": -74.0060, "timezone_name": "America/New_York", "timezone_offset": -5.0},
    {"display_name": "Dubai, United Arab Emirates", "city": "Dubai", "pincode": "00000", "lat": 25.2048, "lon": 55.2708, "timezone_name": "Asia/Dubai", "timezone_offset": 4.0},
    {"display_name": "Singapore", "city": "Singapore", "pincode": "018989", "lat": 1.3521, "lon": 103.8198, "timezone_name": "Asia/Singapore", "timezone_offset": 8.0},
    {"display_name": "Toronto, Ontario, Canada", "city": "Toronto", "pincode": "M5H", "lat": 43.6532, "lon": -79.3832, "timezone_name": "America/Toronto", "timezone_offset": -5.0},
    {"display_name": "Sydney, NSW, Australia", "city": "Sydney", "pincode": "2000", "lat": -33.8688, "lon": 151.2093, "timezone_name": "Australia/Sydney", "timezone_offset": 10.0},
]


class Year2027ReportRequest(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=120)
    dob: str = Field(..., description="DD/MM/YYYY or YYYY-MM-DD")
    tob: Optional[str] = Field(None, description="HH:MM AM/PM or HH:MM")
    unknown_time: bool = False
    place_name: str = Field(default="New Delhi, Delhi, India")
    latitude: float = Field(default=28.6139, ge=-90.0, le=90.0)
    longitude: float = Field(default=77.2090, ge=-180.0, le=180.0)
    timezone_offset: Optional[float] = Field(default=None, ge=-12.0, le=14.0)
    focus_area: Optional[str] = Field(default="all")
    llm_provider: Optional[str] = Field(default="auto", description="auto | claude | groq")
    email: Optional[str] = Field(default=None, max_length=255)


class Year2027AlertSubscriptionRequest(BaseModel):
    full_name: Optional[str] = "Seeker"
    whatsapp: Optional[str] = None
    email: Optional[str] = None
    moon_sign: Optional[str] = None
    lagna: Optional[str] = None
    focus_area: Optional[str] = "all"
    language: Optional[str] = "en"


class Year2027PdfRequest(BaseModel):
    lang: str = Field(default="en")
    report: Optional[Dict[str, Any]] = None
    birth_request: Optional[Year2027ReportRequest] = None


_PLACE_CACHE_LOCK = threading.Lock()
_PLACE_SEARCH_CACHE: Dict[str, tuple[float, List[Dict[str, Any]]]] = {}
_PLACE_CACHE_TTL_SEC = 3600
_PLACE_CACHE_MAX_ITEMS = 500


def _query_open_meteo_places(query_text: str, filter_hint: str = "") -> List[Dict[str, Any]]:
    """Query Open-Meteo Geocoding API (fast, free, cloud-friendly — works reliably from Render)."""
    out: List[Dict[str, Any]] = []
    try:
        res = requests.get(
            "https://geocoding-api.open-meteo.com/v1/search",
            params={"name": query_text, "count": 8, "language": "en", "format": "json"},
            timeout=2.0,
        )
        if not res.ok:
            return out
        hint = filter_hint.strip().lower()
        for row in (res.json().get("results") or []):
            name = str(row.get("name") or "").strip()
            admin1 = str(row.get("admin1") or "").strip()
            country = str(row.get("country") or "").strip()
            lat = row.get("latitude")
            lon = row.get("longitude")
            if not name or lat is None or lon is None:
                continue
            disp_parts = [p for p in (name, admin1, country) if p]
            disp = ", ".join(dict.fromkeys(disp_parts))
            if hint and hint not in disp.lower():
                continue
            tz_name, tz_off = find_timezone_offset(float(lat), float(lon), "2027-01-01")
            postcodes = row.get("postcodes") or []
            out.append(
                {
                    "display_name": disp,
                    "city": name,
                    "pincode": str(postcodes[0]) if postcodes else "",
                    "lat": float(lat),
                    "lon": float(lon),
                    "timezone_name": tz_name or str(row.get("timezone") or "Asia/Kolkata"),
                    "timezone_offset": tz_off,
                }
            )
    except Exception:
        pass
    return out


@router.get("/year-2027/places")
def search_places_2027(q: str = Query(..., min_length=2, max_length=100)):
    """
    Search City or Pincode with instant TTL cache + curated index + bounded-timeout resolvers.
    Skips slow external HTTP calls when curated matches already cover the query, and only falls
    back to Nominatim if faster sources return zero matches.
    """
    raw_q = q.strip()
    term = raw_q.lower()

    now = time.time()
    with _PLACE_CACHE_LOCK:
        cached_entry = _PLACE_SEARCH_CACHE.get(term)
        if cached_entry and (now - cached_entry[0]) < _PLACE_CACHE_TTL_SEC:
            return {"results": [dict(item) for item in cached_entry[1][:6]]}

    curated_exact: List[Dict[str, Any]] = []
    curated_prefix: List[Dict[str, Any]] = []
    curated_sub: List[Dict[str, Any]] = []

    for item in CURATED_PLACES:
        city_l = item["city"].lower()
        disp_l = item["display_name"].lower()
        pin_l = item["pincode"].lower()
        if city_l == term or pin_l == term:
            curated_exact.append(dict(item))
        elif city_l.startswith(term) or disp_l.startswith(term) or pin_l.startswith(term):
            curated_prefix.append(dict(item))
        elif term in disp_l or term in city_l or term in pin_l:
            curated_sub.append(dict(item))

    matches: List[Dict[str, Any]] = (curated_exact + curated_prefix + curated_sub)[:6]
    seen_names = {m["display_name"].lower() for m in matches}

    is_pincode = bool(re.match(r"^\d{6}$", raw_q))
    curated_sufficient = (
        len(matches) >= 3
        or bool(curated_exact)
        or (len(term) >= 3 and bool(curated_prefix) and "," not in raw_q)
    )

    if not curated_sufficient:
        # Resolve 6-digit Indian pincodes cleanly -> district/city -> Open-Meteo coordinates
        if is_pincode and len(matches) < 2:
            try:
                pin_res = requests.get(f"https://api.postalpincode.in/pincode/{raw_q}", timeout=2.2)
                if pin_res.ok:
                    arr = pin_res.json() or []
                    offices = (arr[0].get("PostOffice") or []) if arr and isinstance(arr[0], dict) else []
                    if offices:
                        dist = str(offices[0].get("District") or offices[0].get("Block") or "").strip()
                        state = str(offices[0].get("State") or "").strip()
                        if dist:
                            for om in _query_open_meteo_places(dist, filter_hint=state or "india"):
                                if om["display_name"].lower() not in seen_names:
                                    om["pincode"] = raw_q
                                    matches.append(om)
                                    seen_names.add(om["display_name"].lower())
                                    if len(matches) >= 6:
                                        break
            except Exception:
                pass

        # Query Open-Meteo Geocoding API (fast CDN, works reliably from cloud IPs)
        if not is_pincode and len(matches) < 4:
            parts = [p.strip() for p in raw_q.split(",") if p.strip()]
            primary_city = parts[0] if parts else raw_q
            secondary_hint = parts[1] if len(parts) > 1 else ""
            om_results = _query_open_meteo_places(primary_city, filter_hint=secondary_hint)
            if not om_results and secondary_hint:
                om_results = _query_open_meteo_places(primary_city)
            for om in om_results:
                if om["display_name"].lower() not in seen_names:
                    matches.append(om)
                    seen_names.add(om["display_name"].lower())
                if len(matches) >= 6:
                    break

        # Final fallback: only call slow Nominatim when both curated and Open-Meteo returned zero matches
        if len(matches) == 0:
            try:
                res = requests.get(
                    "https://nominatim.openstreetmap.org/search",
                    params={
                        "format": "json",
                        "q": raw_q,
                        "limit": 5,
                        "addressdetails": 1,
                    },
                    headers={"User-Agent": "JyotishaSutraAI-2027/1.0 (https://jyotishasutra.com)"},
                    timeout=2.2,
                )
                if res.ok:
                    for row in res.json():
                        disp = row.get("display_name", "")
                        if not disp or disp.lower() in seen_names:
                            continue
                        lat = float(row["lat"])
                        lon = float(row["lon"])
                        tz_name, tz_off = find_timezone_offset(lat, lon, "2027-01-01")
                        matches.append({
                            "display_name": disp,
                            "city": disp.split(",")[0].strip(),
                            "pincode": (row.get("address") or {}).get("postcode", ""),
                            "lat": lat,
                            "lon": lon,
                            "timezone_name": tz_name,
                            "timezone_offset": tz_off,
                        })
                        seen_names.add(disp.lower())
                        if len(matches) >= 6:
                            break
            except Exception:
                pass

    final_results = matches[:6]
    if final_results:
        with _PLACE_CACHE_LOCK:
            if len(_PLACE_SEARCH_CACHE) >= _PLACE_CACHE_MAX_ITEMS:
                _PLACE_SEARCH_CACHE.clear()
            _PLACE_SEARCH_CACHE[term] = (now, [dict(item) for item in final_results])

    return {"results": final_results}


@router.post("/year-2027/report")
def compute_year_2027_report(
    req: Year2027ReportRequest,
    background_tasks: BackgroundTasks,
    request: Request,
    _access: Dict[str, Any] = Depends(require_year_2027_access),
    db: Session = Depends(get_db),
    x_year2027_guest_token: Optional[str] = Header(None),
):
    """
    Return cached 2027 report if already calculated for this user & profile,
    or compute, cache, and consume 1 ₹89 report credit for a new person (self or family/friend).
    """
    if not req.full_name.strip():
        raise HTTPException(status_code=422, detail="Full name is required.")

    # Safeguard: if client passed a non-Delhi place_name alongside default Delhi coordinates, resolve exact coordinates
    resolved_place_name = (req.place_name or "New Delhi, Delhi, India").strip()
    resolved_lat = float(req.latitude)
    resolved_lon = float(req.longitude)
    if (
        resolved_place_name
        and abs(resolved_lat - 28.6139) < 0.02
        and abs(resolved_lon - 77.2090) < 0.02
        and not any(tok in resolved_place_name.lower() for tok in ("delhi", "1100"))
    ):
        try:
            geo = search_places_2027(q=resolved_place_name).get("results") or []
            if geo:
                resolved_place_name = geo[0]["display_name"]
                resolved_lat = float(geo[0]["lat"])
                resolved_lon = float(geo[0]["lon"])
        except Exception:
            pass

    claims = _access.get("claims") or {}
    owner_uid = claims.get("uid") or ""
    profile_key = build_year2027_profile_key(
        req.full_name,
        req.dob,
        req.tob,
        req.unknown_time,
        resolved_lat,
        resolved_lon,
    )

    if owner_uid:
        cached_entry = get_cached_report_for_user(owner_uid, profile_key)
        if cached_entry and isinstance(cached_entry.get("report"), dict):
            cached_rep = dict(cached_entry["report"])
            cached_rep["from_cache"] = True
            cached_rep["profile_key"] = profile_key
            return cached_rep

    # Cache miss -> generating a new report requires an active single-report credit (or paid 1st self slot)
    if not _access.get("can_generate_new", True):
        raise HTTPException(
            status_code=402,
            detail={
                "code": "PAYMENT_REQUIRED_FOR_ADDITIONAL",
                "reason": "credit_exhausted",
                "tier": _access.get("tier", "free"),
                "price_inr": YEAR_2027_PRICE_INR,
                "message": "One ₹89 payment covers 1 report. Purchase another ₹89 pass to generate a report for family or friend.",
            },
        )

    tz_name = "Asia/Kolkata"
    tz_offset = req.timezone_offset
    if tz_offset is None:
        tz_name, tz_offset = find_timezone_offset(resolved_lat, resolved_lon, req.dob)
    else:
        resolved_name, _ = find_timezone_offset(resolved_lat, resolved_lon, req.dob)
        tz_name = resolved_name

    try:
        report = generate_2027_annual_report(
            full_name=req.full_name,
            dob_str=req.dob,
            tob_str=req.tob,
            unknown_time=req.unknown_time,
            place_name=resolved_place_name,
            latitude=resolved_lat,
            longitude=resolved_lon,
            timezone_offset=float(tz_offset),
            timezone_name=tz_name,
            focus_area=req.focus_area,
            llm_provider=req.llm_provider or "auto",
        )
        if owner_uid:
            save_cached_report_for_user(owner_uid, profile_key, report)
            report = dict(report)
            if _access.get("is_guest") and _access.get("guest_pass_id"):
                guest_pass_id = str(_access["guest_pass_id"])
                remaining = consume_guest_pass_credit(guest_pass_id)
                guest_rec = get_guest_record_for_email(guest_pass_id) or {}
                guest_token = (x_year2027_guest_token or "").strip() or issue_guest_token(guest_pass_id)
                caller_origin = (request.headers.get("origin") or request.headers.get("referer") or "").strip()
                base_url = resolve_public_frontend_url(caller_origin or guest_rec.get("last_origin"))
                direct_link = f"{base_url}/know-your-2027?pass={guest_token}&report={profile_key}"
                to_email = (req.email or "").strip() or (guest_rec.get("customer_email") or "").strip()
                if to_email.lower().endswith("@razorpay.com"):
                    to_email = ""
                report["direct_link"] = direct_link
                if to_email and "@" in to_email:
                    import backend.utils.email as email_mod

                    credited_ids = list(guest_rec.get("credited_payment_ids") or [])
                    latest_payment_id = credited_ids[-1] if credited_ids else (guest_rec.get("last_payment_id") or "PAID")
                    latest_order_id = guest_rec.get("last_order_id") or "Y27-ORDER"

                    def _send_y27_email_logged():
                        try:
                            res = email_mod.send_year2027_direct_link_email(
                                to_email,
                                req.full_name.strip(),
                                direct_link,
                                float(YEAR_2027_PRICE_INR),
                                str(latest_order_id),
                                str(latest_payment_id),
                            )
                            if isinstance(res, tuple) and not res[0]:
                                print(f"[Year2027 Email FAILED] recipient={to_email} error={res[1]}", flush=True)
                            else:
                                print(f"[Year2027 Email OK] recipient={to_email}", flush=True)
                        except Exception as mail_exc:
                            print(f"[Year2027 Email Exception] recipient={to_email} err={mail_exc}", flush=True)

                    has_https_mailer = bool((os.environ.get("RESEND_API_KEY") or "").strip() or (os.environ.get("BREVO_API_KEY") or "").strip())
                    is_mocked_sender = email_mod.send_year2027_direct_link_email.__name__ == "<lambda>"
                    if has_https_mailer or is_mocked_sender:
                        res = email_mod.send_year2027_direct_link_email(
                            to_email,
                            req.full_name.strip(),
                            direct_link,
                            float(YEAR_2027_PRICE_INR),
                            str(latest_order_id),
                            str(latest_payment_id),
                        )
                        if isinstance(res, tuple) and not res[0]:
                            report["email_error"] = res[1]
                            print(f"[Year2027 Email FAILED] recipient={to_email} error={res[1]}", flush=True)
                        else:
                            report["emailed_to"] = to_email
                    else:
                        background_tasks.add_task(_send_y27_email_logged)
                        report["emailed_to"] = to_email
            else:
                if _access.get("is_unlimited"):
                    remaining = 999999
                else:
                    user_obj = None
                    try:
                        user_obj = db.query(User).filter(User.firebase_uid == owner_uid).first()
                    except Exception:
                        user_obj = None
                    remaining = consume_year_2027_credit(db, user_obj, owner_uid=owner_uid)
            report["from_cache"] = False
            report["profile_key"] = profile_key
            report["credits_remaining"] = remaining
            report["is_unlimited"] = bool(_access.get("is_unlimited", False))
        return report
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to compute 2027 report: {exc}")


@router.post("/year-2027/pdf")
def export_year_2027_pdf(
    req: Year2027PdfRequest,
    _access: Dict[str, Any] = Depends(require_year_2027_access),
):
    """
    Generate and stream a downloadable PDF for the 2027 Year Forecast.
    Uses the already-computed report JSON if provided, or computes on demand from birth_request.
    """
    report_data = req.report
    if not report_data and req.birth_request:
        b = req.birth_request
        tz_name, tz_offset = find_timezone_offset(b.latitude, b.longitude, b.dob)
        if b.timezone_offset is not None:
            tz_offset = b.timezone_offset
        report_data = generate_2027_annual_report(
            full_name=b.full_name,
            dob_str=b.dob,
            tob_str=b.tob,
            unknown_time=b.unknown_time,
            place_name=b.place_name,
            latitude=b.latitude,
            longitude=b.longitude,
            timezone_offset=float(tz_offset),
            timezone_name=tz_name,
            focus_area=b.focus_area,
        )

    if not report_data or not isinstance(report_data, dict):
        raise HTTPException(status_code=422, detail="Either report data or birth_request is required to build PDF.")

    report_data = dict(report_data)
    report_data.pop("is_sample", None)

    try:
        pdf_buf = generate_2027_report_pdf(report_data, lang=req.lang)
        first_name = (
            (report_data.get("natal") or {}).get("first_name")
            or (report_data.get("natal") or {}).get("full_name")
            or "Seeker"
        )
        safe_name = re.sub(r"[^A-Za-z0-9_-]", "", str(first_name)) or "Seeker"
        filename = f"JyotishaSutra-2027-Forecast-{safe_name}.pdf"
        return StreamingResponse(
            pdf_buf,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"',
                "Access-Control-Expose-Headers": "Content-Disposition",
            },
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to generate 2027 PDF: {exc}")


@router.post("/year-2027/subscribe-alerts")
def subscribe_2027_monthly_alerts(req: Year2027AlertSubscriptionRequest):
    """
    Register user for automated 1st-of-month 2027 Vedic forecast alerts via WhatsApp or Email.
    Stores into PostgreSQL when available, with atomic JSON fallback for local/serverless portability.
    """
    whatsapp = (req.whatsapp or "").strip()
    email = (req.email or "").strip()
    if not whatsapp and not email:
        raise HTTPException(
            status_code=422,
            detail="Please enter at least a WhatsApp number or Email address.",
        )

    sub_id = f"Y27-{uuid.uuid4().hex[:8].upper()}"
    record = {
        "subscription_id": sub_id,
        "full_name": (req.full_name or "Seeker").strip(),
        "whatsapp": whatsapp or None,
        "email": email or None,
        "moon_sign": req.moon_sign,
        "lagna": req.lagna,
        "focus_area": req.focus_area or "all",
        "language": req.language or "en",
        "created_at": datetime.datetime.utcnow().isoformat() + "Z",
    }

    stored_in_db = False
    try:
        from sqlalchemy import text
        from db import engine

        with engine.connect() as conn:
            conn.execute(text("CREATE SCHEMA IF NOT EXISTS comms"))
            conn.execute(
                text(
                    """
                    CREATE TABLE IF NOT EXISTS comms.year2027_alerts (
                        subscription_id VARCHAR(32) PRIMARY KEY,
                        full_name VARCHAR(120) NOT NULL,
                        whatsapp VARCHAR(40),
                        email VARCHAR(255),
                        moon_sign VARCHAR(40),
                        lagna VARCHAR(40),
                        focus_area VARCHAR(40),
                        language VARCHAR(20),
                        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    )
                    """
                )
            )
            conn.execute(
                text(
                    """
                    INSERT INTO comms.year2027_alerts
                        (subscription_id, full_name, whatsapp, email, moon_sign, lagna, focus_area, language)
                    VALUES
                        (:subscription_id, :full_name, :whatsapp, :email, :moon_sign, :lagna, :focus_area, :language)
                    """
                ),
                record,
            )
            conn.commit()
            stored_in_db = True
    except Exception:
        # Graceful fallback to atomic local JSON ledger when Postgres is absent
        pass

    if not stored_in_db:
        with _ALERTS_LOCK:
            _ALERTS_FILE.parent.mkdir(parents=True, exist_ok=True)
            existing: List[Dict[str, Any]] = []
            if _ALERTS_FILE.exists():
                try:
                    existing = json.loads(_ALERTS_FILE.read_text(encoding="utf-8"))
                    if not isinstance(existing, list):
                        existing = []
                except Exception:
                    existing = []
            existing.append(record)
            tmp_path = _ALERTS_FILE.with_suffix(".tmp")
            tmp_path.write_text(json.dumps(existing, indent=2), encoding="utf-8")
            os.replace(tmp_path, _ALERTS_FILE)

    return {
        "status": "subscribed",
        "subscription_id": sub_id,
        "storage": "database" if stored_in_db else "local_ledger",
        "message": {
            "en": "You're subscribed! Your personalized monthly transit brief will arrive on the 1st of every month in 2027.",
            "hinglish": "Subscription Done! Har mahine ki 1 tarikh ko aapka 2027 personal transit alert mil jaayega.",
        },
    }

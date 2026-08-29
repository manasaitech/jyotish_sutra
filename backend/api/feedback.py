import os
import json
import uuid
import requests
import io
from datetime import datetime
from urllib.parse import quote
from fastapi import APIRouter, HTTPException, Depends, UploadFile, File, Form, Request as FastAPIRequest
from pydantic import BaseModel
from typing import Optional, Dict, Any
from sqlalchemy import text
from db import engine
from core.auth import require_current_user
from google.oauth2 import service_account
from google.auth.transport.requests import Request
from PIL import Image

router = APIRouter()



class PredictionFeedbackRequest(BaseModel):
    birth_details: Optional[Dict[str, Any]] = None
    tab: Optional[str] = "general"
    user_prompt: Optional[str] = ""
    ai_response: Optional[str] = ""
    rating: int  # 1 to 5 stars
    user_id: Optional[str] = None
    session_id: Optional[str] = None


def _ensure_feedback_table_exists():
    """Create public.prediction_feedback table in Supabase/PostgreSQL if not exists."""
    try:
        with engine.connect() as conn:
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS public.prediction_feedback (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    user_id TEXT,
                    session_id TEXT,
                    tab TEXT NOT NULL DEFAULT 'general',
                    user_prompt TEXT,
                    ai_response TEXT,
                    rating INTEGER NOT NULL,
                    birth_details JSONB,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
                );
            """))
            conn.commit()
    except Exception as e:
        print(f"[Feedback DB] Table check/creation note: {e}")


@router.post("/feedback")
def submit_prediction_feedback(req: PredictionFeedbackRequest):
    if req.rating < 1 or req.rating > 5:
        raise HTTPException(status_code=400, detail="Rating must be between 1 and 5 stars")

    _ensure_feedback_table_exists()

    birth_json = json.dumps(req.birth_details) if req.birth_details else "{}"
    
    try:
        with engine.connect() as conn:
            conn.execute(
                text("""
                    INSERT INTO public.prediction_feedback 
                    (user_id, session_id, tab, user_prompt, ai_response, rating, birth_details, created_at)
                    VALUES (:user_id, :session_id, :tab, :user_prompt, :ai_response, :rating, CAST(:birth_details AS jsonb), :created_at)
                """),
                {
                    "user_id": req.user_id or "anonymous",
                    "session_id": req.session_id or "session",
                    "tab": req.tab or "general",
                    "user_prompt": req.user_prompt or "",
                    "ai_response": req.ai_response or "",
                    "rating": req.rating,
                    "birth_details": birth_json,
                    "created_at": datetime.utcnow()
                }
            )
            conn.commit()
        print(f"[Feedback] Saved {req.rating}⭐ prediction feedback for tab '{req.tab}' to Supabase/PostgreSQL.")
        return {"status": "success", "message": "Feedback recorded successfully!"}
    except Exception as e:
        print(f"[Feedback DB Error] Failed to insert into Supabase: {e}")
        # Fallback local file persistence so feedback is never lost
        try:
            feedback_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
            os.makedirs(feedback_dir, exist_ok=True)
            feedback_file = os.path.join(feedback_dir, "prediction_feedback_fallback.jsonl")
            record = {
                "user_id": req.user_id,
                "tab": req.tab,
                "user_prompt": req.user_prompt,
                "ai_response": req.ai_response,
                "rating": req.rating,
                "birth_details": req.birth_details,
                "created_at": datetime.utcnow().isoformat()
            }
            with open(feedback_file, "a", encoding="utf-8") as f:
                f.write(json.dumps(record) + "\n")
        except Exception as fb_err:
            print(f"[Feedback Fallback Error] {fb_err}")
            
        return {"status": "success", "message": "Feedback recorded!"}


@router.get("/feedback")
def list_prediction_feedback(limit: int = 100):
    """Retrieve prediction feedback records for fine-tuning dataset review."""
    _ensure_feedback_table_exists()
    try:
        with engine.connect() as conn:
            result = conn.execute(
                text("SELECT id, user_id, session_id, tab, user_prompt, ai_response, rating, birth_details, created_at FROM public.prediction_feedback ORDER BY created_at DESC LIMIT :limit"),
                {"limit": limit}
            )
            rows = [dict(row._mapping) for row in result]
            return {"count": len(rows), "data": rows}
    except Exception as e:
        return {"status": "error", "message": str(e), "data": []}


def compress_image(image_bytes: bytes, content_type: str) -> tuple[bytes, str]:
    try:
        img = Image.open(io.BytesIO(image_bytes))
        out_buf = io.BytesIO()
        if img.mode in ("RGBA", "P"):
            img = img.convert("RGBA")
            img.save(out_buf, format="WEBP", quality=80, method=6)
            new_type = "image/webp"
        else:
            img = img.convert("RGB")
            img.save(out_buf, format="JPEG", quality=80, optimize=True)
            new_type = "image/jpeg"
            
        compressed_bytes = out_buf.getvalue()
        if len(compressed_bytes) < len(image_bytes):
            return compressed_bytes, new_type
    except Exception as e:
        print(f"[Image Compression Warning] {e}")
    return image_bytes, content_type


def get_firebase_bucket():
    import firebase_admin
    from firebase_admin import storage
    
    if not firebase_admin._apps:
        from core.auth import initialize_firebase_admin
        initialize_firebase_admin()
        
    bucket_name = os.environ.get("FIREBASE_STORAGE_BUCKET") or os.environ.get("VITE_FIREBASE_STORAGE_BUCKET") or "astrosutraai-b524e.firebasestorage.app"
    if bucket_name.startswith("gs://"):
        bucket_name = bucket_name[5:]
    return storage.bucket(bucket_name)


def get_google_sheets_credentials():
    scopes = ['https://www.googleapis.com/auth/spreadsheets']
    
    private_key = os.environ.get("FIREBASE_PRIVATE_KEY")
    client_email = os.environ.get("FIREBASE_CLIENT_EMAIL")
    project_id = os.environ.get("FIREBASE_PROJECT_ID") or os.environ.get("GOOGLE_CLOUD_PROJECT") or "astrosutraai-b524e"
    
    if private_key and client_email:
        formatted_key = private_key.replace("\\n", "\n")
        sa_info = {
            "type": "service_account",
            "project_id": project_id,
            "private_key": formatted_key,
            "client_email": client_email,
            "token_uri": "https://oauth2.googleapis.com/token",
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
        }
        return service_account.Credentials.from_service_account_info(sa_info, scopes=scopes)
        
    sa_path = os.environ.get("FIREBASE_SERVICE_ACCOUNT_PATH")
    backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    default_paths = [
        sa_path,
        os.path.join(backend_dir, "service_account.json"),
        os.path.join(backend_dir, "firebase-service-account.json"),
        os.path.join(os.path.dirname(backend_dir), "service_account.json"),
        "service_account.json",
        "firebase-service-account.json"
    ]
    for path in default_paths:
        if path and os.path.exists(path):
            return service_account.Credentials.from_service_account_file(path, scopes=scopes)
            
    raise Exception("Google/Firebase Service Account credentials not found")


def get_sheet_id_by_title(spreadsheet_id: str, sheet_title: str, access_token: str) -> Optional[int]:
    try:
        url = f"https://sheets.googleapis.com/v1/spreadsheets/{spreadsheet_id}"
        headers = {"Authorization": f"Bearer {access_token}"}
        res = requests.get(url, headers=headers, timeout=10)
        if res.ok:
            data = res.json()
            for sheet in data.get("sheets", []):
                props = sheet.get("properties", {})
                if props.get("title") == sheet_title:
                    return props.get("sheetId")
    except Exception as e:
        print(f"[Google Sheets Metadata Error] {e}")
    return None


def ensure_sheet_headers_and_formatting(spreadsheet_id: str, sheet_title: str, access_token: str):
    try:
        encoded_title = quote(sheet_title)
        url = f"https://sheets.googleapis.com/v1/spreadsheets/{spreadsheet_id}/values/{encoded_title}!A1:M2"
        headers = {"Authorization": f"Bearer {access_token}"}
        res = requests.get(url, headers=headers, timeout=10)
        
        headers_list = [
            "Timestamp", "Username", "Email", "User ID", "Category", 
            "Feedback", "Tab", "Route", "Screenshot", "Browser", "Device", "Status", "Admin Notes"
        ]
        
        sheet_id = get_sheet_id_by_title(spreadsheet_id, sheet_title, access_token)
        
        is_empty = True
        if res.ok:
            data = res.json()
            if "values" in data and len(data["values"]) > 0:
                is_empty = False
                
        if is_empty:
            append_url = f"https://sheets.googleapis.com/v1/spreadsheets/{spreadsheet_id}/values/{encoded_title}:append?valueInputOption=USER_ENTERED"
            requests.post(append_url, headers=headers, json={"values": [headers_list]}, timeout=10)
            
            if sheet_id is not None:
                batch_url = f"https://sheets.googleapis.com/v1/spreadsheets/{spreadsheet_id}:batchUpdate"
                payload = {
                    "requests": [
                        {
                            "updateSheetProperties": {
                                "properties": {
                                    "sheetId": sheet_id,
                                    "gridProperties": {
                                        "frozenRowCount": 1
                                    }
                                },
                                "fields": "gridProperties.frozenRowCount"
                            }
                        },
                        {
                            "setBasicFilter": {
                                "filter": {
                                    "range": {
                                        "sheetId": sheet_id,
                                        "startRowIndex": 0,
                                        "startColumnIndex": 0,
                                        "endColumnIndex": len(headers_list)
                                    }
                                }
                            }
                        }
                    ]
                }
                requests.post(batch_url, headers=headers, json=payload, timeout=10)
    except Exception as e:
        print(f"[Google Sheets Formatter Warning] {e}")


def _ensure_app_feedback_table_exists():
    """Create public.app_feedback table in Supabase/PostgreSQL if not exists."""
    try:
        with engine.connect() as conn:
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS public.app_feedback (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                    username TEXT,
                    email TEXT,
                    user_id TEXT,
                    category TEXT NOT NULL,
                    feedback TEXT NOT NULL,
                    tab TEXT NOT NULL,
                    route TEXT NOT NULL,
                    screenshot_url TEXT,
                    browser TEXT,
                    device TEXT,
                    status TEXT NOT NULL DEFAULT 'New',
                    admin_notes TEXT DEFAULT ''
                );
            """))
            conn.commit()
    except Exception as e:
        print(f"[App Feedback DB] Table check/creation note: {e}")


@router.post("/app-feedback")
async def submit_app_feedback(
    request: FastAPIRequest,
    category: str = Form(...),
    feedback: str = Form(...),
    tab: str = Form(...),
    route: str = Form(...),
    browser: Optional[str] = Form(None),
    device: Optional[str] = Form(None),
    screenshot: Optional[UploadFile] = File(None),
    user_claims: Dict[str, Any] = Depends(require_current_user)
):
    if not feedback.strip():
        raise HTTPException(status_code=400, detail="Feedback message is required.")
        
    allowed_categories = [
        "General Feedback", "Bug Report", "Incorrect Prediction",
        "UI/Design Issue", "Feature Request", "Performance Issue", "Other"
    ]
    if category not in allowed_categories:
        raise HTTPException(status_code=400, detail="Invalid feedback category.")
        
    screenshot_url = ""
    blob_ref = None
    local_file_path = None
    
    if screenshot and screenshot.filename:
        allowed_types = ["image/png", "image/jpeg", "image/jpg", "image/webp"]
        if screenshot.content_type not in allowed_types:
            raise HTTPException(status_code=400, detail="Invalid screenshot type. Only PNG, JPG, JPEG, and WebP are allowed.")
            
        file_bytes = await screenshot.read()
        max_size = 5 * 1024 * 1024
        if len(file_bytes) > max_size:
            raise HTTPException(status_code=400, detail="Screenshot is too large. Maximum size is 5MB.")
            
        file_bytes, final_content_type = compress_image(file_bytes, screenshot.content_type)
        
        firebase_upload_success = False
        try:
            bucket = get_firebase_bucket()
            ext = "webp" if final_content_type == "image/webp" else "jpg"
            unique_filename = f"feedback_{uuid.uuid4().hex}.{ext}"
            blob_ref = bucket.blob(f"feedback_screenshots/{unique_filename}")
            blob_ref.upload_from_string(file_bytes, content_type=final_content_type)
            
            from datetime import timedelta
            screenshot_url = blob_ref.generate_signed_url(expiration=timedelta(days=365 * 10))
            firebase_upload_success = True
        except Exception as storage_err:
            print(f"[Feedback Storage Warning] Firebase Storage upload failed: {storage_err}. Falling back to local static storage.")
            
        if not firebase_upload_success:
            try:
                ext = "webp" if final_content_type == "image/webp" else "jpg"
                unique_filename = f"feedback_{uuid.uuid4().hex}.{ext}"
                
                local_dir = os.path.join("static", "feedback_screenshots")
                os.makedirs(local_dir, exist_ok=True)
                
                local_file_path = os.path.join(local_dir, unique_filename)
                with open(local_file_path, "wb") as f:
                    f.write(file_bytes)
                
                base_url = str(request.base_url).rstrip("/")
                screenshot_url = f"{base_url}/static/feedback_screenshots/{unique_filename}"
            except Exception as local_err:
                print(f"[Feedback Storage Error] Local static upload also failed: {local_err}")
                raise HTTPException(status_code=500, detail="Failed to save screenshot. Please try again.")

    timestamp_str = datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S")
    username = user_claims.get("name") or user_claims.get("email", "").split("@")[0] or "Seeker"
    email = user_claims.get("email") or ""
    user_id = user_claims.get("uid") or ""
    
    try:
        _ensure_app_feedback_table_exists()
        with engine.connect() as conn:
            conn.execute(
                text("""
                    INSERT INTO public.app_feedback
                    (timestamp, username, email, user_id, category, feedback, tab, route, screenshot_url, browser, device, status)
                    VALUES (:timestamp, :username, :email, :user_id, :category, :feedback, :tab, :route, :screenshot_url, :browser, :device, 'New')
                """),
                {
                    "timestamp": datetime.utcnow(),
                    "username": username,
                    "email": email,
                    "user_id": user_id,
                    "category": category,
                    "feedback": feedback,
                    "tab": tab,
                    "route": route,
                    "screenshot_url": screenshot_url,
                    "browser": browser or "",
                    "device": device or "",
                }
            )
            conn.commit()
    except Exception as db_err:
        print(f"[Feedback PostgreSQL Backup Error] {db_err}")

    spreadsheet_id = os.environ.get("FEEDBACK_SPREADSHEET_ID") or "1l9j0aRVQMxYVqUvKg5FbI_dwklKVzwbAR5JwtoC_hbA"
    sheet_title = os.environ.get("FEEDBACK_SHEET_NAME") or "Jyotisha Sutra Feedback"
    
    if spreadsheet_id:
        try:
            creds = get_google_sheets_credentials()
            creds.refresh(Request())
            access_token = creds.token
            
            ensure_sheet_headers_and_formatting(spreadsheet_id, sheet_title, access_token)
            
            encoded_title = quote(sheet_title)
            append_url = f"https://sheets.googleapis.com/v1/spreadsheets/{spreadsheet_id}/values/{encoded_title}:append?valueInputOption=USER_ENTERED"
            headers = {
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json"
            }
            row_data = [
                timestamp_str,
                username,
                email,
                user_id,
                category,
                feedback,
                tab,
                route,
                screenshot_url,
                browser or "",
                device or "",
                "New",
                ""
            ]
            res = requests.post(append_url, headers=headers, json={"values": [row_data]}, timeout=10)
            if not res.ok:
                raise Exception(f"Google Sheets API response error: {res.text}")
        except Exception as sheet_err:
            print(f"[Feedback Sheets Error] Failed to write to Google Sheets: {sheet_err}")
            if blob_ref:
                try:
                    blob_ref.delete()
                except Exception as del_err:
                    print(f"[Feedback Cleanup Warning] Failed to delete orphaned screenshot: {del_err}")
            if local_file_path and os.path.exists(local_file_path):
                try:
                    os.remove(local_file_path)
                except Exception as del_err:
                    print(f"[Feedback Cleanup Warning] Failed to delete local orphaned screenshot: {del_err}")
            raise HTTPException(status_code=500, detail="We couldn't submit your feedback right now. Please try again.")
            
    return {"status": "success", "message": "Feedback submitted successfully!"}


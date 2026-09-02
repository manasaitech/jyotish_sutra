import os
import requests
from typing import List, Optional
from google.oauth2 import service_account
from google.auth.transport.requests import Request


def get_google_sheets_credentials():
    """Retrieve Google OAuth2 service account credentials for Sheets API."""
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


def get_access_token() -> str:
    creds = get_google_sheets_credentials()
    creds.refresh(Request())
    return creds.token


def get_sheet_id_by_title(spreadsheet_id: str, sheet_title: str, access_token: str) -> Optional[int]:
    try:
        url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}"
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


def ensure_sheet_tab_exists(spreadsheet_id: str, sheet_title: str, access_token: str, headers_list: Optional[List[str]] = None) -> bool:
    """Ensures a worksheet tab exists in the spreadsheet with headers."""
    try:
        headers = {"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"}
        sheet_id = get_sheet_id_by_title(spreadsheet_id, sheet_title, access_token)
        
        if sheet_id is None:
            # Create sheet tab
            batch_url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}:batchUpdate"
            payload = {
                "requests": [
                    {
                        "addSheet": {
                            "properties": {
                                "title": sheet_title,
                                "gridProperties": {
                                    "frozenRowCount": 1
                                }
                            }
                        }
                    }
                ]
            }
            res = requests.post(batch_url, headers=headers, json=payload, timeout=10)
            if res.ok:
                data = res.json()
                for reply in data.get("replies", []):
                    if "addSheet" in reply:
                        sheet_id = reply["addSheet"]["properties"]["sheetId"]
                        break

        # Append headers if provided and range is empty
        if headers_list:
            check_url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values/'{sheet_title}'!A1:Z1"
            res_check = requests.get(check_url, headers=headers, timeout=10)
            is_empty = True
            if res_check.ok:
                val_data = res_check.json()
                if "values" in val_data and len(val_data.get("values", [])) > 0:
                    is_empty = False
                    
            if is_empty:
                append_url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values/'{sheet_title}'!A1:append?valueInputOption=USER_ENTERED"
                requests.post(append_url, headers=headers, json={"values": [headers_list]}, timeout=10)
        return True
    except Exception as e:
        print(f"[Google Sheets Ensure Tab Error] {e}")
        return False


def append_row_to_sheet(
    spreadsheet_id: str,
    sheet_title: str,
    row_values: List[str],
    headers_list: Optional[List[str]] = None
) -> bool:
    """Appends a row to a specified Google Sheet tab."""
    try:
        access_token = get_access_token()
        ensure_sheet_tab_exists(spreadsheet_id, sheet_title, access_token, headers_list)
        
        append_url = f"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values/'{sheet_title}'!A1:append?valueInputOption=USER_ENTERED"
        headers = {"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"}
        
        res = requests.post(append_url, headers=headers, json={"values": [row_values]}, timeout=10)
        if res.ok:
            print(f"[Google Sheets] Successfully appended row to '{sheet_title}' tab.")
            return True
        else:
            print(f"[Google Sheets Append Error] {res.status_code}: {res.text}")
            return False
    except Exception as e:
        print(f"[Google Sheets Error] {e}")
        return False

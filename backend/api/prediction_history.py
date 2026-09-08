"""
Prediction History API — Persistent Tab Prediction Retrieval.

Provides endpoints to retrieve previously generated predictions
for authenticated users, keyed by user_id + tab type.
This prevents unnecessary LLM calls on login/refresh/session change.
"""

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy import desc, cast, String
from sqlalchemy.dialects.postgresql import JSONB

from core.auth import require_current_user
from db import SessionLocal
from db.models.identity import User
from db.models.ai_chat import ChatSession, ChatMessage

router = APIRouter()


def _resolve_db_user_id(firebase_uid: str):
    """Resolve Firebase UID to platform.users.id (UUID). Raises 404 if not found."""
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not synchronized")
        return user.id
    finally:
        db.close()


@router.get("/predictions/history")
def get_all_prediction_history(current_user: dict = Depends(require_current_user)):
    """
    Fetch ALL previously generated tab predictions for the authenticated user.

    Returns a dict keyed by tab name, each containing:
      - initialReading: the assistant's initial analysis text
      - structuredData: structured JSON report (if available)
      - messages: follow-up conversation messages after the initial reading
      - sessionId: the chat session ID (for follow-up messages)
      - createdAt: when the prediction was first generated

    Security: user_id derived from Firebase token, never from frontend.
    """
    firebase_uid = current_user.get("uid")
    db_user_id = _resolve_db_user_id(firebase_uid)

    db = SessionLocal()
    try:
        # Find all chat sessions for this user that have messages
        sessions = (
            db.query(ChatSession)
            .filter(
                ChatSession.user_id == db_user_id,
                ChatSession.status == "active",
                ChatSession.message_count > 0,
            )
            .order_by(desc(ChatSession.updated_at))
            .all()
        )

        if not sessions:
            print(f"[PredictionHistory] No sessions found for user {firebase_uid}")
            return {"predictions": {}, "total": 0}

        # For each session, find messages and group by tab
        predictions = {}

        for session in sessions:
            messages = (
                db.query(ChatMessage)
                .filter(ChatMessage.session_id == session.id)
                .order_by(ChatMessage.created_at.asc())
                .all()
            )

            if not messages:
                continue

            # Determine the tab for this session
            # Strategy 1: Use tab_context from session (if properly set)
            # Strategy 2: Fall back to metadata->tab from first message
            session_tab = session.tab_context if session.tab_context and session.tab_context != "general" else None

            if not session_tab and messages:
                # Extract tab from first message's metadata
                first_meta = messages[0].metadata_ or {}
                session_tab = first_meta.get("tab")

            if not session_tab:
                session_tab = "overview"

            # Check if we already have a newer prediction for this tab
            if session_tab in predictions:
                existing_created = predictions[session_tab].get("_created_at_raw")
                current_created = messages[0].created_at if messages else None
                if existing_created and current_created and existing_created >= current_created:
                    continue  # Keep the newer one

            # Find the initial reading (first assistant message)
            initial_reading = ""
            structured_data = None
            follow_up_messages = []
            found_initial = False

            for msg in messages:
                if not found_initial and msg.role == "assistant":
                    initial_reading = msg.content
                    meta = msg.metadata_ or {}
                    if "structured" in meta and meta["structured"]:
                        structured_data = meta["structured"]
                    found_initial = True
                elif found_initial:
                    follow_up_messages.append({
                        "role": msg.role,
                        "content": msg.content,
                        "metadata": msg.metadata_ or {},
                        "created_at": msg.created_at.isoformat() if msg.created_at else None,
                    })

            if initial_reading:
                predictions[session_tab] = {
                    "initialReading": initial_reading,
                    "structuredData": structured_data,
                    "messages": follow_up_messages,
                    "sessionId": str(session.id),
                    "createdAt": messages[0].created_at.isoformat() if messages[0].created_at else None,
                    "_created_at_raw": messages[0].created_at,  # internal, stripped before response
                }

        # Strip internal fields before returning
        for tab_key in predictions:
            predictions[tab_key].pop("_created_at_raw", None)

        print(f"[PredictionHistory] Found {len(predictions)} tab predictions for user {firebase_uid}: {list(predictions.keys())}")
        return {"predictions": predictions, "total": len(predictions)}

    except HTTPException:
        raise
    except Exception as e:
        print(f"[PredictionHistory] Error fetching history: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch prediction history: {str(e)}")
    finally:
        db.close()


@router.get("/predictions/history/{tab}")
def get_tab_prediction_history(tab: str, current_user: dict = Depends(require_current_user)):
    """
    Fetch the latest prediction + follow-up messages for a specific tab
    for the authenticated user.

    Security: user_id derived from Firebase token, never from frontend.
    """
    firebase_uid = current_user.get("uid")
    db_user_id = _resolve_db_user_id(firebase_uid)

    db = SessionLocal()
    try:
        # Strategy: Find sessions for this user where tab_context matches OR
        # messages have metadata->tab matching the requested tab.
        # We try tab_context first, then fall back to message metadata search.

        # 1. Try finding session with proper tab_context
        session = (
            db.query(ChatSession)
            .filter(
                ChatSession.user_id == db_user_id,
                ChatSession.tab_context == tab,
                ChatSession.status == "active",
                ChatSession.message_count > 0,
            )
            .order_by(desc(ChatSession.updated_at))
            .first()
        )

        # 2. Fallback: search messages with metadata->tab for sessions with tab_context="general"
        if not session:
            general_sessions = (
                db.query(ChatSession)
                .filter(
                    ChatSession.user_id == db_user_id,
                    ChatSession.status == "active",
                    ChatSession.message_count > 0,
                )
                .order_by(desc(ChatSession.updated_at))
                .all()
            )

            for gs in general_sessions:
                first_msg = (
                    db.query(ChatMessage)
                    .filter(ChatMessage.session_id == gs.id)
                    .order_by(ChatMessage.created_at.asc())
                    .first()
                )
                if first_msg:
                    msg_tab = (first_msg.metadata_ or {}).get("tab")
                    if msg_tab == tab:
                        session = gs
                        break

        if not session:
            return {"found": False, "tab": tab, "prediction": None}

        # Fetch all messages for this session
        messages = (
            db.query(ChatMessage)
            .filter(ChatMessage.session_id == session.id)
            .order_by(ChatMessage.created_at.asc())
            .all()
        )

        if not messages:
            return {"found": False, "tab": tab, "prediction": None}

        # Extract initial reading and follow-up
        initial_reading = ""
        structured_data = None
        follow_up_messages = []
        found_initial = False

        for msg in messages:
            if not found_initial and msg.role == "assistant":
                initial_reading = msg.content
                meta = msg.metadata_ or {}
                if "structured" in meta and meta["structured"]:
                    structured_data = meta["structured"]
                found_initial = True
            elif found_initial:
                follow_up_messages.append({
                    "role": msg.role,
                    "content": msg.content,
                    "metadata": msg.metadata_ or {},
                    "created_at": msg.created_at.isoformat() if msg.created_at else None,
                })

        if not initial_reading:
            return {"found": False, "tab": tab, "prediction": None}

        return {
            "found": True,
            "tab": tab,
            "prediction": {
                "initialReading": initial_reading,
                "structuredData": structured_data,
                "messages": follow_up_messages,
                "sessionId": str(session.id),
                "createdAt": messages[0].created_at.isoformat() if messages[0].created_at else None,
            },
        }

    except HTTPException:
        raise
    except Exception as e:
        print(f"[PredictionHistory] Error fetching tab history: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch tab prediction: {str(e)}")
    finally:
        db.close()

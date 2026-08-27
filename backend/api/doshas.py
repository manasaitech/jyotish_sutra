from typing import Optional, Dict, Any
from fastapi import APIRouter, HTTPException, Header
from pydantic import BaseModel

from services.memory.session import session_store
from services.astrology.chart_resolver import resolve_chart_data
from backend.astrology.dosha_reasoning import compute_doshas
from core.auth import verify_firebase_token
from db import SessionLocal
from db.models.identity import User, UserPreference
from sqlalchemy.orm.attributes import flag_modified
from core.constants import FREE_PREDICTION_LIMIT_ENABLED
from api.auth import get_user_subscription_tier

router = APIRouter()

class DoshaTimelineRequest(BaseModel):
    session_id: str
    user_id: Optional[str] = None
    birth_details: Optional[Dict[str, Any]] = None
    chart_data: Optional[Dict[str, Any]] = None

@router.post("/dosha-timeline")
def get_dosha_timeline(req: DoshaTimelineRequest, authorization: Optional[str] = Header(None)):
    try:
        # Resolve authenticated user_id from token if present
        if not req.user_id:
            if authorization and authorization.startswith("Bearer "):
                token = authorization.split(" ")[1]
                try:
                    claims = verify_firebase_token(token)
                    if claims and "uid" in claims:
                        req.user_id = claims["uid"]
                except Exception as e:
                    print(f"[Dosha] Token verification failed: {e}")

        # Check session cache first
        session = session_store.get_session(req.session_id)
        is_new_prediction = True
        if session and "precomputed_dosha_timeline" in session:
            is_new_prediction = False

        prediction_count = 0
        if req.user_id:
            db = SessionLocal()
            try:
                db_user = db.query(User).filter(User.firebase_uid == req.user_id).first()
                if not db_user:
                    db_user = db.query(User).filter(User.id == req.user_id).first()
                if db_user:
                    prefs = db.query(UserPreference).filter(UserPreference.user_id == db_user.id).first()
                    if prefs:
                        if not prefs.custom_settings:
                            prefs.custom_settings = {}
                        
                        current_count = prefs.custom_settings.get("prediction_requests_used", 0)

                        # Check entitlement for both cached and new predictions
                        user_tier = get_user_subscription_tier(db, db_user.id)
                        if FREE_PREDICTION_LIMIT_ENABLED and user_tier == "free" and current_count >= 3:
                            raise HTTPException(
                                status_code=403,
                                detail="You've used your 3 free predictions. Upgrade to continue exploring Jyotisha Sutra."
                            )

                        if is_new_prediction:
                            current_count += 1
                            prefs.custom_settings["prediction_requests_used"] = current_count
                            flag_modified(prefs, "custom_settings")
                            db.commit()
                            print(f"[Prediction Counter] Incremented count to {current_count} for Doshas for user {db_user.email}")
                        
                        prediction_count = current_count
            finally:
                db.close()

        if not is_new_prediction:
            print(f"[DoshaTimeline API] Returning cached/precomputed timeline for session: {req.session_id}")
            return {
                "report": session["precomputed_dosha_timeline"],
                "prediction_requests_used": prediction_count
            }

        chart_data, birth_details = resolve_chart_data(
            session_id=req.session_id,
            user_id=req.user_id,
            req_birth_details=req.birth_details,
            req_chart_data=req.chart_data,
        )

        if not chart_data or not isinstance(chart_data, dict) or not chart_data.get("planets"):
            raise HTTPException(
                status_code=404,
                detail="Natal chart data not found for session. Please enter birth details first."
            )

        session = session_store.get_session(req.session_id)
        computed = session.get("computed_analyses") or chart_data.get("computed")
        if not computed:
            from services.astrology.prakriti import estimate_prakriti
            from services.astrology.elements import calculate_element_distribution
            from services.astrology.lucky import calculate_lucky_attributes
            from services.astrology.planet_ranking import rank_planets
            from services.astrology.remedies_calc import generate_remedy_data

            prakriti = estimate_prakriti(chart_data)
            elements = calculate_element_distribution(chart_data)
            lucky = calculate_lucky_attributes(chart_data)
            rankings = rank_planets(chart_data)
            remedies = generate_remedy_data(chart_data, rankings)
            computed = {
                "prakriti": prakriti,
                "elements": elements,
                "lucky": lucky,
                "planet_rankings": rankings,
                "remedy_data": remedies,
            }
            session["computed_analyses"] = computed

        dosha_data = compute_doshas(chart_data, computed)
        session["precomputed_dosha_timeline"] = dosha_data
        return {
            "report": dosha_data,
            "prediction_requests_used": prediction_count
        }

    except HTTPException:
        raise
    except Exception as e:
        print(f"[DoshaTimeline Error] {e}")
        raise HTTPException(status_code=500, detail=f"Failed to calculate Dosha timeline: {str(e)}")

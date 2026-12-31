"""
Tab-scoped Chat Endpoint.

Handles domain-specific chat by selecting the appropriate system prompt
and context builder based on the active tab.
"""
import re
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends
from models.request import TabChatRequest
from models.response import ChatResponse
from services.memory.session import session_store
from services.memory.profile_store import profile_store
from services.astrology.chart_resolver import resolve_chart_data
from services.rag.bg_16 import BG16Pipeline
from services.prompts.tabs import get_tab_system_prompt, build_tab_context
from services.llm.factory import LLMFactory
from core.auth import get_current_user
from db import SessionLocal
from db.models.identity import User, UserPreference
from sqlalchemy.orm.attributes import flag_modified
from core.constants import FREE_PREDICTION_LIMIT_ENABLED
from api.auth import get_user_subscription_tier


router = APIRouter()

# RAG pipeline (reused for spiritual tab)
rag_pipeline = BG16Pipeline()


@router.post("/tab-chat", response_model=ChatResponse)
def handle_tab_chat(req: TabChatRequest, current_user: Optional[dict] = Depends(get_current_user)):
    try:
        firebase_uid = current_user.get("uid") if current_user else None
        is_guest = current_user is None
        if current_user:
            db = SessionLocal()
            try:
                db_user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
                if not db_user:
                    raise HTTPException(status_code=404, detail="User not synchronized")
                if not req.user_id:
                    req.user_id = str(db_user.id)
            finally:
                db.close()
        else:
            req.user_id = req.user_id or f"guest_{req.session_id}"

        chart_data, birth_details = resolve_chart_data(
            session_id=req.session_id,
            user_id=req.user_id,
            req_birth_details=req.birth_details,
            req_chart_data=req.chart_data,
        )

        # For matching tab, birth_details might contain person_a and person_b
        if req.tab == "matching" and req.birth_details and "person_a" in req.birth_details and "person_b" in req.birth_details:
            try:
                from models.request import PersonMatchInput
                from api.matching import resolve_person_chart
                from services.astrology.kundli_matching import calculate_kundli_matching

                p_a = PersonMatchInput(**req.birth_details["person_a"]) if isinstance(req.birth_details["person_a"], dict) else req.birth_details["person_a"]
                p_b = PersonMatchInput(**req.birth_details["person_b"]) if isinstance(req.birth_details["person_b"], dict) else req.birth_details["person_b"]
                chart_a, name_a = resolve_person_chart(p_a)
                chart_b, name_b = resolve_person_chart(p_b)
                if chart_a and chart_b:
                    matching_result = calculate_kundli_matching(chart_a, chart_b, name_a, name_b)
                    chart_data = {"mode": "matching", "matching": matching_result}
                    birth_details = req.birth_details
            except Exception as match_err:
                print(f"[TabChat] Kundli matching resolution warning: {match_err}")

        print(f"[TabChat] Incoming request: tab={req.tab}, is_initial={req.is_initial}, guest={is_guest}, message={req.message}")
        session = session_store.get_session(req.session_id)
        from services.memory.chat_store import chat_store
        history = session.setdefault("guest_chat_history", []) if is_guest else chat_store.get_history(req.session_id)

        if not chart_data:
            return {
                "response": "🙏 Please provide your birth details first so I can generate your chart.",
                "session_count": 0,
            }

        profile = birth_details or session.get("profile")
        mode = chart_data.get("mode", "exact")

        computed = session.get("computed_analyses") or chart_data.get("computed")
        if not computed and mode == "exact":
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

        # Determine if this is the initial tab overview reading or a follow-up user chat question
        is_initial = bool(
            req.is_initial is True
            or (req.is_initial is None and (req.message.startswith("Provide a detailed") or len(history) == 0))
        )

        # 1. Fetch current prediction usage and tier
        prediction_count = 0
        user_tier = "free"
        if is_guest:
            prediction_count = int(session.get("guest_prediction_count") or 0)
        else:
            db = SessionLocal()
            try:
                db_user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
                if db_user:
                    prefs = db.query(UserPreference).filter(UserPreference.user_id == db_user.id).first()
                    if prefs and prefs.custom_settings:
                        prediction_count = prefs.custom_settings.get("prediction_requests_used", 0)
                    user_tier = get_user_subscription_tier(db, db_user.id)
            finally:
                db.close()

        # 2. Check if the exact user prompt was already asked in this session to prevent duplicate LLM calls
        if len(history) > 0:
            for idx, msg in enumerate(history):
                if msg.get("role") == "user" and msg.get("content", "").strip() == req.message.strip():
                    # Look at next assistant message
                    if idx + 1 < len(history) and history[idx + 1].get("role") == "assistant":
                        cached_msg = history[idx + 1]
                        cached_struct = cached_msg.get("metadata", {}).get("structured")
                        print(f"[TabChat] Returning cached response for prompt='{req.message}' from history.")
                        return {
                            "response": cached_msg.get("content"),
                            "structured": cached_struct,
                            "session_count": len(history),
                            "prediction_requests_used": prediction_count,
                        }

        # 3. Entitlement & Free-Query Enforcement
        # Doshas and Matching tabs are always free and never consume a query.
        is_exempt = req.tab in ("doshas", "matching")

        if not is_exempt and FREE_PREDICTION_LIMIT_ENABLED and user_tier == "free":
            if prediction_count >= 3:
                limit_msg = (
                    "You've used your 3 free guest predictions. Sign in or create a free account to continue exploring JyotishaSutra AI."
                    if is_guest
                    else "You've used your 3 free predictions. Upgrade to continue exploring Jyotisha Sutra."
                )
                raise HTTPException(
                    status_code=403,
                    detail=limit_msg,
                )

            if is_guest:
                prediction_count += 1
                session["guest_prediction_count"] = prediction_count
            else:
                # Increment and commit query consumption
                db = SessionLocal()
                try:
                    db_user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
                    if db_user:
                        prefs = db.query(UserPreference).filter(UserPreference.user_id == db_user.id).first()
                        if prefs:
                            if not prefs.custom_settings:
                                prefs.custom_settings = {}
                            prediction_count += 1
                            prefs.custom_settings["prediction_requests_used"] = prediction_count
                            flag_modified(prefs, "custom_settings")
                            db.commit()
                            print(f"[Prediction Counter] Incremented count to {prediction_count} for user {db_user.email}")
                finally:
                    db.close()

        # Construct granular tab key for precise persistent history restoration
        full_tab = req.tab
        if req.tab == "career" and req.sub_tab:
            full_tab = f"career_{req.sub_tab}"
        elif req.tab == "marriage" and req.relationship_type:
            full_tab = f"marriage_{req.relationship_type}"

        # ── Structured JSON Pipeline (enterprise mode) ──
        # For structured-enabled tabs on initial reads, attempt the structured analysis pipeline.
        # If it succeeds, we return structured JSON alongside a fallback markdown summary.
        # If it fails, we fall through to the existing markdown prose pipeline.
        from services.prompts.structured_schema import is_structured_enabled

        structured_result = None
        latency_ms = None
        if is_initial and is_structured_enabled(req.tab) and mode == "exact" and user_tier != "free":
            try:
                from services.prompts.structured_analysis import run_structured_analysis
                import time
                start_time = time.time()
                structured_result = run_structured_analysis(
                    chart_data=chart_data,
                    profile=profile,
                    computed=computed,
                    section_ids=[req.tab],
                    history=history,
                )
                latency_ms = int((time.time() - start_time) * 1000)
            except Exception as struct_err:
                print(f"[TabChat] Structured pipeline failed, falling back to markdown: {struct_err}")
                structured_result = None

            if structured_result is not None:
                # Build a fallback markdown summary from the structured data for backward compatibility
                fallback_text = _structured_to_markdown_fallback(structured_result)

                from utils.trust_note import append_trust_note
                fallback_text = append_trust_note(fallback_text)

                # Save chat turn to session history
                chat_store.add_message(req.session_id, req.user_id, "user", req.message, metadata={"tab": full_tab}, tab_context=full_tab)
                chat_store.add_message(req.session_id, req.user_id, "assistant", fallback_text, latency_ms=latency_ms, metadata={"structured": structured_result, "tab": full_tab}, tab_context=full_tab)

                # Log to AI Analytics
                try:
                    from api.chat import log_ai_request_to_db
                    log_ai_request_to_db(req.user_id, req.session_id, req.message, fallback_text, latency_ms)
                except Exception as e:
                    print(f"[TabChat] Failed to log structured analytics: {e}")

                return {
                    "response": fallback_text,
                    "structured": structured_result,
                    "session_count": len(chat_store.get_history(req.session_id)),
                    "prediction_requests_used": prediction_count,
                }

        # ── Standard Markdown Prose Pipeline (existing behavior) ──
        # Use Prashna/Partial initial prompt ONLY for overview tab initial reading
        if mode == "prashna" and req.tab == "overview" and is_initial:
            from services.prompts.prashna import get_prashna_prompt
            from services.astrology.prashna_engine import format_prashna_context
            system_prompt = get_prashna_prompt("prashna")
            user_prompt = format_prashna_context(chart_data, profile)
        elif mode == "partial" and req.tab == "overview" and is_initial:
            from services.prompts.prashna import get_prashna_prompt
            from services.astrology.partial_horoscope_engine import format_partial_horoscope_context
            system_prompt = get_prashna_prompt("partial")
            user_prompt = format_partial_horoscope_context(chart_data, profile)
        else:
            # Get domain-specific system prompt
            system_prompt = get_tab_system_prompt(req.tab, is_initial=is_initial, sub_tab=req.sub_tab)

            # Build domain-specific user context
            passages = None
            if req.tab == "spiritual":
                passages = rag_pipeline.search_wisdom(req.message, top_k=2)

            user_prompt = build_tab_context(
                tab=req.tab,
                query=req.message,
                chart_data=chart_data,
                profile=profile,
                birth_details=birth_details,
                session=session,
                history=history,
                computed=computed,
                passages=passages,
                relationship_type=req.relationship_type,
                sub_tab=req.sub_tab,
                matching_result=chart_data.get("matching") if isinstance(chart_data, dict) and chart_data.get("mode") == "matching" else None,
            )

        # Invoke LLM
        client = LLMFactory.get_client()
        api_key = session.get("key")
        if api_key:
            client.api_key = api_key

        from utils.trust_note import append_trust_note

        target_tokens = 4000
        import time
        start_time = time.time()
        response_text = client.generate(system_prompt, user_prompt, max_tokens=target_tokens)
        latency_ms = int((time.time() - start_time) * 1000)
        response_text = append_trust_note(response_text)

        # Log to AI Analytics (authenticated users)
        if not is_guest:
            try:
                from api.chat import log_ai_request_to_db
                log_ai_request_to_db(req.user_id, req.session_id, user_prompt, response_text, latency_ms)
            except Exception as e:
                print(f"[TabChat] Failed to log prose analytics: {e}")

        # Save chat turn to session history with full_tab key (only if not an error response)
        from api.prediction_history import is_error_message
        if not is_error_message(response_text):
            if is_guest:
                guest_history = session.setdefault("guest_chat_history", [])
                guest_history.append({"role": "user", "content": req.message, "metadata": {"tab": full_tab}})
                guest_history.append({"role": "assistant", "content": response_text, "metadata": {"tab": full_tab}})
                session_count = len(guest_history)
            else:
                chat_store.add_message(req.session_id, req.user_id, "user", req.message, metadata={"tab": full_tab}, tab_context=full_tab)
                chat_store.add_message(req.session_id, req.user_id, "assistant", response_text, latency_ms=latency_ms, metadata={"tab": full_tab}, tab_context=full_tab)
                session_count = len(chat_store.get_history(req.session_id))
        else:
            print(f"[TabChat] Skipping chat persistence for failed error response: {response_text[:100]}")
            session_count = len(session.get("guest_chat_history", [])) if is_guest else len(chat_store.get_history(req.session_id))

        return {
            "response": response_text,
            "session_count": session_count,
            "prediction_requests_used": prediction_count,
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


def _structured_to_markdown_fallback(structured: dict) -> str:
    """
    Convert a structured report JSON into a simple markdown summary string.
    Used as the `response` field for backward compatibility with older frontend versions
    and follow-up chat context.
    """
    try:
        report = structured.get("report", {})
        parts = []

        # ── Handle Doshas Tab Formatting ──
        if "ongoing" in report or "completed" in report or "upcoming" in report:
            summary = report.get("summary", {})
            parts.append("### KEY DISCOVERIES")
            ongoing = report.get("ongoing", [])
            upcoming = report.get("upcoming", [])
            
            count = 0
            if ongoing:
                for d in ongoing[:3]:
                    parts.append(f"- **Active {d.get('name', 'Dosha')}**: {d.get('practical_impact', 'Vulnerability detected')}.")
                    count += 1
            if upcoming and count < 4:
                for d in upcoming[:(4-count)]:
                    parts.append(f"- **Upcoming {d.get('name', 'Dosha')}**: Activating {d.get('expected_start', 'soon')}.")
            
            parts.append("\n### WHY THIS MATTERS")
            parts.append(f"Vedic analysis indicates {summary.get('total_detected', 0)} total dosha configurations in the natal chart, with {summary.get('ongoing', 0)} currently active.")
            
            parts.append("\n### CURRENT STATUS")
            parts.append("Active and requiring awareness.")

            parts.append("\n### TIMELINE")
            if ongoing:
                parts.append(f"- Current period: {ongoing[0].get('name')} active through {ongoing[0].get('expected_end', 'transition')}")
            else:
                parts.append("- Stable transit alignment")

            parts.append("\n### GUIDANCE")
            for d in (ongoing + upcoming)[:2]:
                remedies = d.get("remedies", {})
                if remedies.get("practical"):
                    parts.append(f"- *Practical:* {remedies.get('practical')[0]}")
                elif remedies.get("spiritual"):
                    parts.append(f"- *Spiritual:* {remedies.get('spiritual')[0]}")

            disclaimer = report.get("disclaimer", "")
            if disclaimer:
                parts.append(f"\n*{disclaimer}*")
            return "\n".join(parts)

        # ── Handle General Structured Tabs ──
        # 1. KEY DISCOVERIES
        parts.append("### What to pay attention to")
        discoveries = []
        for section in report.get("sections", []):
            for row in section.get("table", []):
                finding = row.get("primaryFinding", "")
                details = row.get("details", "")
                if finding and details:
                    discoveries.append(f"- **{finding}**: {details}")
        
        if discoveries:
            parts.extend(discoveries[:5])
        else:
            parts.append("- **General Chart Alignment**: No specific discoveries recorded.")
 
        # 2. WHY THIS MATTERS
        parts.append("\n### Understanding your chart")
        reasons = []
        for section in report.get("sections", []):
            if section.get("summary"):
                reasons.append(section.get("summary"))
        if not reasons and report.get("executiveSummary"):
            reasons.append(report.get("executiveSummary"))
        
        if reasons:
            parts.append(" ".join(reasons))
        else:
            parts.append("The active combination of house lords and transits shapes this domain's core focus.")
 
        # 3. CURRENT STATUS
        parts.append("\n### Current influence")
        parts.append("Active / Influencing current lifecycle")
 
        # 4. TIMELINE
        parts.append("\n### Over the next few months")
        timelines = []
        for section in report.get("sections", []):
            for row in section.get("table", []):
                reason = row.get("astrologicalReason", "")
                if "[" in reason and "]" in reason:
                    # Try to parse timeline bracket
                    match = re.search(r'\[(.*?)\]', reason)
                    if match:
                        timelines.append(f"- Focus Period: {match.group(1)}")
        
        upcoming = report.get("upcomingPeriods", [])
        for p in upcoming[:2]:
            if p.get("period"):
                timelines.append(f"- {p.get('period')}: {p.get('effect')}")
 
        if timelines:
            parts.extend(timelines[:2])
        else:
            parts.append("- Transition windows active based on Vimshottari dasha schedule")
 
        # 5. GUIDANCE
        parts.append("\n### Practical guidance")
        guidance = []
        for section in report.get("sections", []):
            for row in section.get("table", []):
                for act in row.get("recommendedActions", []):
                    if act:
                        guidance.append(f"- {act}")
        for rec in report.get("overallRecommendations", []):
            if rec:
                guidance.append(f"- {rec}")
        
        if guidance:
            parts.extend(guidance[:3])
        else:
            parts.append("- Prioritize self-awareness and alignment with current planetary energies.")
 
        disclaimer = report.get("disclaimer", "")
        if disclaimer:
            parts.append(f"\n*{disclaimer}*")
 
        return "\n".join(parts)
    except Exception as e:
        print(f"[Fallback Markdown Error] {e}")
        return "Analysis complete. Please view the structured report."


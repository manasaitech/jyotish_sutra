"""
Tab-scoped Chat Endpoint (Standard JSON + Real-Time SSE Streaming).

Handles domain-specific chat by selecting the appropriate system prompt
and context builder based on the active tab.
"""
import json
import re
import threading
import time
from typing import Any, Dict, Optional
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import StreamingResponse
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


def _sse_event(event: str, payload: Dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _persist_chat_turn(
    *,
    is_guest: bool,
    session: Dict[str, Any],
    session_id: str,
    user_id: str,
    full_tab: str,
    user_message: str,
    response_text: str,
    user_prompt: str,
    latency_ms: int,
    structured_result: Optional[dict] = None,
) -> None:
    """Persist completed chat turn & analytics (skipped for error messages)."""
    from api.prediction_history import is_error_message
    from services.memory.chat_store import chat_store

    if is_error_message(response_text):
        print(f"[TabChat] Skipping chat persistence for failed error response: {response_text[:100]}")
        return

    msg_meta = {"tab": full_tab}
    if structured_result is not None:
        msg_meta["structured"] = structured_result

    if is_guest:
        guest_history = session.setdefault("guest_chat_history", [])
        guest_history.append({"role": "user", "content": user_message, "metadata": {"tab": full_tab}})
        guest_history.append({"role": "assistant", "content": response_text, "metadata": msg_meta})
        return

    try:
        from api.chat import log_ai_request_to_db
        log_ai_request_to_db(user_id, session_id, user_prompt, response_text, latency_ms)
    except Exception as e:
        print(f"[TabChat] Failed to log analytics: {e}")

    chat_store.add_message(session_id, user_id, "user", user_message, metadata={"tab": full_tab}, tab_context=full_tab)
    chat_store.add_message(session_id, user_id, "assistant", response_text, latency_ms=latency_ms, metadata=msg_meta, tab_context=full_tab)


def _prepare_tab_chat_context(req: TabChatRequest, current_user: Optional[dict]) -> Dict[str, Any]:
    """Resolve user tier, chart data, history cache, quota, and prompts in one consolidated pass."""
    from services.memory.chat_store import chat_store

    firebase_uid = current_user.get("uid") if current_user else None
    is_guest = current_user is None
    prediction_count = 0
    user_tier = "free"

    if current_user:
        db = SessionLocal()
        try:
            db_user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
            if not db_user:
                raise HTTPException(status_code=404, detail="User not synchronized")
            if not req.user_id:
                req.user_id = str(db_user.id)
            prefs = db.query(UserPreference).filter(UserPreference.user_id == db_user.id).first()
            if prefs and prefs.custom_settings:
                prediction_count = prefs.custom_settings.get("prediction_requests_used", 0)
            user_tier = get_user_subscription_tier(db, db_user.id)
        finally:
            db.close()
    else:
        req.user_id = req.user_id or f"guest_{req.session_id}"

    chart_data, birth_details = resolve_chart_data(
        session_id=req.session_id,
        user_id=req.user_id,
        req_birth_details=req.birth_details,
        req_chart_data=req.chart_data,
        persist=(req.is_initial is not False),
    )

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
    history = session.setdefault("guest_chat_history", []) if is_guest else chat_store.get_history(req.session_id)
    if is_guest:
        prediction_count = int(session.get("guest_prediction_count") or 0)

    if not chart_data:
        return {
            "early_response": {
                "response": "🙏 Please provide your birth details first so I can generate your chart.",
                "session_count": 0,
            }
        }

    # Check exact prompt cache in history before consuming quota or calling any LLM
    if len(history) > 0:
        req_msg_stripped = req.message.strip()
        for idx, msg in enumerate(history):
            if msg.get("role") == "user" and msg.get("content", "").strip() == req_msg_stripped:
                if idx + 1 < len(history) and history[idx + 1].get("role") == "assistant":
                    cached_msg = history[idx + 1]
                    cached_struct = cached_msg.get("metadata", {}).get("structured")
                    print(f"[TabChat] Returning cached response for prompt='{req.message}' from history.")
                    return {
                        "early_response": {
                            "response": cached_msg.get("content"),
                            "structured": cached_struct,
                            "session_count": len(history),
                            "prediction_requests_used": prediction_count,
                        }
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

    is_initial = bool(
        req.is_initial is True
        or (req.is_initial is None and (req.message.startswith("Provide a detailed") or len(history) == 0))
    )

    is_exempt = req.tab in ("doshas", "matching")
    if not is_exempt and FREE_PREDICTION_LIMIT_ENABLED and user_tier == "free":
        if prediction_count >= 3:
            limit_msg = (
                "You've used your 3 free guest predictions. Sign in or create a free account to continue exploring JyotishaSutra AI."
                if is_guest
                else "You've used your 3 free predictions. Upgrade to continue exploring Jyotisha Sutra."
            )
            raise HTTPException(status_code=403, detail=limit_msg)

        if is_guest:
            prediction_count += 1
            session["guest_prediction_count"] = prediction_count
        else:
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

    full_tab = req.tab
    if req.tab == "career" and req.sub_tab:
        full_tab = f"career_{req.sub_tab}"
    elif req.tab == "marriage" and req.relationship_type:
        full_tab = f"marriage_{req.relationship_type}"

    # Build prompt inputs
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
        system_prompt = get_tab_system_prompt(req.tab, is_initial=is_initial, sub_tab=req.sub_tab)
        passages = rag_pipeline.search_wisdom(req.message, top_k=2) if req.tab == "spiritual" else None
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

    return {
        "early_response": None,
        "is_guest": is_guest,
        "user_tier": user_tier,
        "prediction_count": prediction_count,
        "session": session,
        "history": history,
        "chart_data": chart_data,
        "profile": profile,
        "computed": computed,
        "mode": mode,
        "is_initial": is_initial,
        "full_tab": full_tab,
        "system_prompt": system_prompt,
        "user_prompt": user_prompt,
    }


@router.post("/tab-chat", response_model=ChatResponse)
def handle_tab_chat(req: TabChatRequest, current_user: Optional[dict] = Depends(get_current_user)):
    try:
        ctx = _prepare_tab_chat_context(req, current_user)
        if ctx.get("early_response") is not None:
            return ctx["early_response"]

        is_initial = ctx["is_initial"]
        mode = ctx["mode"]
        user_tier = ctx["user_tier"]
        full_tab = ctx["full_tab"]
        session = ctx["session"]
        history = ctx["history"]
        prediction_count = ctx["prediction_count"]

        from services.prompts.structured_schema import is_structured_enabled
        if is_initial and is_structured_enabled(req.tab) and mode == "exact" and user_tier != "free":
            structured_result = None
            latency_ms = None
            try:
                from services.prompts.structured_analysis import run_structured_analysis
                start_time = time.time()
                structured_result = run_structured_analysis(
                    chart_data=ctx["chart_data"],
                    profile=ctx["profile"],
                    computed=ctx["computed"],
                    section_ids=[req.tab],
                    history=history,
                )
                latency_ms = int((time.time() - start_time) * 1000)
            except Exception as struct_err:
                print(f"[TabChat] Structured pipeline failed, falling back to markdown: {struct_err}")
                structured_result = None

            if structured_result is not None:
                from utils.trust_note import append_trust_note
                fallback_text = append_trust_note(_structured_to_markdown_fallback(structured_result))
                _persist_chat_turn(
                    is_guest=ctx["is_guest"],
                    session=session,
                    session_id=req.session_id,
                    user_id=req.user_id,
                    full_tab=full_tab,
                    user_message=req.message,
                    response_text=fallback_text,
                    user_prompt=req.message,
                    latency_ms=latency_ms or 0,
                    structured_result=structured_result,
                )
                return {
                    "response": fallback_text,
                    "structured": structured_result,
                    "session_count": len(history) + 2,
                    "prediction_requests_used": prediction_count,
                }

        client = LLMFactory.get_client()
        if hasattr(client, "prefer_fast") and not is_initial:
            client.prefer_fast = True
        api_key = session.get("key")
        if api_key:
            client.api_key = api_key

        from utils.trust_note import append_trust_note
        prev_history_len = len(history)
        target_tokens = 1100 if not is_initial else 4000
        start_time = time.time()
        response_text = client.generate(ctx["system_prompt"], ctx["user_prompt"], max_tokens=target_tokens)
        latency_ms = int((time.time() - start_time) * 1000)
        response_text = append_trust_note(response_text)

        from api.prediction_history import is_error_message
        _persist_chat_turn(
            is_guest=ctx["is_guest"],
            session=session,
            session_id=req.session_id,
            user_id=req.user_id,
            full_tab=full_tab,
            user_message=req.message,
            response_text=response_text,
            user_prompt=ctx["user_prompt"],
            latency_ms=latency_ms,
        )
        session_count = (
            prev_history_len
            if is_error_message(response_text)
            else (len(history) if ctx["is_guest"] else prev_history_len + 2)
        )

        return {
            "response": response_text,
            "session_count": session_count,
            "prediction_requests_used": prediction_count,
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/tab-chat/stream")
def handle_tab_chat_stream(req: TabChatRequest, current_user: Optional[dict] = Depends(get_current_user)):
    """Stream interactive chat tokens via Server-Sent Events (SSE) for low-latency ChatGPT-style typing."""
    try:
        ctx = _prepare_tab_chat_context(req, current_user)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    def event_stream():
        try:
            early = ctx.get("early_response")
            if early is not None:
                text = str(early.get("response") or "")
                if text:
                    yield _sse_event("token", {"text": text})
                yield _sse_event("done", early)
                return

            is_initial = ctx["is_initial"]
            full_tab = ctx["full_tab"]
            session = ctx["session"]
            history = ctx["history"]
            prev_history_len = len(history)
            prediction_count = ctx["prediction_count"]

            client = LLMFactory.get_client()
            if hasattr(client, "prefer_fast"):
                client.prefer_fast = True
            api_key = session.get("key")
            if api_key:
                client.api_key = api_key

            from utils.trust_note import append_trust_note
            target_tokens = 1100 if not is_initial else 2800
            start_time = time.time()
            parts = []

            if hasattr(client, "stream_generate"):
                for chunk in client.stream_generate(
                    ctx["system_prompt"],
                    ctx["user_prompt"],
                    max_tokens=target_tokens,
                    fast_chat=True,
                ):
                    if chunk:
                        parts.append(chunk)
                        yield _sse_event("token", {"text": chunk})
            else:
                generated = client.generate(ctx["system_prompt"], ctx["user_prompt"], max_tokens=target_tokens)
                if generated:
                    parts.append(generated)
                    yield _sse_event("token", {"text": generated})

            accumulated = "".join(parts)
            final_text = append_trust_note(accumulated)
            if len(final_text) > len(accumulated):
                trailing = final_text[len(accumulated):]
                yield _sse_event("token", {"text": trailing})

            latency_ms = int((time.time() - start_time) * 1000)

            if ctx["is_guest"]:
                _persist_chat_turn(
                    is_guest=True,
                    session=session,
                    session_id=req.session_id,
                    user_id=req.user_id,
                    full_tab=full_tab,
                    user_message=req.message,
                    response_text=final_text,
                    user_prompt=ctx["user_prompt"],
                    latency_ms=latency_ms,
                )
            else:
                # Write analytics & Postgres rows asynchronously so the stream completes with zero DB wait
                threading.Thread(
                    target=_persist_chat_turn,
                    kwargs={
                        "is_guest": False,
                        "session": session,
                        "session_id": req.session_id,
                        "user_id": req.user_id,
                        "full_tab": full_tab,
                        "user_message": req.message,
                        "response_text": final_text,
                        "user_prompt": ctx["user_prompt"],
                        "latency_ms": latency_ms,
                    },
                    daemon=True,
                ).start()

            yield _sse_event(
                "done",
                {
                    "response": final_text,
                    "session_count": len(history) if ctx["is_guest"] else prev_history_len + 2,
                    "prediction_requests_used": prediction_count,
                },
            )
        except Exception as stream_err:
            yield _sse_event("error", {"detail": str(stream_err)})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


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


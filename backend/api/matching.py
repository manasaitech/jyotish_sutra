"""
Kundli Matching (Gun Milan) API Router.
"""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
import pytz
from fastapi import APIRouter, HTTPException
from models.request import KundliMatchAiReportRequest, KundliMatchRequest, PersonMatchInput
from services.astrology.horoscope import calculate_matching_horoscope_data
from services.astrology.kundli_matching import calculate_kundli_matching
from services.prompts.matching_prompt import MATCHING_SYSTEM_PROMPT, format_matching_context
from services.memory.profile_store import profile_store
from services.llm.factory import LLMFactory
from api.chart import find_timezone_offset
from backend.utils.date_parser import parse_date_str, parse_time_str

router = APIRouter()
_INDIA_TZ = pytz.timezone("Asia/Kolkata")


def resolve_matching_timezone_offset(
    lat: float,
    lon: float,
    date_str: str,
    time_str: str = "12:00:00",
) -> float:
    """Resolve historical Olson UTC offset for Matchmaking (handles pre-1945 India War Time/LMT)."""
    if 68.0 <= lon <= 89.0 and 8.0 <= lat <= 35.0:
        dt_obj = parse_date_str(date_str)
        tm_obj = parse_time_str(time_str)
        naive_dt = datetime(dt_obj.year, dt_obj.month, dt_obj.day, tm_obj.hour, tm_obj.minute, tm_obj.second)
        localized = _INDIA_TZ.localize(naive_dt, is_dst=None)
        offset = localized.utcoffset()
        if offset is not None:
            return offset.total_seconds() / 3600.0
        return 5.5
    return find_timezone_offset(lat, lon, date_str)[1]


def _has_complete_moon_data(chart_data: dict) -> bool:
    """Ensure stored chart has Moon sign, Nakshatra, and degree/longitude for exact Drik alignment."""
    if not isinstance(chart_data, dict):
        return False
    planets = chart_data.get("planets") or chart_data.get("raw_positions") or {}
    moon = planets.get("moon") if isinstance(planets, dict) else None
    meta = chart_data.get("metadata") if isinstance(chart_data.get("metadata"), dict) else {}
    if not isinstance(moon, dict):
        return False
    has_sign = bool(moon.get("sign") or meta.get("moon_sign"))
    has_nak = bool(moon.get("nakshatra") or meta.get("nakshatra"))
    has_deg = isinstance(moon.get("degree"), (int, float)) or isinstance(moon.get("longitude"), (int, float))
    return has_sign and has_nak and has_deg


def resolve_person_chart(person: PersonMatchInput) -> tuple:
    """Resolve Drik-aligned chart for Matchmaking without altering saved/other-tab charts."""
    name = person.name or "Partner"

    if person.profile_id:
        stored = profile_store.load_profile(person.profile_id)
        if stored:
            bd = stored.get("birth_details") or {}
            profile_name = bd.get("name") or bd.get("fullName") or stored.get("name") or name

            # Recompute matchmaking chart using Drik Chitra-Paksha (VP285) whenever birth_details exist
            # so Overview/D1/D9/Dasha tabs stay untouched while Matchmaking matches Drik Panchang.
            if bd.get("date_of_birth"):
                dob_str = str(bd["date_of_birth"])[:10]
                tob_str = str(bd.get("time_of_birth") or "12:00:00")
                lat = float(bd["latitude"]) if bd.get("latitude") is not None else (person.latitude if person.latitude is not None else 28.6139)
                lon = float(bd["longitude"]) if bd.get("longitude") is not None else (person.longitude if person.longitude is not None else 77.2090)
                tz_val = bd.get("timezone_offset")
                tz_offset = (
                    float(tz_val)
                    if tz_val is not None
                    else resolve_matching_timezone_offset(lat, lon, dob_str, tob_str)
                )
                dt_obj = parse_date_str(dob_str)
                tm_obj = parse_time_str(tob_str)
                chart_data = calculate_matching_horoscope_data(
                    year=dt_obj.year, month=dt_obj.month, day=dt_obj.day,
                    hour=tm_obj.hour, minute=tm_obj.minute, second=tm_obj.second,
                    lat=lat, lon=lon,
                    timezone_offset=tz_offset,
                )
                return chart_data, profile_name

            natal = stored.get("natal_chart") or stored.get("chart_response") or stored
            if isinstance(natal, dict):
                chart_data = natal.get("natal") or natal.get("chart_summary") or natal
                if _has_complete_moon_data(chart_data):
                    return chart_data, profile_name

    # Fallback: calculate from provided birth parameters
    date_str = person.date_str or "2000-01-01"
    time_str = person.time_str or "12:00:00"
    lat = person.latitude if person.latitude is not None else 28.6139
    lon = person.longitude if person.longitude is not None else 77.2090
    tz_offset = (
        person.timezone_offset
        if getattr(person, "timezone_offset", None) is not None
        else resolve_matching_timezone_offset(lat, lon, date_str, time_str)
    )

    dt_obj = parse_date_str(date_str)
    tm_obj = parse_time_str(time_str)

    chart_data = calculate_matching_horoscope_data(
        year=dt_obj.year, month=dt_obj.month, day=dt_obj.day,
        hour=tm_obj.hour, minute=tm_obj.minute, second=tm_obj.second,
        lat=lat, lon=lon,
        timezone_offset=tz_offset,
    )
    return chart_data, name


def _generate_matching_ai_report(match_result: dict) -> str:
    """Generate narrative AI compatibility report from an already-computed match_result."""
    name_a = match_result.get("person_a_name") or "Partner A"
    name_b = match_result.get("person_b_name") or "Partner B"
    context_text = format_matching_context(match_result)
    user_prompt = f"Please provide a comprehensive Vedic Kundli Matching report for {name_a} and {name_b}:\n\n{context_text}"

    client = LLMFactory.get_client()
    from utils.trust_note import append_trust_note

    try:
        ai_report = client.generate(MATCHING_SYSTEM_PROMPT, user_prompt, max_tokens=4000)
        return append_trust_note(ai_report)
    except Exception as llm_err:
        print(f"[Matching API] LLM Generation warning: {llm_err}")
        ai_report = (
            f"### 💖 Kundli Compatibility Summary\n\n"
            f"Overall Ashtakoota Score: **{match_result.get('ashtakoota', {}).get('total_score')}/36 Gunas** "
            f"({match_result.get('ashtakoota', {}).get('verdict')}).\n\n"
            f"{match_result.get('ashtakoota', {}).get('recommendation')}"
        )
        return append_trust_note(ai_report)


@router.post("/match-kundli")
def match_kundli(req: KundliMatchRequest):
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            fut_a = pool.submit(resolve_person_chart, req.person_a)
            fut_b = pool.submit(resolve_person_chart, req.person_b)
            chart_a, name_a = fut_a.result()
            chart_b, name_b = fut_b.result()

        if not chart_a or not chart_b:
            raise HTTPException(status_code=400, detail="Could not calculate birth chart for one or both partners.")

        # Run 10-point Kundli Matching engine
        match_result = calculate_kundli_matching(chart_a, chart_b, name_a, name_b)

        ai_report = _generate_matching_ai_report(match_result) if req.include_ai_report else None

        return {
            "success": True,
            "matching": match_result,
            "ai_report": ai_report,
        }
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/match-kundli/ai-report")
def generate_match_ai_report(req: KundliMatchAiReportRequest):
    """Generate the AI Master Compatibility Report on demand when the user clicks the button."""
    try:
        match_result = req.matching
        if not isinstance(match_result, dict) or not match_result.get("ashtakoota"):
            if not req.person_a or not req.person_b:
                raise HTTPException(
                    status_code=400,
                    detail="Either computed matching data or both person_a and person_b details are required.",
                )
            with ThreadPoolExecutor(max_workers=2) as pool:
                fut_a = pool.submit(resolve_person_chart, req.person_a)
                fut_b = pool.submit(resolve_person_chart, req.person_b)
                chart_a, name_a = fut_a.result()
                chart_b, name_b = fut_b.result()
            if not chart_a or not chart_b:
                raise HTTPException(status_code=400, detail="Could not calculate birth chart for one or both partners.")
            match_result = calculate_kundli_matching(chart_a, chart_b, name_a, name_b)

        ai_report = _generate_matching_ai_report(match_result)
        return {
            "success": True,
            "ai_report": ai_report,
        }
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

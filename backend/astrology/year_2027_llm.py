"""
LLM + Deterministic Jyotish Synthesis Engine for "Know Your Year: 2027".

Generates deeply personalized, chart-specific Vedic Jyotish readings
(300-500 words per section across Overview, Career, Relationship, Finance, Health,
and Conclusion) grounded in Swiss Ephemeris natal geometry:
  - Exact Lagna & House-Lord placements (1L, 2L, 5L, 7L, 10L, 11L, 6L/8L)
  - All 2027 Vimshottari Mahadasha-Antardasha shift dates
  - 2027 Slow Gochar crossings over natal signs/planets (Jupiter, Saturn, Rahu/Ketu)
  - Sade Sati / Dhaiya phase, Varshaphala Muntha/Varshesh, Eclipses & BAV Bindus

Supports provider selection:
  - "auto"   : HybridClient (Claude primary -> Groq fallback)
  - "claude" : AnthropicClient directly
  - "groq"   : GroqClient directly
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import threading
import time
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout
from pathlib import Path
from typing import Any, Dict, List, Optional

from services.astrology.planets import SIGN_LORDS, ZODIAC_SIGNS, get_planet_dignity, get_sign_name

PLANET_LABELS: Dict[str, str] = {
    "sun": "Sun (Surya)",
    "moon": "Moon (Chandra)",
    "mars": "Mars (Mangal)",
    "mercury": "Mercury (Budh)",
    "jupiter": "Jupiter (Guru)",
    "venus": "Venus (Shukra)",
    "saturn": "Saturn (Shani)",
    "rahu": "Rahu",
    "ketu": "Ketu",
}

ESSENTIAL_PLANET_ORDER = (
    "sun",
    "moon",
    "mars",
    "mercury",
    "jupiter",
    "venus",
    "saturn",
    "rahu",
    "ketu",
)

_CACHE_LOCK = threading.Lock()
_LLM_REPORT_CACHE: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()
_MAX_CACHE_ENTRIES = 128

_ENV_LOADED = False


def _ensure_env_loaded() -> None:
    """Ensure project .env keys are loaded into os.environ even when router is imported standalone."""
    global _ENV_LOADED
    if _ENV_LOADED:
        return
    try:
        from dotenv import load_dotenv

        root_dir = Path(__file__).resolve().parent.parent.parent
        for cand in (root_dir / ".env", root_dir / "backend" / ".env"):
            if cand.exists():
                load_dotenv(cand, override=False)
    except Exception:
        pass
    _ENV_LOADED = True


def _whole_house(target_sign_idx: int, ref_sign_idx: int) -> int:
    return ((target_sign_idx - ref_sign_idx) % 12) + 1


def extract_essential_planets(
    natal: Dict[str, Any],
    bav_map: Dict[str, List[int]],
    ref_sign_idx: int,
) -> List[Dict[str, Any]]:
    """Build deterministic list of all 9 natal planets with signs, houses, dignities & natal BAV points."""
    positions = natal.get("positions", {})
    moon_idx = int(natal.get("moon_sign_idx", ref_sign_idx))
    rows: List[Dict[str, Any]] = []

    for planet in ESSENTIAL_PLANET_ORDER:
        lon = float(positions.get(planet, 0.0))
        sign_idx = int(lon // 30) % 12
        deg_in_sign = round(lon % 30.0, 2)
        house_ref = _whole_house(sign_idx, ref_sign_idx)
        house_moon = _whole_house(sign_idx, moon_idx)
        dignity = get_planet_dignity(planet, lon) if planet not in ("rahu", "ketu") else "Karmic Node"
        planet_bav = bav_map.get(planet)
        bav_val = int(planet_bav[house_ref - 1]) if planet_bav and len(planet_bav) == 12 else None

        rows.append({
            "id": planet,
            "planet": PLANET_LABELS.get(planet, planet.capitalize()),
            "sign": get_sign_name(lon),
            "sign_idx": sign_idx,
            "degree": deg_in_sign,
            "house": house_ref,
            "house_from_moon": house_moon,
            "dignity": dignity,
            "natal_bav": bav_val,
        })
    return rows


def _window_for_months(months: List[Dict[str, Any]], key_houses: set[int], threshold: int = 62) -> str:
    """Pick the strongest 2-3 month contiguous window aligning with domain houses & scores."""
    scored: List[tuple[float, int, str]] = []
    for m in months:
        s = float(m["score"])
        g = m.get("gochar_houses", {})
        if g.get("jupiter") in key_houses:
            s += 9.0
        if g.get("jupiter_from_moon") in key_houses:
            s += 6.0
        if m.get("sankranti", {}).get("natal_house") in key_houses:
            s += 5.0
        ven_h = m.get("fast_transits", {}).get("venus", {}).get("natal_house")
        mar_h = m.get("fast_transits", {}).get("mars", {}).get("natal_house")
        if ven_h in key_houses or mar_h in key_houses:
            s += 4.0
        if m.get("eclipses"):
            s -= 7.0
        scored.append((s, m["month_index"], m["short_name"]))

    best = max(scored, key=lambda item: item[0])
    idx = best[1]
    nxt = min(12, idx + 1)
    prv = max(1, idx - 1)
    if idx <= 2:
        return f"{months[0]['short_name']}–{months[min(2, len(months)-1)]['short_name']} 2027"
    if nxt > idx and months[nxt - 1]["score"] >= threshold - 8:
        return f"{months[idx - 1]['short_name']}–{months[nxt - 1]['short_name']} 2027"
    return f"{months[prv - 1]['short_name']}–{months[idx - 1]['short_name']} 2027"


def _domain_score(months: List[Dict[str, Any]], houses: set[int], varsha_strength: int) -> int:
    relevant = [
        m["score"]
        for m in months
        if (
            m.get("gochar_houses", {}).get("jupiter") in houses
            or m.get("sankranti", {}).get("natal_house") in houses
            or m.get("fast_transits", {}).get("venus", {}).get("natal_house") in houses
            or m.get("fast_transits", {}).get("mars", {}).get("natal_house") in houses
        )
    ]
    base = sum(relevant) / len(relevant) if relevant else sum(m["score"] for m in months) / 12.0
    blended = (base * 0.72) + (varsha_strength * 0.28)
    return int(round(max(45, min(95, blended))))


def _status_from_score(score: int) -> str:
    if score >= 70:
        return "high_growth"
    if score >= 54:
        return "steady"
    return "caution"


def _count_words_in_section(section: Dict[str, Any], lang: str = "en") -> int:
    """Count total readable words across narrative, highlights, bullets, gain, and caution."""
    parts: List[str] = []
    for k in ("hook", "what_happens", "summary", "gain_focus", "caution_note", "year_outlook", "closing_note"):
        val = section.get(k)
        if isinstance(val, dict) and isinstance(val.get(lang), str):
            parts.append(val[lang])
    for list_key in ("detailed_reading", "highlighted_points", "bullet_points"):
        arr = section.get(list_key)
        if isinstance(arr, list):
            for entry in arr:
                if isinstance(entry, dict) and isinstance(entry.get(lang), str):
                    parts.append(entry[lang])
    for gc_key in ("gains", "cautions"):
        arr = section.get(gc_key)
        if isinstance(arr, list):
            for entry in arr:
                if isinstance(entry, dict):
                    for sub in ("field", "area", "period", "summary"):
                        sv = entry.get(sub)
                        if isinstance(sv, dict) and isinstance(sv.get(lang), str):
                            parts.append(sv[lang])
    return len(" ".join(parts).split())


def _compute_chart_signatures(
    natal: Dict[str, Any],
    essential_planets: List[Dict[str, Any]],
    dasha_2027: Dict[str, Any],
    sade_sati: Dict[str, Any],
    varshaphala: Dict[str, Any],
    months_out: List[Dict[str, Any]],
    eclipses_2027: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Compute natal house-lord placements, transit-over-natal hits, and Dasha shifts for hyper-personalization."""
    ref_idx = int(natal.get("ascendant_sign_idx", 0))
    p_by_id = {p["id"]: p for p in essential_planets}

    house_lords: Dict[int, Dict[str, Any]] = {}
    for h_num in (1, 2, 5, 6, 7, 8, 10, 11):
        sign_name = ZODIAC_SIGNS[(ref_idx + h_num - 1) % 12]
        lord_id = SIGN_LORDS[sign_name]
        l_info = p_by_id.get(lord_id, {})
        house_lords[h_num] = {
            "house": h_num,
            "sign": sign_name,
            "lord": lord_id,
            "lord_label": PLANET_LABELS.get(lord_id, lord_id.capitalize()),
            "placed_house": l_info.get("house"),
            "placed_sign": l_info.get("sign"),
            "dignity": l_info.get("dignity"),
            "bav": l_info.get("natal_bav"),
        }

    # Transit-to-Natal Conjunctions in 2027 (Jupiter in Cancer=3 / Leo=4; Saturn in Pisces=11 / Aries=0; Rahu Cap=9; Ketu Can=3)
    transit_hits: List[str] = []
    for p in essential_planets:
        s_idx = p.get("sign_idx")
        p_name = p.get("id", "").capitalize()
        if s_idx == 3:
            transit_hits.append(f"Exalted Jupiter (Jan–Jun) & Ketu activate natal {p_name} in Cancer (H{p.get('house')})")
        elif s_idx == 4:
            transit_hits.append(f"Jupiter enters Leo (Jun 26–Nov) directly over natal {p_name} (H{p.get('house')})")
        elif s_idx == 11:
            transit_hits.append(f"Saturn transits over natal {p_name} in Pisces (Jan–May, Oct–Dec, H{p.get('house')})")
        elif s_idx == 0:
            transit_hits.append(f"Saturn in Aries (Jun–Oct) crosses natal {p_name} (H{p.get('house')})")
        elif s_idx == 9:
            transit_hits.append(f"Rahu transits Capricorn over natal {p_name} (H{p.get('house')})")

    weak_bav = [p["id"].capitalize() for p in essential_planets if p.get("natal_bav") is not None and p["natal_bav"] <= 3]
    strong_bav = [p["id"].capitalize() for p in essential_planets if p.get("natal_bav") is not None and p["natal_bav"] >= 5]

    dasha_segs = dasha_2027.get("segments", [])
    dasha_timeline_str = "; ".join(
        f"{s['combination']} ({s['start']} to {s['end']})" for s in dasha_segs
    )

    return {
        "house_lords": house_lords,
        "transit_hits": transit_hits,
        "weak_bav_planets": weak_bav,
        "strong_bav_planets": strong_bav,
        "dasha_timeline_str": dasha_timeline_str,
        "sade_sati_active": bool(sade_sati.get("active")),
        "varsha_lagna": varshaphala.get("varsha_lagna"),
        "muntha_sign": varshaphala.get("muntha_sign"),
        "muntha_house": varshaphala.get("muntha_house"),
        "varshesh": varshaphala.get("varshesh_label"),
        "eclipses_summary": ", ".join(
            f"{e['kind'].capitalize()} Eclipse {e['date']} in {e['sign']} (H{e['natal_house']}, Moon H{e['moon_house']})"
            for e in eclipses_2027
        ),
        "low_bav_months": [m["month_name"] for m in months_out if m["bhinna_ashtakavarga"]["avg_bindu"] < 3.8],
        "high_bav_months": [m["month_name"] for m in months_out if m["bhinna_ashtakavarga"]["avg_bindu"] >= 4.4],
    }


def _build_deterministic_blueprint(
    *,
    first_name: str,
    natal: Dict[str, Any],
    essential_planets: List[Dict[str, Any]],
    dasha_2027: Dict[str, Any],
    sade_sati: Dict[str, Any],
    varshaphala: Dict[str, Any],
    months_out: List[Dict[str, Any]],
    eclipses_2027: List[Dict[str, Any]],
    golden_m: Dict[str, Any],
    caution_m: Dict[str, Any],
    vibe_score: float,
    signatures: Dict[str, Any],
) -> Dict[str, Any]:
    """Build individualized Jyotishi-voiced forecast anchored in the user's exact kundli signatures."""
    primary_dasha = dasha_2027["primary"]["combination"]
    ref_idx = int(natal.get("ascendant_sign_idx", 0))
    moon_idx = int(natal.get("moon_sign_idx", 0))
    lords = signatures["house_lords"]

    l1 = lords[1]
    l2 = lords[2]
    l6 = lords[6]
    l7 = lords[7]
    l10 = lords[10]
    p_by_id = {p["id"]: p for p in essential_planets}
    saturn_info = p_by_id.get("saturn", {})
    jupiter_info = p_by_id.get("jupiter", {})

    career_win = _window_for_months(months_out, {10, 11, 6, 1})
    rel_win = _window_for_months(months_out, {7, 5, 11, 2})
    fin_win = _window_for_months(months_out, {2, 11, 9, 5})
    health_win = _window_for_months(months_out, {1, 5, 9})

    vs = int(varshaphala.get("strength_score", 70))
    career_score = _domain_score(months_out, {10, 11, 6}, vs)
    rel_score = _domain_score(months_out, {7, 5, 11}, vs)
    fin_score = _domain_score(months_out, {2, 11, 9}, vs)
    health_score = _domain_score(months_out, {1, 5, 6, 8}, vs)
    if sade_sati.get("active"):
        health_score = max(44, health_score - 6)

    top_months_sorted = sorted(months_out, key=lambda m: m["score"], reverse=True)
    second_best = top_months_sorted[1] if len(top_months_sorted) > 1 else golden_m
    third_best = top_months_sorted[2] if len(top_months_sorted) > 2 else second_best
    eclipse_months_unique = list(dict.fromkeys(e.get("date", "")[:7] for e in eclipses_2027 if e.get("date")))
    eclipse_months_txt = (
        ", ".join(eclipse_months_unique[:3])
        if eclipse_months_unique
        else "February and August 2027"
    )

    dasha_segs = dasha_2027.get("segments", [])
    dasha_shift_window_en = (
        f"around **{dasha_segs[1]['start'][:7]}**"
        if len(dasha_segs) > 1
        else "from mid-year onward"
    )
    dasha_shift_window_hi = (
        f"**{dasha_segs[1]['start'][:7]}** ke aas-paas"
        if len(dasha_segs) > 1
        else "saal ke beech se"
    )

    overview = {
        "hook_headline": {
            "en": f"{first_name}, 2027 Turns Quiet Patience Into Big Breaks — Starting {golden_m['month_name']}",
            "hinglish": f"{first_name}, 2027 Mein Khamosh Sabr Seedha {golden_m['month_name']} Ki Badi Jeet Banega",
        },
        "summary": {
            "en": (
                f"Here is your headline arc for 2027: winter clears hidden clutter, **{career_win}** unlocks your boldest career & money jump, "
                f"**{rel_win}** heals stuck closeness, and **{golden_m['month_name']} ({golden_m['score']}/100)** hands you the year's biggest win—just dodge rushed moves in **{caution_m['month_name']}**."
            ),
            "hinglish": (
                f"2027 ka seedha saar: shuruat mein bekaar uljhanen hatengi, **{career_win}** mein career aur kamai ka sabse bada jump aayega, "
                f"**{rel_win}** mein rishte gehre honge aur **{golden_m['month_name']}** sabse lucky rahega—bas **{caution_m['month_name']}** mein jaldbaazi na karein."
            ),
        },
        "detailed_reading": [
            {
                "en": (
                    f"**Your Year Opens With a Quiet Advantage:** Between **January and April**, expect behind-the-scenes shifts—an old obligation ends, a stalled budget leak gets exposed, and someone senior begins noticing your reliability. "
                    f"Instead of spreading yourself thin across five half-baked plans, this early stretch rewards cleaning up pending paperwork, cutting silent expenses, and preparing concrete proof of your best work so you are ready when doors swing open."
                ),
                "hinglish": (
                    f"**Shuruat Chupchaap Taiyari Ki Hai:** **January se April** ke beech purane atke kaam aur faltu kharchon ki pol khulegi, aur koi senior aapke bharosemand kaam ko note karna shuru karega. "
                    f"Paanch cheezon mein bhatakne ke bajay pending kaam sametein, kharche rokein aur apni achievements ek jagah taiyar rakhein taaki mauka aate hi seedha baazi maar sakein."
                ),
            },
            {
                "en": (
                    f"**Summer Fires Every Major Breakthrough Together:** A clear turning point strikes {dasha_shift_window_en} and gathers serious speed after late June. "
                    f"**{career_win}** opens overdue role upgrades or high-value switches, **{fin_win}** helps collect money people owe you while lifting inflows, and **{rel_win}** flips polite distance into warm commitment or travel plans. "
                    f"Peak momentum hits **{golden_m['month_name']} & {second_best['month_name']} 2027**—make your biggest asks right there."
                ),
                "hinglish": (
                    f"**Garmiyon Mein Saare Bade Darwaze Ek Saath Khulenge:** Asli palatwaar {dasha_shift_window_hi} aayega aur June ke baad raftaar double ho jaayegi. "
                    f"**{career_win}** mein promotion ya bada switch, **{fin_win}** mein ruka paisa wapas aana aur **{rel_win}** mein shaadi/family khushiyon ka yog hai. "
                    f"**{golden_m['month_name']} aur {second_best['month_name']} 2027** poore saal ke sabse lucky mahine hain—bade faisle yahin rakhein."
                ),
            },
            {
                "en": (
                    f"**One Trap to Sidestep Cleanly:** Watch your footing during **{caution_m['month_name']}** and brief pressure dates near **{eclipse_months_txt}**. "
                    f"Verbal job assurances can wobble, urgent emotional loan requests can trap liquid cash, and late-night texts invite needless drama. "
                    f"Use a strict **72-hour pause** on resignations, lending, and heated replies—keep sleep steady, keep approvals written, and 2027 finishes sharply ahead."
                ),
                "hinglish": (
                    f"**Bas Ek Chhote Jaal Se Bachna Hai:** **{caution_m['month_name']}** aur **{eclipse_months_txt}** ke aas-paas kisi ki meethi baaton ya gusse mein badi galti se bachein. "
                    f"Bina written offer job na chhodein, kisi ko jazbaat mein bada udhar na dein aur raat ko phone par behas na karein—sirf **3 din ka sabr** aapki saari kamai aur sukoon bacha lega."
                ),
            },
        ],
        "highlighted_points": [
            {
                "en": f"**Career Breakthrough ({career_win}):** Biggest promotion, role upgrade & switch window.",
                "hinglish": f"**Career Udaan ({career_win}):** Promotion, bada project aur naye job switch ka peak waqt.",
            },
            {
                "en": f"**Money Inflow Surge ({fin_win}):** Salary/fee hikes, stuck dues recovery & clean savings.",
                "hinglish": f"**Dhan Labh ({fin_win}):** Aamdani badhna, fasa paisa wapas aana aur solid savings yog.",
            },
            {
                "en": f"**Love & Home Twist ({rel_win}):** Old misunderstandings clear into genuine closeness.",
                "hinglish": f"**Pyaar & Ghar ({rel_win}):** Purani galatfehmi khatam hokar rishton mein mithas lautegi.",
            },
            {
                "en": f"**Golden Month Jackpot ({golden_m['month_name']}):** Top {golden_m['score']}/100 streak for signing big deals.",
                "hinglish": f"**Sabse Lucky Mahina ({golden_m['month_name']}):** {golden_m['score']}/100 ki high energy mein bade kaam pakke honge.",
            },
            {
                "en": f"**Big Move / Travel Window ({third_best['month_name']}):** Strong cue for relocation, city switch, or trip.",
                "hinglish": f"**Safar / Badlav ({third_best['month_name']}):** Naye shehar, yatra ya ghar upgrade karne ka mauka milega.",
            },
            {
                "en": f"**Red-Flag Guardrail ({caution_m['month_name']}):** Pause loans, quits & sharp debates near {eclipse_months_txt}.",
                "hinglish": f"**Savdhaani Alert ({caution_m['month_name']}):** {eclipse_months_txt} ke dino mein udhar aur gussa bilkul taal dein.",
            },
        ],
        "bullet_points": [
            {
                "en": "**Jan–Mar Cleanup:** Cut silent subscription leaks & wrap stale pending tasks fast.",
                "hinglish": "**Jan–Mar Safai:** Faltu kharch aur purane atke kaam sabse pehle khatam karein.",
            },
            {
                "en": f"**{third_best['short_name']} Opening:** An old ally or senior contact unexpectedly opens a door.",
                "hinglish": f"**{third_best['short_name']} Naya Rasta:** Koi purana contact ya senior achanak madad ka haath badhayega.",
            },
            {
                "en": f"**{career_win} Pivot:** Pitch leadership, ask for fair pay, or move cleanly to a better team.",
                "hinglish": f"**{career_win} Jump:** Appraisal maangein ya behtar position ke liye confident move karein.",
            },
            {
                "en": f"**{golden_m['short_name']} Peak ({golden_m['score']}/100):** Best month all year for contracts, assets & celebrations.",
                "hinglish": f"**{golden_m['short_name']} Jackpot ({golden_m['score']}/100):** Deal sign karne, nivesh aur ghar ki khushiyon ka best waqt.",
            },
            {
                "en": f"**{caution_m['short_name']} Trap ({caution_m['score']}/100):** Put verbal promises on email & guard liquid cash tightly.",
                "hinglish": f"**{caution_m['short_name']} Rule ({caution_m['score']}/100):** Har badi baat email par rakhein aur emergency cash na chhedain.",
            },
            {
                "en": "**Nov–Dec Lock-In:** Consolidate health habits, settle debts & finish 2027 from strength.",
                "hinglish": "**Nov–Dec Finish:** Sehat sudharein, karz ghatayein aur saal ka ant jeet ke saath karein.",
            },
        ],
        "mathematical_basis": {
            "en": (
                f"Peak Momentum: {golden_m['month_name']} ({golden_m['score']}/100) · "
                f"Calm Caution: {caution_m['month_name']} ({caution_m['score']}/100) · Annual Index: {vs}/100."
            ),
            "hinglish": (
                f"Sabse Shubh Mahina: {golden_m['month_name']} ({golden_m['score']}/100) · "
                f"Savdhaan Mahina: {caution_m['month_name']} ({caution_m['score']}/100) · Annual Index: {vs}/100."
            ),
        },
        "card_recap": {
            "kicker": {"en": f"{golden_m['short_name']} Peak · {round(vibe_score, 1)}/10", "hinglish": f"{golden_m['short_name']} Peak · {round(vibe_score, 1)}/10"},
            "hook_line": {
                "en": f"Your quiet prep flips into a visible surge from {third_best['short_name']}, hitting peak payoff in {golden_m['month_name']}.",
                "hinglish": f"{third_best['short_name']} se aapki mehnat rang layegi aur {golden_m['month_name']} saal ka sabse bada breakthrough dega.",
            },
            "spots": [
                {
                    "label": {"en": "Biggest Breakthrough", "hinglish": "Sabse Bada Jump"},
                    "text": {"en": f"{career_win} unlocks high-visibility leadership, new mandates, or a decisive step up.", "hinglish": f"{career_win} mein promotion, badi deal ya nayi zimmedari milne ka strong yog hai."},
                    "tone": "win",
                },
                {
                    "label": {"en": "Money & Assets", "hinglish": "Paisa & Recovery"},
                    "text": {"en": f"{fin_win} and {golden_m['month_name']} favor salary hikes, cleared dues, and compounding savings.", "hinglish": f"{fin_win} aur {golden_m['month_name']} mein ruka paisa wapas aayega aur income badhegi."},
                    "tone": "focus",
                },
                {
                    "label": {"en": "Red-Flag Caution", "hinglish": "Savdhaani Alert"},
                    "text": {"en": f"Do not co-sign loans, resign impulsively, or trust unverified promises in {caution_m['month_name']}.", "hinglish": f"{caution_m['month_name']} mein udhar dene, gusse mein job chhodne ya bina likhe bharosa karne se bachein."},
                    "tone": "alert",
                },
            ],
            "action_tip": {
                "en": f"Lock major contracts in {golden_m['month_name']}; treat {caution_m['month_name']} strictly as your quiet reset month.",
                "hinglish": f"Bade faisle {golden_m['month_name']} mein karein aur {caution_m['month_name']} ko sirf shanti se planning ke liye rakhein.",
            },
        },
    }

    aspects: List[Dict[str, Any]] = [
        {
            "id": "career",
            "order": 1,
            "icon": "work",
            "title": {"en": "Career & Work", "hinglish": "Career & Naukri"},
            "score": career_score,
            "status": _status_from_score(career_score),
            "best_window": {"en": career_win, "hinglish": career_win},
            "hook": {
                "en": f"Your clearest career breakthrough opens in {career_win}—recognition finally catches up with your quiet effort.",
                "hinglish": f"{career_win} mein career ka sabse bada jump aayega—aapki khamosh mehnat ko ab poori pehchaan milegi.",
            },
            "what_happens": {
                "en": f"{career_win} strongly rewards stepping forward with measurable results, bigger role pitches, and strategic switches.",
                "hinglish": f"{career_win} mein promotion, naya behtar role ya bade client deal pakka hone ke behad mazboot chances hain.",
            },
            "detailed_reading": [
                {
                    "en": (
                        f"Your professional frustration in recent months has never come from a lack of skill—it comes from doing solid, heavy lifting behind the scenes while louder voices grab the spotlight. "
                        f"Through **January to March 2027**, resist the urge to announce every next move early. Instead, silently document every win, clean up messy workflows, tighten client delivery, and gather concrete numbers showing the value you create. "
                        f"By the time spring ends, you will realize your current scope is smaller than your capability—and you will have the exact proof needed to change it."
                    ),
                    "hinglish": (
                        f"Pichle kuch samay mein kaam ki jagah aapki pareshaani kabiliyat ki kami se nahi, balki is baat se rahi hai ki aap mehnat poori karte hain par credit aksar shor machane wale le jaate hain. "
                        f"**January se March 2027** ke beech bina zyada bole apna kaam, record aur delivery itni pakki kar lein ki koi aapko nazarandaz na kar sake. "
                        f"Garmiyan aate-aate aapko khud samajh aa jaayega ki aap ab chhote role se kahin bade level ke haqdaar ban chuke hain."
                    ),
                },
                {
                    "en": (
                        f"The real breakthrough opens wide during **{career_win}** {dasha_shift_window_en}, picking up extra speed right after **June 26**. "
                        f"Decision-makers respond immediately when you present crisp metrics, propose owning a bigger mandate, or interview for roles built around specialized judgment, cross-team leadership, or independent advisory trust. "
                        f"If you run your own practice, consultancy, or business, warm referrals and repeat retainers convert much faster in the second half—especially from people who already saw you deliver reliably."
                    ),
                    "hinglish": (
                        f"Asli tarraqi ka darwaza **{career_win}** mein {dasha_shift_window_hi} khulega aur **26 June** ke baad ismein aur tezi aayegi. "
                        f"Jab aap apni baat thos results aur shaant confidence ke saath rakhenge toh management ya bade clients turant vishwas dikhayenge—chahe woh role upgrade ho, naya job offer ho ya apna kaam failana ho. "
                        f"Agar aap business ya freelancing karte hain, toh saal ke doosre hisse mein purane clients aur referrals se bade aur lambe kaam milenge."
                    ),
                },
                {
                    "en": (
                        f"Watch out for one workplace trap around **{caution_m['month_name']} 2027** (and brief sensitive weeks near {eclipse_months_txt}). "
                        f"During that window, verbal assurances from managers, partners, or recruiters can shift overnight without warning. "
                        f"Never hand in an emotional resignation without a signed offer letter in hand, keep scope changes and approvals on email, and stay cleanly above office gossip—calm documentation keeps every victory locked in."
                    ),
                    "hinglish": (
                        f"Bas **{caution_m['month_name']} 2027** (aur {eclipse_months_txt} ke kuch dino) mein office ki chhoti-chhoti baaton ko dil par na lein. "
                        f"Is daur mein kuch log apni zubani baat se palat sakte hain—isliye bina written offer ke job bilkul na chhodein, kaam ki har badi baat email par rakhein aur office politics se door rahkar sirf apne kaam par dhyan dein."
                    ),
                },
            ],
            "highlighted_points": [
                {
                    "en": f"**Best Career Strike Zone:** Push switches, appraisals & client pitches in **{career_win}**.",
                    "hinglish": f"**Career Strike Window:** Job change, salary talk aur bade pitches **{career_win}** mein rakhein.",
                },
                {
                    "en": "**Your Unfair Advantage:** Quiet consistency paired with written proof beats louder office talk every time.",
                    "hinglish": "**Aapki Sabse Badi Taqat:** Dikhawe se zyada aapke thos results aur bharosemand kaam se jeet milegi.",
                },
                {
                    "en": f"**Workplace Rule ({caution_m['month_name']}):** Put commitments in writing; never resign out of frustration.",
                    "hinglish": f"**Office Rule ({caution_m['month_name']}):** Gusse mein job na chhodein aur har vaade ko written mein rakhein.",
                },
            ],
            "bullet_points": [
                {
                    "en": "**Quiet Proof Building (Q1):** Package concrete wins from your past 6 months before approaching leadership.",
                    "hinglish": "**Portfolio Taiyari (Q1):** Pichle kaam ke best results ek jagah taiyar rakhein.",
                },
                {
                    "en": f"**Promotion / Role Upgrade ({career_win}):** Prime alignment for a stronger title, higher scope, or smart switch.",
                    "hinglish": f"**Naya Role / Promotion ({career_win}):** Behtar position, bada project ya manchaha job switch milne ka sabse strong yog.",
                },
                {
                    "en": "**Trusted Authority (Post-June):** Calm clarity earns you senior backing and repeat client retainers.",
                    "hinglish": "**June Ke Baad Growth:** Bina shor machaye sirf apne kaam ke dum par aap seniors ke sabse bharosemand banenge.",
                },
                {
                    "en": f"**Contract Discipline ({caution_m['month_name']}):** Double-check deliverables, notice periods & scope clauses during {caution_m['short_name']}.",
                    "hinglish": f"**Kagaz Savdhaani ({caution_m['month_name']}):** {caution_m['short_name']} mein contract terms aur deadline written mein verify karein.",
                },
            ],
            "gain_focus": {
                "en": f"Role elevation, strategic switches & trusted client leadership in {career_win}.",
                "hinglish": f"Nayi zimmedari, smart job switch aur clients se bada kaam ({career_win}).",
            },
            "caution_note": {
                "en": f"Avoid reactive resignations, ego clashes & undocumented assurances in {caution_m['month_name']}.",
                "hinglish": f"{caution_m['month_name']} mein gusse mein resignation ya sirf zubani bharose se bachein.",
            },
            "planetary_math": {"en": "", "hinglish": ""},
            "card_recap": {
                "kicker": {"en": f"Breakthrough · {career_win}", "hinglish": f"Growth Peak · {career_win}"},
                "hook_line": {
                    "en": f"Quiet Q1 delivery pays off in {career_win}—recognition, scope upgrade, or an executive switch opens cleanly.",
                    "hinglish": f"{career_win} mein promotion, naya role ya bade clients ke saath aapki pehchaan tezi se chamkegi.",
                },
                "spots": [
                    {
                        "label": {"en": "Switch & Promotion", "hinglish": "Promotion Window"},
                        "text": {"en": f"Pitch leadership or interview boldly in {career_win} when senior visibility peaks.", "hinglish": f"{career_win} mein appraisal maangein ya behtar role ke liye confident interview dein."},
                        "tone": "win",
                    },
                    {
                        "label": {"en": "Client & Authority", "hinglish": "Work Credibility"},
                        "text": {"en": f"After Q2, calm documented delivery turns skeptical stakeholders into long-term allies.", "hinglish": f"June ke baad aapka thos kaam seniors aur clients ka bharosa pakka kar dega."},
                        "tone": "focus",
                    },
                    {
                        "label": {"en": "Workplace Trap", "hinglish": "Office Alert"},
                        "text": {"en": f"Refuse undocumented verbal offers or emotional resignations during {caution_m['month_name']}.", "hinglish": f"{caution_m['month_name']} mein bina written offer ke job na chhodein aur verbal waadon par na chalein."},
                        "tone": "alert",
                    },
                ],
                "action_tip": {
                    "en": "Put every role scope, deadline, and fee commitment on email before saying yes.",
                    "hinglish": "Har naye project, salary promise aur deadline ko email par written zaroor rakhein.",
                },
            },
        },
        {
            "id": "relationship",
            "order": 2,
            "icon": "favorite",
            "title": {"en": "Love & Relationships", "hinglish": "Rishte & Pyaar"},
            "score": rel_score,
            "status": _status_from_score(rel_score),
            "best_window": {"en": rel_win, "hinglish": rel_win},
            "hook": {
                "en": f"From polite distance to genuine warmth—{rel_win} clears old doubt and deepens personal closeness.",
                "hinglish": f"Khaamosh dooriyan mitengi aur {rel_win} mein rishton mein sachha pyaar aur bharosa lautega.",
            },
            "what_happens": {
                "en": f"Honest, unhurried conversations replace guesswork; **{rel_win}** favors commitment talks, dating clarity & family joy.",
                "hinglish": f"Dil ki baat bina jhijhak kehne se galatfehmi khatam hogi; **{rel_win}** shaadi, commitment aur parivaarik khushiyon ke liye best hai.",
            },
            "detailed_reading": [
                {
                    "en": (
                        f"In close relationships, you give deep loyalty once you trust someone—yet when you feel hurt or taken for granted, your first instinct is often to pull back into polite silence instead of naming what bothered you. "
                        f"Across winter and early spring 2027, small unspoken expectations with your partner, spouse, or family elders rise gently to the surface so you do not keep carrying quiet frustration alone. "
                        f"Speaking honestly without sharp blame in Q1 prevents tiny everyday irritations from snow-balling into cold distance."
                    ),
                    "hinglish": (
                        f"Rishton mein aap dil se nibhaane wale insaan hain, par jab kisi baat ka bura lagta hai toh ladne ke bajay aap aksar chup hokar door ho jaate hain. "
                        f"2027 ke shuruati mahinon mein partner ya ghar ke badon ke saath dabi hui chhoti baatein saamne aayengi taaki aap man mein bojh rakhna band karein. "
                        f"Agar shuruat mein hi pyaar aur shanti se baat rakh denge toh purani dooriyan hamesha ke liye khatam ho jaayengi."
                    ),
                },
                {
                    "en": (
                        f"Warmth, affection, and family harmony gather unmistakable momentum during **{rel_win}**. "
                        f"If you are single and hoping for a meaningful relationship, skip superficial swiping—serious, emotionally grounded introductions arrive naturally through trusted friends, work circles, or respected family networks. "
                        f"For married or committed couples, the second half of 2027 is tailor-made for planning a memorable getaway, improving your home comfort together, or turning the page past an old recurring argument."
                    ),
                    "hinglish": (
                        f"Pyaar, apnapan aur parivaarik mithas ka sabse khoobsurat daur **{rel_win}** mein aayega. "
                        f"Single logon ko dikhawe wale logon se hatkar kisi jaan-pehchaan, parivaar ya kaam ke zariye ek suljha aur bharosemand partner mil sakta hai. "
                        f"Shaadi-shuda aur committed logon ke liye June ke baad saath ghoomna, ghar ki kisi khushi mein shaamil hona aur purani narazgi bhulakar naya chapter shuru karne ka best samay rahega."
                    ),
                },
                {
                    "en": (
                        f"Protect your peace carefully around **{caution_m['month_name']} and {eclipse_months_txt}**, when daily fatigue can amplify pride over minor household habits or tone of voice. "
                        f"Keep private relationship discussions strictly between the two of you instead of asking relatives or friends to pick sides, and refuse to argue over late-night messages when both minds are tired—sleep on it and speak face-to-face the next morning."
                    ),
                    "hinglish": (
                        f"Bas **{caution_m['month_name']}** aur **{eclipse_months_txt}** ke dauran thakaan ya kaam ka gussa partner par na utaarein. "
                        f"Apne aur partner ke beech ki baat kisi teesre rishtedar ke saamne na le jaayein, aur raat ko phone/message par behas karne ke bajay agle din aaram se baithkar baat karein—rishta aur mazboot ho jaayega."
                    ),
                },
            ],
            "highlighted_points": [
                {
                    "en": f"**Warmest Relationship Stretch:** Commitment talks, romance & family harmony shine in **{rel_win}**.",
                    "hinglish": f"**Sabse Khushnuma Samay:** Pyaar, shaadi ki baat aur parivaar ka saath **{rel_win}** mein chamkega.",
                },
                {
                    "en": "**Break Silent Withdrawal:** Say what feels off gently in the moment instead of bottling it up.",
                    "hinglish": "**Dil Ki Baat Kahein:** Hurt hone par chup rehne ke bajay pyaar se apni baat rakhein.",
                },
                {
                    "en": f"**Protect Peace ({caution_m['month_name']}):** Keep third-party gossip out and pause before sharp replies.",
                    "hinglish": f"**Rishton Ki Suraksha ({caution_m['month_name']}):** Bahari logon ki dakhal aur teekhe jawab se bachein.",
                },
            ],
            "bullet_points": [
                {
                    "en": "**Honest Reset (Q1–Q2):** Gently clear one lingering misunderstanding with a spouse, partner, or parent.",
                    "hinglish": "**Purani Uljhan Saaf (Q1–Q2):** Partner ya parents ke saath ek purani baat shanti se suljha lein.",
                },
                {
                    "en": f"**Auspicious Alliance ({rel_win}):** Best stretch for marriage discussions, introductions, or deepening existing commitment.",
                    "hinglish": f"**Shaadi & Commitment ({rel_win}):** Rishta pakka hone ya pyaar ko mazboot karne ke liye sabse shubh waqt.",
                },
                {
                    "en": "**Shared Joy (H2 2027):** Travel, home comfort & milestone celebrations bring relatives closer naturally.",
                    "hinglish": "**Saath Khushiyan (H2 2027):** Parivaar ke saath safar ya ghar mein utsav sabka man halka kar dega.",
                },
                {
                    "en": f"**Cool Off Rule ({caution_m['month_name']}):** Never issue relationship ultimatums during stressed or fatigued weeks.",
                    "hinglish": f"**Sabar Rule ({caution_m['month_name']}):** Thakaan ya chidchidepan mein koi kadwa faisla bilkul na lein.",
                },
            ],
            "gain_focus": {
                "en": f"Deep trust, clear relationship direction & joyful family celebrations in {rel_win}.",
                "hinglish": f"Partner ke saath gehra bharosa, clarity aur parivaar mein sukoon ({rel_win}).",
            },
            "caution_note": {
                "en": f"Avoid silent resentment, sharp texts, or outside interference around {caution_m['month_name']}.",
                "hinglish": f"{caution_m['month_name']} mein chuppi sadhne, teekhe taane ya teesre ki dakhal se bachein.",
            },
            "planetary_math": {"en": "", "hinglish": ""},
            "card_recap": {
                "kicker": {"en": f"Warmest Tie · {rel_win}", "hinglish": f"Pyaar Peak · {rel_win}"},
                "hook_line": {
                    "en": f"Polite distance ends as {rel_win} sparks heartfelt warmth, family peace, and serious commitment talks.",
                    "hinglish": f"{rel_win} mein purani dooriyan mitengi aur shaadi, commitment ya parivaarik khushiyan khulengi.",
                },
                "spots": [
                    {
                        "label": {"en": "Love & Marriage Turn", "hinglish": "Shaadi & Romance"},
                        "text": {"en": f"{rel_win} is prime for commitment discussions, warm getaways, or grounded introductions.", "hinglish": f"{rel_win} rishta pakka karne, dil ki baat kehne aur partner ke saath sukoon ke liye best hai."},
                        "tone": "win",
                    },
                    {
                        "label": {"en": "Home Harmony", "hinglish": "Parivaarik Sukh"},
                        "text": {"en": "Speaking gently early in Q1 melts recurring tension with a partner or elders cleanly.", "hinglish": "Shuruati mahinon mein pyaar se baat rakhne se ghar ki purani galatfehmi khatam hogi."},
                        "tone": "focus",
                    },
                    {
                        "label": {"en": "Mood Friction Alert", "hinglish": "Behes Se Bachein"},
                        "text": {"en": f"Skip late-night heated texts or third-party family advice during {caution_m['month_name']}.", "hinglish": f"{caution_m['month_name']} mein raat ki behes aur bahari logon ki dakhalandazi bilkul rokein."},
                        "tone": "alert",
                    },
                ],
                "action_tip": {
                    "en": "Speak face-to-face the next morning whenever tired minds misread tone over texts.",
                    "hinglish": "Message par uljhan badhe toh phone par ladne ke bajay agle din aaram se saamne baat karein.",
                },
            },
        },
        {
            "id": "finance",
            "order": 3,
            "icon": "account_balance_wallet",
            "title": {"en": "Finance & Wealth", "hinglish": "Paisa & Nivesh"},
            "score": fin_score,
            "status": _status_from_score(fin_score),
            "best_window": {"en": fin_win, "hinglish": fin_win},
            "hook": {
                "en": f"Stronger inflows, recovered dues & cleaner wealth building peak across {fin_win} and {golden_m['short_name']}.",
                "hinglish": f"{fin_win} aur {golden_m['short_name']} mein kamai badhne, atka paisa nikalne aur solid savings ke zabardast yog hain.",
            },
            "what_happens": {
                "en": f"2027 shifts you from reactive spending to structured compounding; top earnings land in **{fin_win}** & **{golden_m['month_name']}**.",
                "hinglish": f"**{fin_win}** aur **{golden_m['month_name']}** mein salary/fee increase aur purane atke paise wapas aane se bank balance mazboot hoga.",
            },
            "detailed_reading": [
                {
                    "en": (
                        f"Your financial story in 2027 favors steady, disciplined accumulation over flashy overnight bets. "
                        f"Between **January and April**, unexpected household maintenance, family responsibilities, gadget or vehicle repairs, and small forgotten auto-renewals can make cashflow feel tighter than your actual income warrants. "
                        f"Running one candid bank-statement cleanup in winter immediately stops silent leaks, closes costly little EMIs, and gives you comfortable breathing room right before your strongest earning months open."
                    ),
                    "hinglish": (
                        f"Paison ke mamle mein 2027 aapko jaldbaazi ke shortcut ke bajay sahi planning se asli mazbooti dega. "
                        f"**January se April** ke beech ghar ki zarooratein, parivaar ke kharch, gaadi/gadget repair ya chhoti-chhoti EMI aapke haath thoda tight kar sakti hain. "
                        f"Saal ki shuruat mein hi ek baar kharchon aur subscriptions ka hisaab saaf kar lene se aapki bachat turant dikhne lagegi."
                    ),
                },
                {
                    "en": (
                        f"Money flows noticeably more smoothly around **{fin_win}** and builds to its cleanest high in **{golden_m['month_name']} 2027**. "
                        f"This is the ideal stretch to ask directly for overdue raises, upgrade client retainers, recover money someone owes you, or channel spare cash into steady compounding assets such as index funds, sovereign gold, or well-researched property decisions. "
                        f"Polite, persistent follow-ups on stuck invoices or reimbursements deliver surprising results instead of staying on hold."
                    ),
                    "hinglish": (
                        f"**{fin_win}** aur khaaskar **{golden_m['month_name']} 2027** mein paison ki aamdani tezi se badhegi. "
                        f"Salary hike maangne, business rates badhane, purana atka paisa wapas lene aur gold, SIP ya sahi jaanch ke baad property mein nivesh karne ka yeh sabse shubh daur hai. "
                        f"Jahan aapka paisa ruka hua hai, wahan pyaar par lagatar yaad dilane se paisa wapas nikalne ke poore aasaar hain."
                    ),
                },
                {
                    "en": (
                        f"Play strict defense during **{caution_m['month_name']} 2027**, when impulse generosity or quick-profit temptations can hurt liquid cash. "
                        f"Say a calm, firm no to emotional loans for friends or relatives, leveraged options or speculative trading tips, unverified side ventures, or show-off EMI upgrades—protecting your emergency cushion there ensures you capture prime wealth opportunities cleanly in the final quarter."
                    ),
                    "hinglish": (
                        f"Bas **{caution_m['month_name']} 2027** mein kisi ki meethi baaton mein aakar tezi se paisa double karne wali scheme, risky trading ya kisi dost ko bada udhar dene se bilkul door rahein. "
                        f"Emergency fund alag safe rakhenge toh saal ke aakhiri hisse mein aane wale bade aur pakke maukon ka poora faayda utha paayenge."
                    ),
                },
            ],
            "highlighted_points": [
                {
                    "en": f"**Primary Wealth Window:** Target raises, pricing upgrades & debt cleanup in **{fin_win}**.",
                    "hinglish": f"**Kamaai Ka Peak:** Salary increment, fee increase aur karz kam karne ka best waqt **{fin_win}** hai.",
                },
                {
                    "en": f"**Golden Liquidity Peak:** **{golden_m['month_name']} ({golden_m['score']}/100)** favors asset allocation & dues recovery.",
                    "hinglish": f"**Sabse Bada Dhan Yog:** **{golden_m['month_name']}** mein savings, nivesh aur ruka paisa milne ke strong chances hain.",
                },
                {
                    "en": f"**Money Guardrail ({caution_m['month_name']}):** Zero lending, zero speculation, zero co-signing loans.",
                    "hinglish": f"**Paisa Suraksha ({caution_m['month_name']}):** Udhar dena, speculative trading aur guarantor banna mana hai.",
                },
            ],
            "bullet_points": [
                {
                    "en": "**Plug Silent Cash Leaks (Q1):** Audit subscriptions & avoid premature lifestyle EMI upgrades early in 2027.",
                    "hinglish": "**Kharch Audit (Q1):** Faltu subscriptions aur bekaar EMI badhane se saal ke shuruat mein bachein.",
                },
                {
                    "en": f"**Dues & Compensation Push ({fin_win}):** Ask directly for overdue payments, bonuses, or revised retainers.",
                    "hinglish": f"**Recovery aur Hike ({fin_win}):** Atke paise maangne aur appraisal negotiate karne ka sahi samay.",
                },
                {
                    "en": f"**Long-Term Asset Building ({golden_m['short_name']}–Q4):** Favor compounding instruments & vetted tangible assets over quick trades.",
                    "hinglish": f"**Asset Creation ({golden_m['short_name']}–Q4):** Gold, SIP ya acchi research ke baad property ki baat aage badhayein.",
                },
                {
                    "en": f"**Liquidity Lock ({caution_m['month_name']}):** Keep 6-month reserves untouched and read every financial fine-print clause.",
                    "hinglish": f"**Emergency Reserve ({caution_m['month_name']}):** Apna emergency fund safe alag rakhein aur bina padhe sign na karein.",
                },
            ],
            "gain_focus": {
                "en": f"Income hikes, stalled payment recovery & compounding assets across {fin_win} and {golden_m['month_name']}.",
                "hinglish": f"Kamai mein badhotari, ruka paisa wapas aana aur long-term savings ({fin_win}).",
            },
            "caution_note": {
                "en": f"Avoid emotional lending, margin bets, or rushed purchases in {caution_m['month_name']}.",
                "hinglish": f"{caution_m['month_name']} mein udhar, risky F&O/trading aur jaldbazi ki kharidari se bachein.",
            },
            "planetary_math": {"en": "", "hinglish": ""},
            "card_recap": {
                "kicker": {"en": f"Wealth Peak · {fin_win}", "hinglish": f"Dhan Yog · {fin_win}"},
                "hook_line": {
                    "en": f"Silent leaks stop in Q1 while {fin_win} & {golden_m['month_name']} unlock raises, stuck dues, and solid assets.",
                    "hinglish": f"{fin_win} aur {golden_m['month_name']} mein salary jump, ruka paisa wapas aur mazboot bachat ke yog hain.",
                },
                "spots": [
                    {
                        "label": {"en": "Inflow & Raises", "hinglish": "Kamai & Hike"},
                        "text": {"en": f"Push directly for pay upgrades, client retainers, or stuck reimbursements in {fin_win}.", "hinglish": f"{fin_win} mein salary increment, rates badhane aur atka paisa wapas maangne se labh hoga."},
                        "tone": "win",
                    },
                    {
                        "label": {"en": "Smart Allocation", "hinglish": "Best Nivesh"},
                        "text": {"en": f"{golden_m['month_name']} ({golden_m['score']}/100) favors long-term compounding and researched assets.", "hinglish": f"{golden_m['month_name']} mein SIP, gold ya sahi research ke baad asset lena shubh rahega."},
                        "tone": "focus",
                    },
                    {
                        "label": {"en": "Money Trap Alert", "hinglish": "Paisa Bachayein"},
                        "text": {"en": f"Zero emotional lending, speculative F&O bets, or show-off EMIs during {caution_m['month_name']}.", "hinglish": f"{caution_m['month_name']} mein kisi ko bada udhar, risky trading ya dikhawe ki EMI se door rahein."},
                        "tone": "alert",
                    },
                ],
                "action_tip": {
                    "en": "Lock a 6-month emergency cushion in Q1 before putting surplus cash into new assets.",
                    "hinglish": "Naye nivesh se pehle saal ki shuruat mein hi apna 6 mahine ka emergency fund alag safe karein.",
                },
            },
        },
        {
            "id": "health",
            "order": 4,
            "icon": "favorite_border",
            "title": {"en": "Health & Vitality", "hinglish": "Sehat & Energy"},
            "score": health_score,
            "status": _status_from_score(health_score),
            "best_window": {"en": health_win, "hinglish": health_win},
            "hook": {
                "en": f"Predictable sleep and meal timing protect your stamina all year, peaking cleanly in {health_win}.",
                "hinglish": f"Samay par neend aur saaf khana poore saal aapki energy bachayega, aur {health_win} mein furti peak par hogi.",
            },
            "what_happens": {
                "en": f"Your vitality depends on pacing mental stress, digestion & rest—especially around {caution_m['month_name']} and busy travel weeks.",
                "hinglish": f"2027 mein sehat ka raaz dimaagi thakaan rokna, pet halka rakhna aur {caution_m['month_name']} mein poora aaram lena hai.",
            },
            "detailed_reading": [
                {
                    "en": (
                        f"Your body in 2027 asks less for intense crash workouts and far more for daily rhythm. "
                        f"Nothing points to sudden shocks—instead, your main friction comes from silent lifestyle build-up: skipping lunch during tight deadlines, drinking extra afternoon caffeine, scrolling screens past midnight, and sitting for hours until neck or lower-back stiffness creeps in. "
                        f"The week you lock in steady sleep and simple home-cooked meal hours, both mental clarity and physical lightness bounce back fast."
                    ),
                    "hinglish": (
                        f"2027 mein aapki sehat kisi badi bimari se nahi, balki chhoti-chhoti bigdi aadaton se prabhavit ho sakti hai—"
                        f"kaam ke chakkar mein khana miss karna, dopahar ke baad zyada chai-coffee peena, der raat tak mobile chalana aur lagatar baithne se gardan ya kamar mein jakdan hona. "
                        f"Jis hafte aap apne khane aur sone ka time pakka kar lenge, usi hafte aapka mood aur sharir dono halka mehsus karne lagenge."
                    ),
                },
                {
                    "en": (
                        f"Physical energy rebounds cleanly during **{health_win}**. "
                        f"Use that upward stretch to anchor a realistic morning routine—even 25 minutes of brisk sunlight walking, gentle stretching, and breathing practice makes a huge difference, paired with lighter dinners finished early enough to rest digestion. "
                        f"Mid-year is also the smart time for a basic preventive health and vitamin checkup rather than ignoring mild fatigue."
                    ),
                    "hinglish": (
                        f"**{health_win}** mein aapki body aur mood dono mein zabardast furti lautegi. "
                        f"Is daur mein roz subah 25 minute dhoop mein walk, halka yoga/pranayama aur raat ko 8:30 se pehle halka dinner shuru kar dein. "
                        f"Saal ke beech mein ek routine vitamin aur health checkup kara lena bahut achha rahega taaki thakaan ki jad pehle hi pakad mein aa jaaye."
                    ),
                },
                {
                    "en": (
                        f"Ease the gas pedal around **{caution_m['month_name']}** and during heavier **{eclipse_months_txt}** stretches, especially when work deadlines or travel stack up together. "
                        f"Prioritize fresh seasonal food, steady water intake, and seven uninterrupted hours of sleep instead of running on late-night stimulants."
                    ),
                    "hinglish": (
                        f"**{caution_m['month_name']}** aur **{eclipse_months_txt}** mein safar ya zyada kaam ke dauran khud ko thakne na dein. "
                        f"Ghar ka taaza halka khana, khoob paani aur 7 ghante ki poori neend hi poore saal aapki sabse badi dawa aur taqat rahegi."
                    ),
                },
            ],
            "highlighted_points": [
                {
                    "en": "**Primary Protection:** Protect 7-hour sleep & fixed meal timings to keep acidity and fatigue away.",
                    "hinglish": "**Sabse Zaroori Niyam:** Samay par sone aur samay par khane se acidity aur thakaan door rahegi.",
                },
                {
                    "en": f"**Vitality Window ({health_win}):** Best stretch to build lasting morning fitness & clean stamina.",
                    "hinglish": f"**Energy Window ({health_win}):** Rozana walk aur yoga shuru karne ka sabse behtareen samay.",
                },
                {
                    "en": f"**Caution ({caution_m['month_name']}):** Ease heavy workloads & skip spicy late dinners during tired weeks.",
                    "hinglish": f"**Savdhaani ({caution_m['month_name']}):** Der raat bhari khana aur overwork bilkul avoid karein.",
                },
            ],
            "bullet_points": [
                {
                    "en": "**Digestion & Acidity Guard:** Never skip breakfast/lunch on deadline days; trim late-afternoon caffeine.",
                    "hinglish": "**Pet aur Acidity Care:** Kaam ke chakkar mein khana na chhodein aur shaam ke baad chai-coffee band karein.",
                },
                {
                    "en": f"**Fitness Streak ({health_win}):** Moderate daily brisk walks & breathing exercises build far steadier stamina than extreme bursts.",
                    "hinglish": f"**Rozana Routine ({health_win}):** Heavy exercise se zyada daily walk aur pranayama se stamina badhega.",
                },
                {
                    "en": "**Screen & Spine Care:** Stand up every 50 minutes and unplug screens 30 minutes before sleep.",
                    "hinglish": "**Kamar aur Neend Care:** Har 1 ghante mein stretch karein aur sone se 30 minute pehle phone door rakhein.",
                },
                {
                    "en": f"**Preventive Rest ({caution_m['month_name']}):** Schedule checkups early & respect travel recovery days.",
                    "hinglish": f"**Aaram Ko Priority ({caution_m['month_name']}):** Safar ke baad body ko proper rest zaroor dein.",
                },
            ],
            "gain_focus": {
                "en": f"Calmer nervous energy, clean digestion & steady morning fitness during {health_win}.",
                "hinglish": f"Saaf dimaagi shanti, acchi neend aur daily fitness se mazboot stamina ({health_win}).",
            },
            "caution_note": {
                "en": f"Guard against erratic meals, sleep debt & burnout during {caution_m['month_name']}.",
                "hinglish": f"{caution_m['month_name']} mein der raat jaagne, bahar ka khane aur thakaan badhane se bachein.",
            },
            "planetary_math": {"en": "", "hinglish": ""},
            "card_recap": {
                "kicker": {"en": f"Vitality Boost · {health_win}", "hinglish": f"Sehat Peak · {health_win}"},
                "hook_line": {
                    "en": f"Predictable sleep & fixed meal hours eliminate mid-year acidity, neck stiffness, and stamina crashes.",
                    "hinglish": f"Samay par neend aur sahi khana aapki acidity, thakaan aur kamar ki jakdan door kar {health_win} mein taqat dega.",
                },
                "spots": [
                    {
                        "label": {"en": "Stamina Rebound", "hinglish": "Energy Recovery"},
                        "text": {"en": f"{health_win} restores clean energy cleanly through brisk morning sunlight walks.", "hinglish": f"{health_win} mein roz subah 25 min dhoop mein chalne se furti aur neend dono sudhrengi."},
                        "tone": "win",
                    },
                    {
                        "label": {"en": "Digestion & Spine", "hinglish": "Pet & Posture"},
                        "text": {"en": "Eat dinner before 8:30 PM and cut afternoon caffeine to protect gut lightness.", "hinglish": "Raat ka khana halka aur jaldi khayein tatha dopahar ke baad chai-coffee kam karein."},
                        "tone": "focus",
                    },
                    {
                        "label": {"en": "Burnout Warning", "hinglish": "Thakaan Alert"},
                        "text": {"en": f"Respect travel recovery days and schedule preventive blood checks around {caution_m['month_name']}.", "hinglish": f"{caution_m['month_name']} mein lagatar overwork na karein aur routine health checkup karayein."},
                        "tone": "alert",
                    },
                ],
                "action_tip": {
                    "en": "Protect 7 uninterrupted hours of sleep and keep screens away 30 minutes before bed.",
                    "hinglish": "Har haal mein 7 ghante ki neend poori karein aur sone se 30 min pehle phone door rakhein.",
                },
            },
        },
    ]

    conclusion = {
        "year_outlook": {
            "en": (
                f"Stepping back over your entire 2027 arc, this year scores a strong **{round(vibe_score, 1)}/10** as a purposeful two-step rise: "
                f"early months clear clutter and quiet preparation pays off dramatically across **{golden_m['month_name']} and {second_best['month_name']} 2027** "
                f"with clearer career authority, stronger bank balance, and deeper home peace."
            ),
            "hinglish": (
                f"Poore 2027 ka saar yeh hai ki **{round(vibe_score, 1)}/10 score** wala yeh saal do kadam mein tarraqi dega: "
                f"shuruat mein base saaf hoga aur **{golden_m['month_name']} tatha {second_best['month_name']} 2027** mein aapko career, paise aur rishton mein badi safalta milegi."
            ),
        },
        "detailed_reading": [
            {
                "en": (
                    f"Everything about 2027 rewards **prepared timing over loud haste**. From **January through May**, treat calm organization, skill sharpening, and expense cleanup as your hidden launchpad. "
                    f"Even if external progress feels slightly slow in Q1, the work you polish quietly in those months becomes the exact proof people trust when bigger roles, client mandates, and relationship commitments open up. "
                    f"Once **June arrives** and **{career_win} / {fin_win}** align together, stop second-guessing yourself—send the pitch, negotiate your real worth, ask directly for stuck money, and step forward with clarity."
                ),
                "hinglish": (
                    f"2027 unhi ka saath dega jo jaldbaazi ke bajay **soch-samajh kar sahi waqt par bada kadam uthate hain**. **January se May** tak chupchaap planning, skill polish aur savings par dhyan dein—chahe shuruat mein raftaar thodi dheemi lage, par yahi taiyari aage aapki sabse badi taqat banegi. "
                    f"**June ke baad** jab **{career_win} aur {fin_win}** ka shubh samay ek saath khulega, tab hichkichana band karein—bada proposal bhejein, apni sahi keemat maangein, ruka hua paisa wapas lein aur poore vishwas se aage badhein."
                ),
            },
            {
                "en": (
                    f"Your single non-negotiable guardrail lies around **{caution_m['month_name']} ({caution_m['score']}/100)** and brief dips near **{eclipse_months_txt}**: never make permanent career, loan, or relationship choices during a temporary rough week. "
                    f"Hold cash calmly, read every fine-print term twice, protect seven hours of sleep, keep personal disagreements private, and let small storms pass—do that, and you close 2027 on a remarkably higher, prouder note."
                ),
                "hinglish": (
                    f"Bas **{caution_m['month_name']} ({caution_m['score']}/100)** aur **{eclipse_months_txt}** ke aas-paas ek niyam pakka rakhein: chand dino ke tanaav mein koi permanent bada faisla na lein. "
                    f"Cash surakshit rakhein, har kagaz dhyan se padhein, 7 ghante ki neend poori karein aur ghar ki baat bahar na jaane dein—itna sambhal liya toh 2027 aapke liye yaadgar safalta ka saal ban jaayega."
                ),
            },
        ],
        "highlighted_points": [
            {
                "en": f"**Peak Sweet Spot:** {golden_m['month_name']} & {second_best['month_name']} 2027 unlock top breakthroughs.",
                "hinglish": f"**Sabse Shubh Samay:** {golden_m['month_name']} aur {second_best['month_name']} mein bade faisle safal honge.",
            },
            {
                "en": f"**Fields of Gain:** Career elevation ({career_win}), income upgrades ({fin_win}) & warmer ties ({rel_win}).",
                "hinglish": f"**Jahan Labh Hoga:** Career ({career_win}), Dhan ({fin_win}) aur Rishton ki mithas ({rel_win}).",
            },
            {
                "en": f"**Cautions Required:** Casual lending, rushed words & sleep debt around {caution_m['month_name']}.",
                "hinglish": f"**Savdhaani:** {caution_m['month_name']} mein udhar, gussa aur neend ki kami se bachein.",
            },
        ],
        "gains": [
            {
                "field": {"en": "Career Authority & Switches", "hinglish": "Career Udaan aur Naya Role"},
                "period": {"en": career_win, "hinglish": career_win},
                "summary": {
                    "en": "Strong timing for promotions, higher-ownership roles, smart switches, and respected client wins.",
                    "hinglish": "Promotion, naya behtar job switch aur leadership position milne ka sabse strong yog.",
                },
            },
            {
                "field": {"en": "Income, Dues & Assets", "hinglish": "Aamdani, Recovery aur Savings"},
                "period": {"en": f"{fin_win} & {golden_m['short_name']}", "hinglish": f"{fin_win} aur {golden_m['short_name']}"},
                "summary": {
                    "en": "Deserved pay or retainer increases, recovery of overdue money, and compounding savings moves.",
                    "hinglish": "Salary badhna, fasa paisa wapas aana aur safe long-term assets se faayda hoga.",
                },
            },
            {
                "field": {"en": "Love Clarity & Family Peace", "hinglish": "Rishton Mein Sukoon"},
                "period": {"en": rel_win, "hinglish": rel_win},
                "summary": {
                    "en": "Sincere talks clear old distance and favor committed alliances and family milestones.",
                    "hinglish": "Sachhi baatcheet se dooriyan mitengi aur shaadi ya parivaar ki khushiyan badhengi.",
                },
            },
            {
                "field": {"en": "Stamina & Routine Reset", "hinglish": "Sehat aur Furti"},
                "period": {"en": health_win, "hinglish": health_win},
                "summary": {
                    "en": "Consistent sleep and morning sunlight restore steady energy without burnout.",
                    "hinglish": "Subah ki walk aur sahi neend se poore din furti bani rahegi.",
                },
            },
        ],
        "cautions": [
            {
                "area": {"en": "Lending & Speculative Bets", "hinglish": "Bada Udhar aur Risky Trading"},
                "period": {"en": caution_m["month_name"], "hinglish": caution_m["month_name"]},
                "summary": {
                    "en": "Skip emotional loans, unverified tips, or co-signing contracts during tighter cash weeks.",
                    "hinglish": "Jazbaat mein udhar dene ya jaldbazi ke nivesh se poori tarah bachein.",
                },
            },
            {
                "area": {"en": "Ego & Sudden Moves", "hinglish": "Gusse Mein Bada Faisla"},
                "period": {"en": eclipse_months_txt, "hinglish": eclipse_months_txt},
                "summary": {
                    "en": "Pause 48–72 hours during stressful stretches before quitting a job or escalating debates.",
                    "hinglish": "Tanaav ke hafton mein job chhodne ya rishton mein teekha faisla lene se pehle 48 ghante ruken.",
                },
            },
            {
                "area": {"en": "Sleep Debt & Acidity", "hinglish": "Der Raat Jaagna aur Thakaan"},
                "period": {"en": "June & October Pace Shifts", "hinglish": "June aur October Busy Weeks"},
                "summary": {
                    "en": "Guard meal regularity, hydration & 7-hour rest when workload spikes mid-year.",
                    "hinglish": "Kaam ke pressure mein khana miss na karein aur 7 ghante neend zaroor lein.",
                },
            },
        ],
        "closing_note": {
            "en": f"Play bold offense in {golden_m['month_name']}, protect peace in {caution_m['month_name']}, and trust steady execution.",
            "hinglish": f"{golden_m['month_name']} mein himmat se aage badhein, {caution_m['month_name']} mein shaant rahein—2027 aapka saath dega.",
        },
        "card_recap": {
            "kicker": {"en": f"{golden_m['short_name']} Jackpot · {caution_m['short_name']} Guard", "hinglish": f"{golden_m['short_name']} Jeet · {caution_m['short_name']} Sabar"},
            "hook_line": {
                "en": f"Prepare calmly early, push bold wins in {career_win} & {golden_m['month_name']}, and sidestep risks in {caution_m['month_name']}.",
                "hinglish": f"Shuruat mein base pakka karein, {golden_m['month_name']} mein bade kadam uthayein aur {caution_m['month_name']} mein shanti rakhein.",
            },
            "spots": [
                {
                    "label": {"en": "Your Golden Surge", "hinglish": "Sabse Badi Jeet"},
                    "text": {"en": f"{golden_m['month_name']} & {second_best['month_name']} unite career authority, dues recovery, and joy.", "hinglish": f"{golden_m['month_name']} aur {second_best['month_name']} mein career, paisa aur parivaar teeno chamkenge."},
                    "tone": "win",
                },
                {
                    "label": {"en": "Core Strategy", "hinglish": "Kamyabi Ka Formula"},
                    "text": {"en": "Quiet documented proof in H1 opens doors without begging when major offers open.", "hinglish": "Pehle 6 mahine ka thos kaam bina shor kiye saal ke doosre hisse mein bada inaam dilayega."},
                    "tone": "focus",
                },
                {
                    "label": {"en": "The Non-Negotiable Rule", "hinglish": "Badi Savdhaani"},
                    "text": {"en": f"Wait 72 hours before loans, resignations, or harsh debates during {caution_m['month_name']}.", "hinglish": f"{caution_m['month_name']} mein kisi bhi tanaav ke dauran 72 ghante ruke bina bada faisla na lein."},
                    "tone": "alert",
                },
            ],
            "action_tip": {
                "en": f"Schedule your biggest launches & pitches before/inside {golden_m['month_name']}.",
                "hinglish": f"Apne sabse zaroori deals aur pitches {golden_m['month_name']} ke aas-paas plan karein.",
            },
        },
    }

    return {
        "overview": overview,
        "aspects": aspects,
        "conclusion": conclusion,
        "hero_headline": {
            "en": overview["hook_headline"]["en"],
            "hinglish": overview["hook_headline"]["hinglish"],
        },
    }


def _extract_json_block(raw_text: str) -> Optional[Dict[str, Any]]:
    if not raw_text or not isinstance(raw_text, str):
        return None
    cleaned = raw_text.strip()
    if (
        "offline fallback" in cleaned.lower()
        or "cosmic connection failed" in cleaned.lower()
        or "no groq api keys" in cleaned.lower()
    ):
        return None
    fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    else:
        brace_match = re.search(r"(\{.*\})", cleaned, re.DOTALL)
        if brace_match:
            cleaned = brace_match.group(1)
    parsed = _try_parse_json(cleaned)
    if parsed is not None:
        return parsed
    print(f"[Year2027LLM] JSON parse failed; len={len(cleaned)} tail={cleaned[-120:]!r}")
    return None
def _escape_inner_quotes(text: str) -> str:
    """Repair stray unescaped double quotes inside JSON string literals."""
    out: List[str] = []
    in_str = False
    n = len(text)
    i = 0
    while i < n:
        ch = text[i]
        if ch == "\\" and in_str and i + 1 < n:
            out.append(ch)
            out.append(text[i + 1])
            i += 2
            continue
        if ch == '"':
            if not in_str:
                in_str = True
                out.append(ch)
            else:
                # Look ahead past whitespace for valid JSON structural delimiter
                j = i + 1
                while j < n and text[j] in " \t\r\n":
                    j += 1
                nxt = text[j] if j < n else ""
                if nxt in (",", "}", "]", ":", ""):
                    in_str = False
                    out.append(ch)
                else:
                    out.append("'")
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def _try_parse_json(raw: str) -> Optional[Dict[str, Any]]:
    import ast
    for attempt in (
        raw,
        re.sub(r",(\s*[}\]])", r"\1", raw),
        re.sub(r",(\s*[}\]])", r"\1", _escape_inner_quotes(raw)),
    ):
        try:
            parsed = json.loads(attempt, strict=False)
            if isinstance(parsed, dict):
                return parsed
        except Exception:
            pass
    try:
        lit = ast.literal_eval(re.sub(r",(\s*[}\]])", r"\1", raw))
        if isinstance(lit, dict):
            return lit
    except Exception:
        pass
    return None


def _valid_bilingual(val: Any) -> bool:
    return (
        isinstance(val, dict)
        and isinstance(val.get("en"), str)
        and bool(val["en"].strip())
        and isinstance(val.get("hinglish"), str)
        and bool(val["hinglish"].strip())
    )


_PARA_PREFIX_RE = re.compile(
    r"^\s*(?:(?:\*{0,2})\s*(?:para(?:graph)?\s*\d+\s*[–—:\-]|(?:title|timing|label|hook)\s*:)\s*(?:\*{0,2})\s*)+",
    re.IGNORECASE,
)
_UNICODE_PUNCT_MAP = str.maketrans({
    "\u2010": "-",
    "\u2011": "-",
    "\u2012": "-",
    "\u2212": "-",
    "\ufe58": "-",
    "\ufe63": "-",
    "\uff0d": "-",
    "\u202f": " ",
    "\u00a0": " ",
    "\u2007": " ",
    "\u2009": " ",
    "\u200a": " ",
    "\u200b": "",
    "\u200c": "",
    "\u200d": "",
    "\u2060": "",
    "\ufeff": "",
})


_JARGON_REPLACEMENTS = [
    (re.compile(r"\b(?:sun[\-\u2010\u2011\u2012 ]+jupiter(?:\s+phase)?)\b", re.IGNORECASE), "mid-year turning phase"),
    (re.compile(r"\b(?:sun[\-\u2010\u2011\u2012 ]+energy)\b", re.IGNORECASE), "peak seasonal energy"),
    (re.compile(r"\b(?:summer\s+sun)\b", re.IGNORECASE), "mid-year peak"),
    (re.compile(r"\b(?:low[\-\u2010\u2011\u2012 ]+bav)\b", re.IGNORECASE), "low-momentum"),
    (re.compile(r"\b(?:high[\-\u2010\u2011\u2012 ]+bav)\b", re.IGNORECASE), "high-momentum"),
    (re.compile(r"\bbav\b", re.IGNORECASE), "momentum score"),
    (re.compile(r"\b(?:moon|lunar)\s+(?:energy|rhythm|sign)\b", re.IGNORECASE), "emotional rhythm"),
]


def _dejargon_text(text: str) -> str:
    cleaned = _PARA_PREFIX_RE.sub("", text.translate(_UNICODE_PUNCT_MAP)).strip()
    for rx, rep in _JARGON_REPLACEMENTS:
        cleaned = rx.sub(rep, cleaned)
    return cleaned


def _clean_bilingual_item(item: Dict[str, Any]) -> Dict[str, str]:
    return {
        "en": _dejargon_text(item["en"]),
        "hinglish": _dejargon_text(item["hinglish"]),
    }


def _valid_bilingual_list(val: Any, min_items: int = 2) -> Optional[List[Dict[str, str]]]:
    if not isinstance(val, list):
        return None
    cleaned = [_clean_bilingual_item(item) for item in val if _valid_bilingual(item)]
    return cleaned if len(cleaned) >= min_items else None


def _clean_card_recap(val: Any) -> Optional[Dict[str, Any]]:
    if not isinstance(val, dict):
        return None
    kicker = _clean_bilingual_item(val["kicker"]) if _valid_bilingual(val.get("kicker")) else None
    hook_line = _clean_bilingual_item(val["hook_line"]) if _valid_bilingual(val.get("hook_line")) else None
    action_tip = _clean_bilingual_item(val["action_tip"]) if _valid_bilingual(val.get("action_tip")) else None
    raw_spots = val.get("spots")
    spots: List[Dict[str, Any]] = []
    if isinstance(raw_spots, list):
        for sp in raw_spots[:4]:
            if not isinstance(sp, dict):
                continue
            if _valid_bilingual(sp.get("label")) and _valid_bilingual(sp.get("text")):
                tone = str(sp.get("tone") or "focus").strip().lower()
                if tone not in ("win", "alert", "focus"):
                    tone = "focus"
                spots.append({
                    "label": _clean_bilingual_item(sp["label"]),
                    "text": _clean_bilingual_item(sp["text"]),
                    "tone": tone,
                })
    if not (hook_line and len(spots) >= 2):
        return None
    return {
        "kicker": kicker or {"en": "Key Spotlight", "hinglish": "Khaas Highlight"},
        "hook_line": hook_line,
        "spots": spots,
        "action_tip": action_tip or {"en": "Stay disciplined on peak windows.", "hinglish": "Shubh samay mein sahi kadam uthayein."},
    }


def _overlay_rich_section_fields(target: Dict[str, Any], src: Dict[str, Any]) -> None:
    candidate = dict(target)
    dr = _valid_bilingual_list(src.get("detailed_reading"), min_items=2)
    if dr:
        candidate["detailed_reading"] = dr
    hp = _valid_bilingual_list(src.get("highlighted_points"), min_items=2)
    if hp:
        candidate["highlighted_points"] = hp
    bp = _valid_bilingual_list(src.get("bullet_points"), min_items=3)
    if bp:
        candidate["bullet_points"] = bp
    cr = _clean_card_recap(src.get("card_recap"))
    if cr:
        candidate["card_recap"] = cr

    # Guarantee 300+ word depth: if LLM returned sparse paragraphs for one language, preserve baseline depth
    for lang_key in ("en", "hinglish"):
        if _count_words_in_section(candidate, lang_key) < 300 and isinstance(target.get("detailed_reading"), list):
            base_paras = target["detailed_reading"]
            cand_paras = candidate.get("detailed_reading") or []
            if len(cand_paras) > 0 and len(base_paras) > 0:
                merged_paras = []
                for idx in range(max(len(cand_paras), len(base_paras))):
                    c_item = cand_paras[idx] if idx < len(cand_paras) else base_paras[-1]
                    b_item = base_paras[idx] if idx < len(base_paras) else base_paras[-1]
                    c_txt = c_item.get(lang_key, "")
                    b_txt = b_item.get(lang_key, "")
                    new_item = dict(c_item)
                    if idx == len(cand_paras) - 1 and _count_words_in_section({"detailed_reading": [c_item]}, lang_key) < 85:
                        new_item[lang_key] = f"{c_txt} {b_txt}".strip()
                    merged_paras.append(new_item)
                candidate["detailed_reading"] = merged_paras
            while _count_words_in_section(candidate, lang_key) < 300 and base_paras:
                extra = dict(base_paras[min(len(base_paras) - 1, len(candidate.get("detailed_reading", [])) % len(base_paras))])
                candidate.setdefault("detailed_reading", []).append(extra)
                if len(candidate["detailed_reading"]) >= 6:
                    break

    target.update(candidate)


def _merge_llm_output(base: Dict[str, Any], llm_data: Dict[str, Any]) -> Dict[str, Any]:
    """Safely overlay validated LLM output onto the deterministic mathematical blueprint."""
    ov = llm_data.get("overview")
    if isinstance(ov, dict):
        if _valid_bilingual(ov.get("hook_headline")):
            base["overview"]["hook_headline"] = _clean_bilingual_item(ov["hook_headline"])
            base["hero_headline"] = base["overview"]["hook_headline"]
        if _valid_bilingual(ov.get("summary")):
            base["overview"]["summary"] = _clean_bilingual_item(ov["summary"])
        _overlay_rich_section_fields(base["overview"], ov)

    llm_aspects = llm_data.get("aspects")
    if isinstance(llm_aspects, list):
        by_id = {a.get("id"): a for a in llm_aspects if isinstance(a, dict) and a.get("id")}
        for item in base["aspects"]:
            override = by_id.get(item["id"])
            if not override:
                continue
            for field in ("hook", "what_happens", "gain_focus", "caution_note"):
                if _valid_bilingual(override.get(field)):
                    item[field] = _clean_bilingual_item(override[field])
            if _valid_bilingual(override.get("best_window")):
                item["best_window"] = _clean_bilingual_item(override["best_window"])
            _overlay_rich_section_fields(item, override)

    llm_conc = llm_data.get("conclusion")
    if isinstance(llm_conc, dict):
        if _valid_bilingual(llm_conc.get("year_outlook")):
            base["conclusion"]["year_outlook"] = _clean_bilingual_item(llm_conc["year_outlook"])
        if _valid_bilingual(llm_conc.get("closing_note")):
            base["conclusion"]["closing_note"] = _clean_bilingual_item(llm_conc["closing_note"])

        raw_gains = llm_conc.get("gains")
        if isinstance(raw_gains, list) and len(raw_gains) >= 2:
            valid_gains = [
                {
                    "field": _clean_bilingual_item(g["field"]),
                    "period": _clean_bilingual_item(g["period"]),
                    "summary": _clean_bilingual_item(g["summary"]),
                }
                for g in raw_gains
                if isinstance(g, dict)
                and _valid_bilingual(g.get("field"))
                and _valid_bilingual(g.get("period"))
                and _valid_bilingual(g.get("summary"))
            ]
            if valid_gains:
                base["conclusion"]["gains"] = valid_gains[:4]

        raw_cautions = llm_conc.get("cautions")
        if isinstance(raw_cautions, list) and len(raw_cautions) >= 2:
            valid_cautions = [
                {
                    "area": _clean_bilingual_item(c["area"]),
                    "period": _clean_bilingual_item(c["period"]),
                    "summary": _clean_bilingual_item(c["summary"]),
                }
                for c in raw_cautions
                if isinstance(c, dict)
                and _valid_bilingual(c.get("area"))
                and _valid_bilingual(c.get("period"))
                and _valid_bilingual(c.get("summary"))
            ]
            if valid_cautions:
                base["conclusion"]["cautions"] = valid_cautions[:4]

        _overlay_rich_section_fields(base["conclusion"], llm_conc)

    llm_recaps = llm_data.get("card_recaps")
    if isinstance(llm_recaps, dict):
        ov_cr = _clean_card_recap(llm_recaps.get("overview"))
        if ov_cr:
            base["overview"]["card_recap"] = ov_cr
        for item in base["aspects"]:
            asp_cr = _clean_card_recap(llm_recaps.get(item["id"]))
            if asp_cr:
                item["card_recap"] = asp_cr
        conc_cr = _clean_card_recap(llm_recaps.get("conclusion"))
        if conc_cr:
            base["conclusion"]["card_recap"] = conc_cr

    return base


def _call_llm_factory(system_prompt: str, user_prompt: str, provider: str = "groq", max_tokens: int = 5200) -> str:
    """Invoke Groq LLM backend for 2027 forecasting (Groq-only mode with strict JSON output)."""
    from services.llm.groq import GroqClient

    client = GroqClient()
    return client.generate(system_prompt, user_prompt, max_tokens=max_tokens, json_mode=True)


def _synthesize_batch_with_llm(
    system_prompt: str, math_brief: str, provider: str = "auto", max_tokens: int = 3000
) -> Optional[Dict[str, Any]]:
    raw = _call_llm_factory(system_prompt, math_brief, provider=provider, max_tokens=max_tokens)
    return _extract_json_block(raw)


def _retarget_year_recursive(obj: Any, year: int) -> Any:
    if year == 2027:
        return obj
    yr_s = str(year)
    if isinstance(obj, str):
        return obj.replace("2027", yr_s)
    if isinstance(obj, dict):
        return {k: _retarget_year_recursive(v, year) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_retarget_year_recursive(v, year) for v in obj]
    return obj


def synthesize_2027_with_llm(
    *,
    cache_seed: str,
    first_name: str,
    focus_key: str,
    natal: Dict[str, Any],
    essential_planets: List[Dict[str, Any]],
    dasha_2027: Dict[str, Any],
    sade_sati: Dict[str, Any],
    varshaphala: Dict[str, Any],
    months_out: List[Dict[str, Any]],
    eclipses_2027: List[Dict[str, Any]],
    golden_m: Dict[str, Any],
    caution_m: Dict[str, Any],
    vibe_score: float,
    use_llm: bool = True,
    llm_provider: str = "auto",
    target_year: int = 2027,
) -> Dict[str, Any]:
    """
    Produce hyper-specific, aspect-ordered annual forecast (300-500 words per section)
    using parallel LLM reasoning over Swiss Ephemeris natal signatures + safe fallback.
    """
    _ensure_env_loaded()
    norm_provider = "groq"

    cache_key = hashlib.sha256(f"v4_card_recap|{cache_seed}|yr={target_year}|prov={norm_provider}".encode("utf-8")).hexdigest()
    with _CACHE_LOCK:
        cached = _LLM_REPORT_CACHE.get(cache_key)
        if cached is not None:
            _LLM_REPORT_CACHE.move_to_end(cache_key)
            return cached

    signatures = _compute_chart_signatures(
        natal=natal,
        essential_planets=essential_planets,
        dasha_2027=dasha_2027,
        sade_sati=sade_sati,
        varshaphala=varshaphala,
        months_out=months_out,
        eclipses_2027=eclipses_2027,
    )

    blueprint = _build_deterministic_blueprint(
        first_name=first_name,
        natal=natal,
        essential_planets=essential_planets,
        dasha_2027=dasha_2027,
        sade_sati=sade_sati,
        varshaphala=varshaphala,
        months_out=months_out,
        eclipses_2027=eclipses_2027,
        golden_m=golden_m,
        caution_m=caution_m,
        vibe_score=vibe_score,
        signatures=signatures,
    )
    reasoning_source = "deterministic_engine"
    provider_used = "deterministic_engine"
    llm_latency_ms = 0

    llm_disabled = os.environ.get("DISABLE_Y27_LLM", "").strip() == "1"
    has_claude_key = bool(os.environ.get("Claude_API") or os.environ.get("ANTHROPIC_API_KEY"))
    has_groq_key = bool(
        os.environ.get("GROQ_API_KEY")
        or any(k.startswith("GROQ_API_KEY") and v for k, v in os.environ.items())
    )
    can_call_provider = has_groq_key

    if use_llm and not llm_disabled and can_call_provider:
        peak_months = sorted(months_out, key=lambda m: m["score"], reverse=True)[:4]
        low_months = sorted(months_out, key=lambda m: m["score"])[:3]
        phase_dates = "; ".join(
            f"Chapter {idx + 1}: {s['start']} to {s['end']}"
            for idx, s in enumerate(dasha_2027.get("segments", []))
        )
        pause_dates = ", ".join(e.get("date", "") for e in eclipses_2027 if e.get("date")) or "Feb & Aug 2027"
        month_scores_str = ", ".join(
            f"{m['short_name']}={m['score']}/100({m['status']})"
            for m in months_out
        )
        career_win_str = _window_for_months(months_out, {10, 11, 6, 1})
        rel_win_str = _window_for_months(months_out, {7, 5, 11, 2})
        fin_win_str = _window_for_months(months_out, {2, 11, 9, 5})
        health_win_str = _window_for_months(months_out, {1, 5, 9})
        pace_note = (
            "Discipline & steady sleep/budget matter extra in 2027 — steady patience beats rushing."
            if sade_sati.get("active")
            else "Clear upward progression once early spring clutter and overthinking clear."
        )

        top_months_str = ", ".join(f"{m['month_name']}({m['score']})" for m in peak_months)
        low_months_str = ", ".join(f"{m['month_name']}({m['score']})" for m in low_months)

        math_brief = (
            f"SEEKER NAME: {first_name} | PRIMARY FOCUS: {focus_key}\n"
            f"OVERALL 2027 SCORE: {round(vibe_score, 1)}/10 | ANNUAL STRENGTH INDEX: {varshaphala['strength_score']}/100\n"
            f"GOLDEN PEAK MONTH: {golden_m['month_name']} ({golden_m['score']}/100)\n"
            f"CAUTION MONTH: {caution_m['month_name']} ({caution_m['score']}/100)\n"
            f"TOP SURGE MONTHS: {top_months_str}\n"
            f"QUIET / CAREFUL MONTHS: {low_months_str}\n"
            f"PERSONAL TURNING-POINT TIMELINE IN 2027: {phase_dates}\n"
            f"LIFE-AREA PEAK WINDOWS (already computed from native timing):\n"
            f"- Career & Authority Window: {career_win_str}\n"
            f"- Love & Family Harmony Window: {rel_win_str}\n"
            f"- Finance & Dues Recovery Window: {fin_win_str}\n"
            f"- Health & Stamina Recovery Window: {health_win_str}\n"
            f"SENSITIVE PAUSE DATES (hold big loans/resignations/arguments): {pause_dates}\n"
            f"CORE TEMPO ADVICE: {pace_note}\n"
            f"MONTHLY MOMENTUM PROFILE: {month_scores_str}"
        )

        voice_rules = (
            f"You are a sharp, insightful personal forecast writer speaking directly 1-on-1 to {first_name} about 2027.\n"
            "STRICT ZERO-JARGON & HOOK WRITING RULES:\n"
            "1. ALL timing windows above are already derived from this person's birth data. NEVER mention astrology terms, planets (no Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu, Surya, Shani, Guru, etc.—not even metaphorically like 'sun energy' or 'lunar rhythm'!), no house numbers, no zodiac signs, no Dasha/Antardasha/Muntha/Varshesh/Lagna/Nakshatra/BAV terms anywhere!\n"
            "2. Speak ONLY in vivid, direct, simple human language filled with strong hooks: specific months, real workplace/relationship/money/health scenarios, clear rewards, and practical warnings.\n"
            "3. Keep 'best_window' ultra-crisp (4–8 words max, e.g. 'Jul & Sep 2027'), highlights to 1–2 crisp lines, and each bullet to 1 punchy sentence.\n"
            "4. NEVER invent fake rupee amounts or fictional percentages. Highlight key months and hooks using **double-asterisks**. NEVER prefix paragraphs with 'Paragraph 1 -'. NEVER put unescaped double-quotes (\") inside text values—use single quotes (').\n"
            "5. Write BOTH crisp natural English ('en') AND warm conversational Hinglish ('hinglish'). Keep each detailed section concise at 305 to 335 words total per language so it fits cleanly on a single PDF page."
        )

        card_recap_obj = '{"kicker":{"en":"...","hinglish":"..."},"hook_line":{"en":"...","hinglish":"..."},"spots":[{"label":{"en":"...","hinglish":"..."},"text":{"en":"...","hinglish":"..."},"tone":"win|alert|focus"}],"action_tip":{"en":"...","hinglish":"..."}}'

        section_prompts = [
            (
                f"{voice_rules}\nDOMAIN SCOPE: Overall 2027 Executive Overview — PACK THIS SECTION WITH THE MOST HOOKS! Cover Career Jump, Money/Dues Inflow, Love Turn, Travel Cue, Golden Peak, and Red-Flag Trap. Keep total length 305–335 words per language (detailed_reading: 3 concise paragraphs, highlighted_points: 5–6 crisp 1-line hooks, bullet_points: 5–6 crisp 1-line hooks).\n"
                'Schema: {"overview":{"hook_headline":{"en":"...","hinglish":"..."},"summary":{"en":"...","hinglish":"..."},"detailed_reading":[{"en":"...","hinglish":"..."}],"highlighted_points":[{"en":"**Career Jump (May-Jun):** ...","hinglish":"..."}],"bullet_points":[{"en":"**Feb Caution Hold:** ...","hinglish":"..."}]}}'
            ),
            (
                f"{voice_rules}\nDOMAIN SCOPE: Strictly Career, authority, job switches & clients (output ZERO planet/astrology jargon). Generate ONLY aspect id='career' (detailed_reading: 3 concise paragraphs, highlighted_points: 3 items, bullet_points: 4 items).\n"
                'Schema: {"aspects":[{"id":"career","best_window":{"en":"...","hinglish":"..."},"hook":{"en":"...","hinglish":"..."},"what_happens":{"en":"...","hinglish":"..."},"detailed_reading":[{"en":"...","hinglish":"..."}],"highlighted_points":[{"en":"**Best Career Move:** ...","hinglish":"..."}],"bullet_points":[{"en":"**Jun-Jul Promotion:** ...","hinglish":"..."}],"gain_focus":{"en":"...","hinglish":"..."},"caution_note":{"en":"...","hinglish":"..."}}]}'
            ),
            (
                f"{voice_rules}\nDOMAIN SCOPE: Strictly Romantic Love, Marriage, Partner Emotions & Family Harmony (output ZERO planet/astrology jargon). DO NOT write about career! Generate ONLY aspect id='relationship' (detailed_reading: 3 concise paragraphs, highlighted_points: 3 items, bullet_points: 4 items).\n"
                'Schema: {"aspects":[{"id":"relationship","best_window":{"en":"...","hinglish":"..."},"hook":{"en":"...","hinglish":"..."}},"what_happens":{"en":"...","hinglish":"..."},"detailed_reading":[{"en":"...","hinglish":"..."}],"highlighted_points":[{"en":"**Warmest Stretch:** ...","hinglish":"..."}],"bullet_points":[{"en":"**Spring Clarity:** ...","hinglish":"..."}],"gain_focus":{"en":"...","hinglish":"..."},"caution_note":{"en":"...","hinglish":"..."}}]}'
            ),
            (
                f"{voice_rules}\nDOMAIN SCOPE: Strictly Income, Cashflow, Dues Recovery, Savings & Investments (output ZERO planet/astrology jargon). Generate ONLY aspect id='finance' (detailed_reading: 3 concise paragraphs, highlighted_points: 3 items, bullet_points: 4 items).\n"
                'Schema: {"aspects":[{"id":"finance","best_window":{"en":"...","hinglish":"..."},"hook":{"en":"...","hinglish":"..."},"what_happens":{"en":"...","hinglish":"..."},"detailed_reading":[{"en":"...","hinglish":"..."}],"highlighted_points":[{"en":"**Top Cashflow Window:** ...","hinglish":"..."}],"bullet_points":[{"en":"**Dues Recovery:** ...","hinglish":"..."}],"gain_focus":{"en":"...","hinglish":"..."},"caution_note":{"en":"...","hinglish":"..."}}]}'
            ),
            (
                f"{voice_rules}\nDOMAIN SCOPE: Strictly Physical Vitality, Sleep, Digestion, Nervous Energy & Medical Care (output ZERO planet/astrology jargon). Generate ONLY aspect id='health' (detailed_reading: 3 concise paragraphs, highlighted_points: 3 items, bullet_points: 4 items).\n"
                'Schema: {"aspects":[{"id":"health","best_window":{"en":"...","hinglish":"..."},"hook":{"en":"...","hinglish":"..."},"what_happens":{"en":"...","hinglish":"..."},"detailed_reading":[{"en":"...","hinglish":"..."}],"highlighted_points":[{"en":"**Daily Anchor:** ...","hinglish":"..."}],"bullet_points":[{"en":"**Energy Rebound:** ...","hinglish":"..."}],"gain_focus":{"en":"...","hinglish":"..."},"caution_note":{"en":"...","hinglish":"..."}}]}'
            ),
            (
                f"{voice_rules}\nDOMAIN SCOPE: Overall 2027 Conclusion showing top gains and cautions with periods (output ZERO planet/astrology jargon). Generate ONLY 'conclusion' (detailed_reading: 2 concise paragraphs, highlighted_points: 3 items, gains: 3 items, cautions: 3 items).\n"
                'Schema: {"conclusion":{"year_outlook":{"en":"...","hinglish":"..."},"detailed_reading":[{"en":"...","hinglish":"..."}],"highlighted_points":[{"en":"**Defining Pivot:** ...","hinglish":"..."}}],"gains":[{"field":{"en":"...","hinglish":"..."},"period":{"en":"...","hinglish":"..."},"summary":{"en":"...","hinglish":"..."}}],"cautions":[{"area":{"en":"...","hinglish":"..."},"period":{"en":"...","hinglish":"..."},"summary":{"en":"...","hinglish":"..."}}],"closing_note":{"en":"...","hinglish":"..."}}}'
            ),
            (
                f"You are curating ultra-short, hyper-specific Website Story Cards for {first_name}'s 2027 forecast. "
                "CRITICAL: For 'overview', 'career', and 'relationship', YOU decide what exact 3 high-curiosity spotlights matter MOST to show visually on a mobile/web Story card for THIS specific birth timing! "
                "Pick sharp, custom dynamic labels tailored to THIS person (e.g. 'May Career Jump', 'Hidden Promotion Trap', 'Stuck Dues Return', 'Honest Partner Talk') — ZERO generic boilerplate, ZERO planet/astrology words, crisp 1-sentence 'text', crisp 'kicker', bold 'hook_line', and 1 concrete 'action_tip' in BOTH English and Hinglish. Return ONLY valid JSON matching the schema.\n"
                f'Schema: {{"card_recaps":{{"overview":{card_recap_obj},"career":{card_recap_obj},"relationship":{card_recap_obj}}}}}'
            ),
            (
                f"You are curating ultra-short, hyper-specific Website Story Cards for {first_name}'s 2027 forecast. "
                "CRITICAL: For 'finance', 'health', and 'conclusion', YOU decide what exact 3 high-curiosity spotlights matter MOST to show visually on a mobile/web Story card for THIS specific birth timing! "
                "Pick sharp, custom dynamic labels tailored to THIS person (e.g. 'Salary Surge Date', 'Loan Red Flag', 'Energy Crash Week', 'Routine Anchor', 'Biggest Year Rule') — ZERO generic boilerplate, ZERO planet/astrology words, crisp 1-sentence 'text', crisp 'kicker', bold 'hook_line', and 1 concrete 'action_tip' in BOTH English and Hinglish. Return ONLY valid JSON matching the schema.\n"
                f'Schema: {{"card_recaps":{{"finance":{card_recap_obj},"health":{card_recap_obj},"conclusion":{card_recap_obj}}}}}'
            ),
        ]

        if target_year != 2027:
            math_brief = _retarget_year_recursive(math_brief, target_year)
            voice_rules = _retarget_year_recursive(voice_rules, target_year)
            section_prompts = _retarget_year_recursive(section_prompts, target_year)

        t0 = time.time()
        workers = 4
        batch_budget = 160.0 if norm_provider == "claude" else 48.0
        section_max_tokens = 3800 if norm_provider == "claude" else 5200
        pool = ThreadPoolExecutor(max_workers=workers)
        try:
            futs = [
                pool.submit(_synthesize_batch_with_llm, sp, math_brief, norm_provider, section_max_tokens)
                for sp in section_prompts
            ]
            parts_out = []
            for fut in futs:
                remaining = max(2.0, batch_budget - (time.time() - t0))
                try:
                    parts_out.append(fut.result(timeout=remaining))
                except Exception as sub_exc:
                    print(f"[Year2027LLM] Batch warning ({norm_provider}): {sub_exc}", flush=True)
                    parts_out.append(None)

            merged_any = False
            for part in parts_out:
                if part:
                    _merge_llm_output(blueprint, part)
                    merged_any = True
            llm_latency_ms = int((time.time() - t0) * 1000)
            if merged_any:
                reasoning_source = "llm"
                provider_used = norm_provider
                print(f"[Year2027LLM] Synthesized via {norm_provider} in {llm_latency_ms}ms", flush=True)
        except Exception as exc:
            llm_latency_ms = int((time.time() - t0) * 1000)
            print(f"[Year2027LLM] Falling back to deterministic Jyotish engine ({exc})", flush=True)
        finally:
            pool.shutdown(wait=False, cancel_futures=True)

    if target_year != 2027:
        blueprint = _retarget_year_recursive(blueprint, target_year)

    result = {
        **blueprint,
        "reasoning_source": reasoning_source,
        "llm_provider_used": provider_used,
        "llm_latency_ms": llm_latency_ms,
        "chart_signatures": {
            "dasha_timeline": signatures["dasha_timeline_str"],
            "transit_hits": signatures["transit_hits"],
            "strong_bav_planets": signatures["strong_bav_planets"],
            "weak_bav_planets": signatures["weak_bav_planets"],
        },
    }
    with _CACHE_LOCK:
        _LLM_REPORT_CACHE[cache_key] = result
        if len(_LLM_REPORT_CACHE) > _MAX_CACHE_ENTRIES:
            _LLM_REPORT_CACHE.popitem(last=False)
    return result

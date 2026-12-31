"""
Know Your Year: Aapka 2027 Kaisa Rahega — Modular Vedic Astrology Engine.

Computes a complete 2027 Annual Horoscope report using Lahiri Sidereal Zodiac
(Swiss Ephemeris) across three calculation layers:
  1. Natal Chart Basics (Lagna, Chandra Rashi, Janma Nakshatra, Ashtakavarga)
  2. Macro 2027 Themes (Vimshottari Dasha, Slow Gochar + Sade Sati/Dhaiya, Varshaphala Muntha & Varshesh)
  3. Micro Monthly Triggers Jan-Dec 2027 (Surya Sankranti, Fast Transits, Retrogrades, Eclipses, BAV weighting)

All generated copy is returned in both English (`en`) and natural Hinglish (`hinglish`)
so the UI can switch languages instantaneously.
"""

from __future__ import annotations

import datetime
import math
from functools import lru_cache
from typing import Any, Dict, List, Optional, Protocol, Tuple

import swisseph as swe

from backend.astrology.dasha import calculate_full_vimshottari, get_current_periods
from backend.astrology.strength import compute_ashtakavarga
from backend.utils.date_parser import parse_date_str, parse_time_str
from services.astrology.nakshatra import calculate_nakshatra
from services.astrology.planets import (
    EXALTATION_DEBILITATION,
    PLANET_NAMES_SANSKRIT,
    SIGN_LORDS,
    ZODIAC_SIGNS,
    get_planet_dignity,
    get_sign_name,
)
from services.astrology.swiss_ephemeris import (
    datetime_to_jd,
    get_house_cusps,
    get_lahiri_ayanamsa,
    get_sidereal_positions,
)

TARGET_YEAR = 2027

MONTH_NAMES = [
    "",
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]

MONTH_SHORT = [
    "", "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]

SIGN_HINDI = {
    "Aries": "Mesh",
    "Taurus": "Vrishabha",
    "Gemini": "Mithun",
    "Cancer": "Karka",
    "Leo": "Simha",
    "Virgo": "Kanya",
    "Libra": "Tula",
    "Scorpio": "Vrishchika",
    "Sagittarius": "Dhanu",
    "Capricorn": "Makar",
    "Aquarius": "Kumbh",
    "Pisces": "Meen",
}

SIGN_ELEMENT = {
    "Aries": "Fire", "Leo": "Fire", "Sagittarius": "Fire",
    "Taurus": "Earth", "Virgo": "Earth", "Capricorn": "Earth",
    "Gemini": "Air", "Libra": "Air", "Aquarius": "Air",
    "Cancer": "Water", "Scorpio": "Water", "Pisces": "Water",
}

HOUSE_THEME_EN = {
    1: "Self, confidence & vitality",
    2: "Wealth, savings & family stability",
    3: "Courage, communication & short journeys",
    4: "Home, peace of mind & property",
    5: "Creativity, romance & learning",
    6: "Daily routine, competition & recovery",
    7: "Partnerships, marriage & collaborations",
    8: "Deep transformation & hidden gains",
    9: "Luck, mentors, higher learning & long travel",
    10: "Career growth, status & leadership",
    11: "Income, network gains & fulfilled ambitions",
    12: "Foreign connections, spiritual rest & expenses",
}

HOUSE_THEME_HINGLISH = {
    1: "personality, confidence aur health",
    2: "paisa, savings aur family stability",
    3: "mehnat, communication aur chhoti trips",
    4: "ghar, sukoon aur property matters",
    5: "creativity, love life aur naye skills",
    6: "routine, competition jeetna aur fitness",
    7: "shaadi, partnerships aur relationships",
    8: "bada badlav, research aur sudden gains",
    9: "kismat, mentors aur lambi yatra",
    10: "career breakthrough, promotion aur izzat",
    11: "income growth, network aur wishes poori hona",
    12: "videsh connections, inner peace aur kharchon ka balance",
}

PLANET_FRIENDLY_NAME = {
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

PLANET_REMEDIES: Dict[str, Tuple[str, str]] = {
    "sun": (
        "Offer morning water (Arghya) to the rising Sun and eat light before sunset on Sundays.",
        "Har Sunday subah ugte Surya ko jal chadhayein aur apna routine disciplined rakhein.",
    ),
    "moon": (
        "Keep a quiet 10-minute hydration and breathwork ritual before sleep; spend time near water or nature.",
        "Raat ko sone se pehle 10 minute shaant meditation aur paani ke paas waqt bitayein.",
    ),
    "mars": (
        "Channel physical energy through brisk morning exercise and avoid impulsive arguments.",
        "Subah brisk exercise se energy channel karein aur gusse ya jaldbazi mein faisle na lein.",
    ),
    "mercury": (
        "Write clear weekly priorities, speak calmly, and donate green stationery or feed green fodder on Wednesdays.",
        "Wednesday ko green daan ya kisi student ki help karein, aur har deal likhit mein pakki karein.",
    ),
    "jupiter": (
        "Respect mentors, read wisdom literature for 10 minutes daily, and share knowledge on Thursdays.",
        "Thursday ko mentors/teachers ka aashirwad lein aur kisi ko sahi guidance zaroor dein.",
    ),
    "venus": (
        "Keep your workspace clean and fragrant, value harmony in relationships, and practice Friday gratitude.",
        "Friday ko safai, khushboo aur apno ke saath meethi baatein rakhein — positivity badhegi.",
    ),
    "saturn": (
        "Stay punctual, keep promises to teammates and helpers, and light a sesame-oil diya on Saturday evening.",
        "Saturday shaam ko til ke tel ka diya jalayein aur mehnat-mazdoor ya helpers ka sammaan karein.",
    ),
    "rahu": (
        "Double-check fine print before major decisions and reduce late-night screen scrolling.",
        "Kisi bhi badi deal ya message par bharosa karne se pehle 2 baar fact-check zaroor karein.",
    ),
    "ketu": (
        "Start mornings with 5 minutes of silent mindfulness before checking notifications.",
        "Subah phone dekhne se pehle 5 minute quiet mindfulness rakhein — clarity tez hogi.",
    ),
}


# ===================================================================
# Modular Ephemeris Provider Interface (Swappable & Cached)
# ===================================================================

class EphemerisProvider(Protocol):
    """Protocol allowing Swiss Ephemeris to be swapped or wrapped with external APIs."""

    def get_year_snapshot(self, year: int) -> Dict[str, Any]: ...
    def compute_natal_chart(
        self, dob: datetime.date, tob: datetime.time, lat: float, lon: float, tz_offset: float
    ) -> Dict[str, Any]: ...
    def compute_solar_return(
        self, year: int, natal_sun_lon: float, dob: datetime.date, lat: float, lon: float, tz_offset: float
    ) -> Dict[str, Any]: ...


def _wrap_diff_180(a: float, b: float) -> float:
    """Signed angular difference (a - b) wrapped into [-180, 180)."""
    d = (a - b + 180.0) % 360.0 - 180.0
    return d


@lru_cache(maxsize=4)
def _cached_year_snapshot(year: int) -> Dict[str, Any]:
    """
    Precompute and cache a full year's daily sidereal positions, speeds,
    Surya Sankranti dates, slow-planet transitions, and Solar/Lunar eclipses.
    """
    start_date = datetime.date(year, 1, 1)
    end_date = datetime.date(year, 12, 31)
    days: List[Dict[str, Any]] = []

    swe_speed_ids = {
        "sun": swe.SUN,
        "moon": swe.MOON,
        "mars": swe.MARS,
        "mercury": swe.MERCURY,
        "jupiter": swe.JUPITER,
        "venus": swe.VENUS,
        "saturn": swe.SATURN,
    }

    cur = start_date
    while cur <= end_date:
        jd = datetime_to_jd(cur.year, cur.month, cur.day, 12.0)
        pos = get_sidereal_positions(jd)
        retro = {}
        for pname, pid in swe_speed_ids.items():
            res = swe.calc_ut(jd, pid, swe.FLG_SIDEREAL | swe.FLG_SPEED)
            retro[pname] = res[0][3] < 0
        days.append({"date": cur, "jd": jd, "positions": pos, "retro": retro})
        cur += datetime.timedelta(days=1)

    # Track sign transitions across the year for Sun (Sankranti), slow planets, and fast planets
    tracked_planets = ["sun", "mars", "mercury", "venus", "jupiter", "saturn", "rahu", "ketu"]
    transitions: Dict[str, List[Dict[str, Any]]] = {p: [] for p in tracked_planets}

    for p in tracked_planets:
        prev_sign = None
        for entry in days:
            s = get_sign_name(entry["positions"][p])
            if s != prev_sign:
                transitions[p].append({
                    "date": entry["date"].isoformat(),
                    "month": entry["date"].month,
                    "sign": s,
                    "sign_idx": int(entry["positions"][p] // 30),
                })
                prev_sign = s

    # Compute Solar & Lunar Eclipses via Swiss Ephemeris
    eclipses: List[Dict[str, Any]] = []
    jd_end_year = datetime_to_jd(year, 12, 31, 23.99)

    jd_cursor = datetime_to_jd(year, 1, 1, 0.0)
    while jd_cursor < jd_end_year:
        _ret, tret = swe.sol_eclipse_when_glob(jd_cursor, swe.FLG_SWIEPH)
        if not tret or tret[0] <= 0 or tret[0] > jd_end_year:
            break
        y, m, d, _hr = swe.revjul(tret[0])
        epos = get_sidereal_positions(tret[0])
        sun_lon = epos["sun"]
        eclipses.append({
            "kind": "solar",
            "date": f"{y:04d}-{m:02d}-{d:02d}",
            "month": int(m),
            "sign": get_sign_name(sun_lon),
            "sign_idx": int(sun_lon // 30),
            "degree": round(sun_lon % 30.0, 2),
        })
        jd_cursor = tret[0] + 10.0

    jd_cursor = datetime_to_jd(year, 1, 1, 0.0)
    while jd_cursor < jd_end_year:
        _ret, tret = swe.lun_eclipse_when(jd_cursor, swe.FLG_SWIEPH)
        if not tret or tret[0] <= 0 or tret[0] > jd_end_year:
            break
        y, m, d, _hr = swe.revjul(tret[0])
        epos = get_sidereal_positions(tret[0])
        moon_lon = epos["moon"]
        eclipses.append({
            "kind": "lunar",
            "date": f"{y:04d}-{m:02d}-{d:02d}",
            "month": int(m),
            "sign": get_sign_name(moon_lon),
            "sign_idx": int(moon_lon // 30),
            "degree": round(moon_lon % 30.0, 2),
        })
        jd_cursor = tret[0] + 10.0

    eclipses.sort(key=lambda e: e["date"])

    # Aggregate per-month summary for fast monthly synthesis
    monthly_summary: Dict[int, Dict[str, Any]] = {}
    for month in range(1, 13):
        m_days = [d for d in days if d["date"].month == month]
        mid_entry = m_days[min(14, len(m_days) - 1)]

        # Surya Sankranti inside this month (Sun enters a new sign)
        sankranti = next(
            (t for t in transitions["sun"] if t["month"] == month and t["date"] != f"{year}-01-01"),
            None,
        )
        if sankranti is None:
            #Fallback to mid-month sun sign
            sun_lon = mid_entry["positions"]["sun"]
            sankranti = {
                "date": mid_entry["date"].isoformat(),
                "month": month,
                "sign": get_sign_name(sun_lon),
                "sign_idx": int(sun_lon // 30),
            }

        # Retrogrades active in month
        retro_active: List[Dict[str, Any]] = []
        for p in ("mercury", "venus", "mars", "jupiter", "saturn"):
            r_dates = [d["date"] for d in m_days if d["retro"].get(p)]
            if r_dates:
                retro_active.append({
                    "planet": p,
                    "label": PLANET_FRIENDLY_NAME[p],
                    "start": r_dates[0].isoformat(),
                    "end": r_dates[-1].isoformat(),
                    "days_count": len(r_dates),
                })

        # Slow & fast transitions in month (excluding Jan 1 seed)
        month_ingressions: List[Dict[str, Any]] = []
        for p in ("jupiter", "saturn", "mars", "venus", "mercury"):
            for tr in transitions[p]:
                if tr["month"] == month and tr["date"] != f"{year}-01-01":
                    month_ingressions.append({"planet": p, **tr})

        monthly_summary[month] = {
            "mid_date": mid_entry["date"].isoformat(),
            "mid_positions": mid_entry["positions"],
            "sankranti": sankranti,
            "retrogrades": retro_active,
            "eclipses": [e for e in eclipses if e["month"] == month],
            "ingressions": month_ingressions,
        }

    return {
        "year": year,
        "days": days,
        "transitions": transitions,
        "eclipses": eclipses,
        "monthly": monthly_summary,
    }


class SwissEphemeris2027Provider:
    """Default Swiss Ephemeris (Lahiri Sidereal) provider implementation."""

    def get_year_snapshot(self, year: int = TARGET_YEAR) -> Dict[str, Any]:
        return _cached_year_snapshot(year)

    def compute_natal_chart(
        self,
        dob: datetime.date,
        tob: datetime.time,
        lat: float,
        lon: float,
        tz_offset: float,
    ) -> Dict[str, Any]:
        local_hour = tob.hour + tob.minute / 60.0 + tob.second / 3600.0
        dt_local = datetime.datetime(dob.year, dob.month, dob.day, tob.hour, tob.minute, tob.second)
        dt_utc = dt_local - datetime.timedelta(hours=tz_offset)
        hour_utc = dt_utc.hour + dt_utc.minute / 60.0 + dt_utc.second / 3600.0

        jd = datetime_to_jd(dt_utc.year, dt_utc.month, dt_utc.day, hour_utc)
        ayanamsa_deg = get_lahiri_ayanamsa(jd)
        positions = get_sidereal_positions(jd)
        ascendant, _cusps = get_house_cusps(jd, lat, lon)
        moon_lon = positions["moon"]
        nak_info = calculate_nakshatra(moon_lon)

        return {
            "jd": jd,
            "ayanamsa_deg": round(ayanamsa_deg, 4),
            "positions": positions,
            "ascendant": ascendant,
            "ascendant_sign": get_sign_name(ascendant),
            "ascendant_sign_idx": int(ascendant // 30),
            "moon_sign": get_sign_name(moon_lon),
            "moon_sign_idx": int(moon_lon // 30),
            "nakshatra": nak_info["name"],
            "pada": nak_info["pada"],
            "nakshatra_lord": nak_info["lord"],
            "local_hour": local_hour,
        }

    def compute_solar_return(
        self,
        year: int,
        natal_sun_lon: float,
        dob: datetime.date,
        lat: float,
        lon: float,
        tz_offset: float,
    ) -> Dict[str, Any]:
        """Binary search exact 2027 moment when Sidereal Sun returns to natal Sun longitude."""
        bday_month = dob.month
        bday_day = 28 if (dob.month == 2 and dob.day == 29) else dob.day
        approx_bday = datetime.date(year, bday_month, bday_day)

        jd_low = datetime_to_jd(approx_bday.year, approx_bday.month, approx_bday.day, 12.0) - 2.5
        jd_high = jd_low + 5.0

        # Refine window around exact crossing
        jd_mid = (jd_low + jd_high) / 2.0
        for _ in range(34):
            jd_mid = (jd_low + jd_high) / 2.0
            sun_mid = get_sidereal_positions(jd_mid)["sun"]
            diff = _wrap_diff_180(sun_mid, natal_sun_lon)
            if abs(diff) < 1e-5:
                break
            if diff < 0:
                jd_low = jd_mid
            else:
                jd_high = jd_mid

        y, m, d, hr_utc = swe.revjul(jd_mid)
        varsha_asc, _cusps = get_house_cusps(jd_mid, lat, lon)
        varsha_positions = get_sidereal_positions(jd_mid)

        return {
            "jd": jd_mid,
            "return_date": f"{y:04d}-{m:02d}-{d:02d}",
            "return_hour_utc": round(hr_utc, 2),
            "varsha_lagna": get_sign_name(varsha_asc),
            "varsha_lagna_idx": int(varsha_asc // 30),
            "varsha_ascendant_deg": varsha_asc,
            "varsha_positions": varsha_positions,
        }


DEFAULT_EPHEMERIS_PROVIDER = SwissEphemeris2027Provider()


# ===================================================================
# Helper Calculations: Whole Sign Houses, Varshaphala, Sade Sati, BAV
# ===================================================================

def _whole_sign_house(target_sign_idx: int, ref_sign_idx: int) -> int:
    return ((target_sign_idx - ref_sign_idx) % 12) + 1


def _compute_varshaphala_summary(
    natal: Dict[str, Any],
    dob: datetime.date,
    lat: float,
    lon: float,
    tz_offset: float,
    provider: EphemerisProvider,
    year: int = TARGET_YEAR,
) -> Dict[str, Any]:
    """Compute 2027 Varshaphala: Varsha Lagna, Muntha sign/house, Varshesh (Year Lord) & strength."""
    sr = provider.compute_solar_return(
        year=year,
        natal_sun_lon=natal["positions"]["sun"],
        dob=dob,
        lat=lat,
        lon=lon,
        tz_offset=tz_offset,
    )
    age_in_year = max(0, year - dob.year)
    natal_lagna_idx = natal["ascendant_sign_idx"]
    muntha_sign_idx = (natal_lagna_idx + age_in_year) % 12
    muntha_sign = ZODIAC_SIGNS[muntha_sign_idx]
    varsha_lagna_idx = sr["varsha_lagna_idx"]
    muntha_house = _whole_sign_house(muntha_sign_idx, varsha_lagna_idx)

    # Candidate Year Lords (Pancha-Adhikari subset ranked cleanly by Varshaphala dignity & house)
    candidates = [
        SIGN_LORDS[muntha_sign],
        SIGN_LORDS[natal["ascendant_sign"]],
        SIGN_LORDS[sr["varsha_lagna"]],
        "jupiter",
        "sun",
    ]
    # Deduplicate preserving priority order
    seen = set()
    unique_candidates = [c for c in candidates if not (c in seen or seen.add(c))]

    best_lord = unique_candidates[0]
    best_score = -1
    varsha_pos = sr["varsha_positions"]

    for cand in unique_candidates:
        c_lon = varsha_pos.get(cand, 0.0)
        c_sign_idx = int(c_lon // 30)
        c_house = _whole_sign_house(c_sign_idx, varsha_lagna_idx)
        dignity = get_planet_dignity(cand, c_lon)
        score = 50
        if "Exalted" in dignity:
            score += 26
        elif dignity == "Own Sign":
            score += 20
        elif "Debilitated" in dignity:
            score -= 14
        if c_house in (1, 4, 7, 10, 5, 9, 11, 2):
            score += 14
        elif c_house in (6, 8, 12):
            score -= 12
        # Aspect / Kendra check to Varsha Lagna
        if c_house in (1, 4, 7, 10):
            score += 6
        if score > best_score:
            best_score = score
            best_lord = cand

    # Muntha house quality modifier
    muntha_bonus = 0
    if muntha_house in (1, 2, 3, 5, 9, 10, 11):
        muntha_bonus = 12
    elif muntha_house == 4:
        muntha_bonus = 6
    elif muntha_house in (6, 8, 12):
        muntha_bonus = -10
    elif muntha_house == 7:
        muntha_bonus = 2

    strength_score = max(42, min(95, best_score + muntha_bonus))

    if muntha_house in (9, 10, 11):
        muntha_theme_en = "boosts fortune, status, and gains"
        muntha_theme_hi = "kismat, status aur aamdani ko boost karega"
    elif muntha_house in (1, 2, 5):
        muntha_theme_en = "lifts confidence and steady savings"
        muntha_theme_hi = "confidence aur savings ko strong karega"
    elif muntha_house in (3, 4, 7):
        muntha_theme_en = "rewards discipline, home peace, and alliances"
        muntha_theme_hi = "mehnat, ghar ki shanti aur partnerships se faayda dega"
    else:
        muntha_theme_en = "favors calm pacing, research, and wellness"
        muntha_theme_hi = "shant planning, research aur health par dhyan dilaayega"

    return {
        "solar_return_date": sr["return_date"],
        "varsha_lagna": sr["varsha_lagna"],
        "muntha_sign": muntha_sign,
        "muntha_house": muntha_house,
        "varshesh": best_lord,
        "varshesh_label": PLANET_FRIENDLY_NAME[best_lord],
        "strength_score": strength_score,
        "summary": {
            "en": f"Muntha in {muntha_sign} (H{muntha_house}) with Year Lord {PLANET_FRIENDLY_NAME[best_lord]} ({strength_score}/100) {muntha_theme_en}.",
            "hinglish": f"Muntha {muntha_sign} (H{muntha_house}) aur Varshesh {PLANET_FRIENDLY_NAME[best_lord]} ({strength_score}/100) {muntha_theme_hi}.",
        },
    }


def _compute_sade_sati_status(moon_sign_idx: int, snapshot: Dict[str, Any]) -> Dict[str, Any]:
    """Check Saturn transits in target year relative to natal Moon (Sade Sati / Dhaiya / Clear)."""
    yr = int(snapshot.get("year", TARGET_YEAR))
    sat_transitions = snapshot.get("transitions", {}).get("saturn", [])
    sat_signs: List[int] = []
    for tr in sat_transitions:
        s_idx = int(tr.get("sign_idx", 11))
        if s_idx not in sat_signs:
            sat_signs.append(s_idx)
    if not sat_signs:
        sat_signs = [11]

    phase_map = {
        12: ("Sade Sati (Rising / 1st Phase)", "Sade Sati (1st Phase — Shuruat)"),
        1: ("Sade Sati (Peak / 2nd Phase)", "Sade Sati (Peak 2nd Phase)"),
        2: ("Sade Sati (Setting / 3rd Phase)", "Sade Sati (3rd Phase — Uttarti Hui)"),
        4: ("Shani Dhaiya (4th House)", "Shani Dhaiya (4th House)"),
        8: ("Ashtama Shani / Dhaiya (8th House)", "Ashtama Shani Dhaiya (8th House)"),
    }

    houses_visited = [_whole_sign_house(s_idx, moon_sign_idx) for s_idx in sat_signs]
    hits = [phase_map[h] for h in houses_visited if h in phase_map]

    if hits:
        return {
            "active": True,
            "label": hits[0][0],
            "label_hinglish": hits[0][1],
            "houses_from_moon": {f"phase_{idx+1}": h for idx, h in enumerate(houses_visited)},
            "shifted_mid_year": len(sat_signs) > 1,
        }

    return {
        "active": False,
        "label": f"No Sade Sati or Dhaiya in {yr}",
        "label_hinglish": f"{yr} mein Sade Sati ya Dhaiya nahi hai",
        "houses_from_moon": {f"phase_{idx+1}": h for idx, h in enumerate(houses_visited)},
        "shifted_mid_year": False,
    }


def _collect_2027_dashas(moon_lon: float, dob: datetime.date, year: int = TARGET_YEAR) -> Dict[str, Any]:
    """Extract all Vimshottari Mahadasha + Antardasha combinations active inside target year."""
    timeline = calculate_full_vimshottari(moon_lon, dob, depth=1)
    y_start = f"{year}-01-01"
    y_end = f"{year}-12-31"

    segments: List[Dict[str, Any]] = []
    for maha in timeline:
        if maha.end < y_start or maha.start > y_end:
            continue
        for antar in maha.sub_periods:
            if antar.end < y_start or antar.start > y_end:
                continue
            ov_start = max(y_start, antar.start)
            ov_end = min(y_end, antar.end)
            segments.append({
                "mahadasha": maha.planet,
                "antardasha": antar.planet,
                "combination": f"{maha.planet.capitalize()}–{antar.planet.capitalize()}",
                "start": ov_start,
                "end": ov_end,
            })

    if not segments:
        cur = get_current_periods(timeline, datetime.date(year, 6, 15))
        m_p = cur.current_mahadasha.planet if cur.current_mahadasha else "sun"
        a_p = cur.current_antardasha.planet if cur.current_antardasha else m_p
        segments = [{
            "mahadasha": m_p,
            "antardasha": a_p,
            "combination": f"{m_p.capitalize()}–{a_p.capitalize()}",
            "start": y_start,
            "end": y_end,
        }]

    # Primary Dasha segment (longest active in target year)
    primary = max(
        segments,
        key=lambda s: (datetime.date.fromisoformat(s["end"]) - datetime.date.fromisoformat(s["start"])).days,
    )
    return {"segments": segments, "primary": primary}


def _segment_for_month(segments: List[Dict[str, Any]], month: int, year: int = TARGET_YEAR) -> Dict[str, Any]:
    mid_iso = f"{year}-{month:02d}-15"
    for seg in segments:
        if seg["start"] <= mid_iso <= seg["end"]:
            return seg
    return segments[0]


# ===================================================================
# Bilingual Copy & Actionable Monthly Synthesis
# ===================================================================

FOCUS_HOUSE_AFFINITY: Dict[str, set] = {
    "career": {10, 6, 2, 11, 1},
    "finance": {2, 11, 5, 9, 8},
    "love": {7, 5, 11, 2, 4},
    "health": {1, 6, 4, 9, 5},
    "all": {1, 2, 5, 7, 9, 10, 11},
}

NORMALIZE_FOCUS = {
    "career": "career",
    "career/job": "career",
    "job": "career",
    "finance": "finance",
    "finance/wealth": "finance",
    "wealth": "finance",
    "love": "love",
    "love/marriage": "love",
    "marriage": "love",
    "health": "health",
    "health/education": "health",
    "education": "health",
    "all": "all",
    "general": "all",
}


def _planet_bav_for_sign(bav_map: Dict[str, List[int]], planet: str, sign_idx: int) -> int:
    row = bav_map.get(planet)
    if not row or len(row) != 12:
        return 4
    return int(row[sign_idx % 12])


def _month_headline_and_copy(
    month: int,
    status: str,
    focus_key: str,
    jup_house: int,
    sat_house: int,
    sun_house: int,
    venus_house: int,
    mars_house: int,
    dasha_combo: str,
    retrogrades: List[Dict[str, Any]],
    eclipses: List[Dict[str, Any]],
    bav_avg: float,
    natal_positions: Dict[str, Any],
    jup_sign: str,
    sat_sign: str,
    year: int = TARGET_YEAR,
) -> Dict[str, Any]:
    m_name = MONTH_NAMES[month]

    # Pick dominant monthly theme carefully from house activations
    has_eclipse = len(eclipses) > 0
    has_merc_retro = any(r["planet"] == "mercury" for r in retrogrades)
    has_venus_retro = any(r["planet"] == "venus" for r in retrogrades)

    if status == "high_growth":
        if sun_house in (10, 11) or jup_house in (10, 11, 6):
            tag_en = "Career Acceleration & Visible Recognition"
            tag_hi = "Career Boost aur Badi Recognition"
            pred_en = [
                "Strong window to pitch for promotion, lead a flagship project, or negotiate a salary/role upgrade.",
                f"Supportive Ashtakavarga ({bav_avg:.1f} avg bindus) accelerates results when you take initiative early in {m_name}.",
            ]
            pred_hi = [
                "Promotion, role upgrade ya high-visibility project lead karne ke liye solid window hai.",
                f"Ashtakavarga points ({bav_avg:.1f} avg bindus) strong hone se {m_name} mein aapki mehnat ka double result milega.",
            ]
        elif jup_house in (2, 11, 5, 9) or venus_house in (2, 11, 7):
            tag_en = "Financial Upswing & Rewarding Connections"
            tag_hi = "Paisa, Profit aur Naye Connections"
            pred_en = [
                "Favorable flow for bonuses, side-income launches, or disciplined wealth-building investments.",
                "High-trust conversations with mentors, clients, or your partner unlock practical clarity.",
            ]
            pred_hi = [
                "Bonus, side-income start karne ya samajhdari bhare investments ke liye badhiya samay hai.",
                "Mentors, clients ya partner ke saath honest baat-cheet se naye raaste khulenge.",
            ]
        else:
            tag_en = "Momentum Peak & Fresh Breakthroughs"
            tag_hi = "Kismat ka Saath aur Nayi Shuruat"
            pred_en = [
                "Decisions you put on hold earlier move forward smoothly with high confidence.",
                "Great month for visible action, certifications, or meaningful travel.",
            ]
            pred_hi = [
                "Ruke hue kaam ab aasani se aage badhenge aur confidence high rahega.",
                "Nayi learning, skill upgrade ya travel plan karne ke liye shandaar mahina hai.",
            ]
    elif status == "caution":
        if has_eclipse:
            ec_houses = ", ".join(f"H{e['natal_house']}" for e in eclipses)
            tag_en = "Eclipse Reset — Pause & Recalibrate"
            tag_hi = "Grahan Alert — Thoda Ruk Kar Sochein"
            pred_en = [
                f"Eclipse activation across {ec_houses} asks you to avoid impulsive resignation, risky loans, or heated debates.",
                "Focus on tying up loose ends, backing up important documents, and protecting sleep.",
            ]
            pred_hi = [
                f"{ec_houses} par Grahan ka asar hai — jaldbazi mein job badalna, udhar dena ya behes karna avoid karein.",
                "Purane pending kaam khatam karein, documents double-check karein aur aaram par dhyan dein.",
            ]
        elif has_merc_retro or has_venus_retro:
            tag_en = "Review Contracts & Pace Spending"
            tag_hi = "Contracts aur Kharchon Par Dhyan"
            pred_en = [
                "Read all clauses twice before signing agreements, upgrading gadgets, or making big emotional commitments.",
                "Reconnecting with old contacts brings useful insight if you avoid rushing outcomes.",
            ]
            pred_hi = [
                "Kisi bhi agreement par sign karne ya bada kharcha karne se pehle shartein do baar padhein.",
                "Purane contacts se baat helpful hogi, bas har kaam mein patience rakhein.",
            ]
        else:
            tag_en = "Patience, Discipline & Quiet Preparation"
            tag_hi = "Sabr, Discipline aur Quiet Taiyari"
            pred_en = [
                f"Lower Ashtakavarga strength ({bav_avg:.1f} avg bindus) signals higher workload — protect boundaries and avoid lending money.",
                "Build quiet momentum behind the scenes so next month's window pays off big.",
            ]
            pred_hi = [
                f"Is mahine Ashtakavarga ({bav_avg:.1f} bindus) thoda soft hai — workload manage karein aur udhar dene se bachein.",
                "Shanti se peeche taiyari karte rahein, agla growth window aapke haq mein kaam karega.",
            ]
    else:
        # Steady
        if focus_key == "love" and venus_house in (1, 5, 7, 11):
            tag_en = "Warmth in Bonds & Balanced Progress"
            tag_hi = "Rishton mein Mithas aur Steady Growth"
            pred_en = [
                "Constructive dialogue improves mutual trust with your partner or brings promising introductions.",
                "Keep daily routines steady while nurturing one creative or personal goal.",
            ]
            pred_hi = [
                "Partner ke saath bharosa badhega ya naye meaningful connections ban sakte hain.",
                "Daily routine balanced rakhte hue apne personal goal par kaam jaari rakhein.",
            ]
        elif mars_house in (3, 6, 10, 11):
            tag_en = "Focused Execution & Skill Building"
            tag_hi = "Focused Kaam aur Skill Building"
            pred_en = [
                "Productive energy favors clearing backlogs, improving fitness, and steady project delivery.",
                "Stay consistent with budgeting and small weekly wins rather than chasing overnight leaps.",
            ]
            pred_hi = [
                "Pending kaam niptane, fitness routine sudharne aur steady output dene ka achha mahina hai.",
                "Chhoti-chhoti weekly jeet par dhyan dein — bada result usi se banega.",
            ]
        else:
            tag_en = "Balanced Rhythm & Smart Consolidating"
            tag_hi = "Balanced Mahina aur Smart Planning"
            pred_en = [
                "Steady mix of routine progress and thoughtful planning without major external turbulence.",
                "Organize finances, deepen skills linked to your running Dasha, and nurture close family ties.",
            ]
            pred_hi = [
                "Bina kisi bade utaar-chadhav ke kaam stable chalega — planning aur learning par focus karein.",
                "Finance organize karein aur family ke saath quality time bitaayein.",
            ]

    # Concise 1-line astrological signature
    retro_tag = f" ({', '.join(r['planet'].capitalize() for r in retrogrades[:2])} R)" if retrogrades else ""
    eclipse_tag_en = (
        f" · {eclipses[0]['kind'].title()} Eclipse H{eclipses[0]['natal_house']} ({eclipses[0]['date']})"
        if eclipses
        else ""
    )
    eclipse_tag_hi = (
        f" · {eclipses[0]['date']} H{eclipses[0]['natal_house']} Grahan"
        if eclipses
        else ""
    )

    astro_en = f"Sun H{sun_house} · Guru {jup_sign} (H{jup_house}) · Shani {sat_sign} (H{sat_house}) · {dasha_combo}{retro_tag}{eclipse_tag_en}"
    astro_hi = f"Surya H{sun_house} · Guru H{jup_house} · Shani H{sat_house} · {dasha_combo}{retro_tag}{eclipse_tag_hi}"

    remedy_planet = retrogrades[0]["planet"] if retrogrades else ("saturn" if status == "caution" else "jupiter")
    rem_en, rem_hi = PLANET_REMEDIES.get(remedy_planet, PLANET_REMEDIES["jupiter"])

    return {
        "tagline": {"en": f"{m_name} {year}: {tag_en}", "hinglish": f"{m_name} {year}: {tag_hi}"},
        "predictions": {"en": pred_en, "hinglish": pred_hi},
        "astro_reason": {"en": astro_en, "hinglish": astro_hi},
        "remedy": {"en": rem_en, "hinglish": rem_hi},
    }


def _build_top3_hooks(
    months_data: List[Dict[str, Any]],
    focus_key: str,
    jup_house_2h: int,
    sat_house_main: int,
    varshaphala: Dict[str, Any],
    primary_dasha: Dict[str, Any],
) -> List[Dict[str, Any]]:
    """Build 3 concrete high-curiosity 2027 activity predictions with exact month windows."""
    # Find best windows by scoring domain relevance across months
    def best_window(target_houses: set, prefer_eclipse_travel: bool = False) -> Tuple[int, int, str]:
        best_score = -999
        best_m = 6
        for m in months_data:
            score = m["score"]
            sun_h = m["sankranti"]["natal_house"]
            jup_h = m["gochar_houses"]["jupiter"]
            ven_h = m["fast_transits"]["venus"]["natal_house"]
            mar_h = m["fast_transits"]["mars"]["natal_house"]
            if sun_h in target_houses:
                score += 12
            if jup_h in target_houses:
                score += 16
            if ven_h in target_houses:
                score += 6
            if mar_h in target_houses:
                score += 6
            if prefer_eclipse_travel and any(e["natal_house"] in (3, 9, 12, 4) for e in m["eclipses"]):
                score += 8
            if score > best_score:
                best_score = score
                best_m = m["month_index"]
        m_start = max(1, best_m - 1) if months_data[max(0, best_m - 2)]["score"] >= 60 else best_m
        m_end = min(12, best_m + 1) if best_m < 12 and months_data[best_m]["score"] >= 60 else best_m
        if m_start == m_end:
            win = MONTH_NAMES[m_start]
        else:
            win = f"{MONTH_SHORT[m_start]}–{MONTH_SHORT[m_end]}"
        return m_start, m_end, win

    _, _, career_win = best_window({10, 6, 11})
    _, _, finance_win = best_window({2, 11, 5, 9})
    _, _, travel_win = best_window({3, 9, 12, 4}, prefer_eclipse_travel=True)
    _, _, love_win = best_window({7, 5, 11})

    hooks_pool = {
        "career": {
            "category": "career",
            "icon": "work_outline",
            "window": {"en": career_win, "hinglish": career_win},
            "title": {
                "en": f"Prime window for career elevation or switch ({career_win})",
                "hinglish": f"Job switch, promotion ya bade role ka best window ({career_win})",
            },
            "description": {
                "en": f"Your leadership visibility and momentum align sharply during {career_win} — ideal timing for interviews, promotions, or taking charge of a flagship project.",
                "hinglish": f"{career_win} mein aapki visibility aur mehnat seedha result degi — interviews, salary increment aur naye role ke liye best time.",
            },
        },
        "finance": {
            "category": "finance",
            "icon": "payments",
            "window": {"en": finance_win, "hinglish": finance_win},
            "title": {
                "en": f"Strongest wealth inflow & investment window ({finance_win})",
                "hinglish": f"Aamdani badhne aur smart investment ka golden phase ({finance_win})",
            },
            "description": {
                "en": f"Earning leverage peaks in {finance_win}; push overdue recoveries, fee hikes, and long-term asset building while momentum is on your side.",
                "hinglish": f"{finance_win} mein kamai aur savings dono mein tezi aayegi — fasa hua paisa nikalne aur safe investments par dhyan dein.",
            },
        },
        "love": {
            "category": "love",
            "icon": "favorite",
            "window": {"en": love_win, "hinglish": love_win},
            "title": {
                "en": f"Relationship milestone & heart clarity ({love_win})",
                "hinglish": f"Love life, shaadi ya partner clarity ka khas daur ({love_win})",
            },
            "description": {
                "en": "Emotional warmth returns naturally here — honest talks clear old distance, strengthen commitments, and bring joyful family moments.",
                "hinglish": "Rishton mein nazdeekiyan aur bharosa badhega — commitment, shaadi ki baat ya purani galatfehmiyan door karne ka best samay.",
            },
        },
        "travel": {
            "category": "travel",
            "icon": "flight_takeoff",
            "window": {"en": travel_win, "hinglish": travel_win},
            "title": {
                "en": f"High probability of travel, relocation, or expansion ({travel_win})",
                "hinglish": f"Travel, shehar badalne ya naye safar ka strong yog ({travel_win})",
            },
            "description": {
                "en": f"Strong momentum toward meaningful travel, home upgrades, or stepping into a fresh city/role opens cleanly across {travel_win}.",
                "hinglish": f"{travel_win} mein lambi yatra, ghar upgrade karne ya naye shehar/role ki shuruat hone ka strong yog hai.",
            },
        },
    }

    if focus_key == "love":
        order = ["love", "finance", "travel"]
    elif focus_key == "finance":
        order = ["finance", "career", "travel"]
    elif focus_key == "health":
        order = ["travel", "career", "finance"]
    else:
        order = ["career", "finance", "travel"]

    return [hooks_pool[k] for k in order]


def _build_macro_planets(
    natal: Dict[str, Any],
    dasha_2027: Dict[str, Any],
    sade_sati: Dict[str, Any],
    varshaphala: Dict[str, Any],
    snapshot: Dict[str, Any],
) -> List[Dict[str, Any]]:
    """Generate 5 jargon-free macro breakdown cards (Dasha, Jupiter, Saturn, Rahu/Ketu, Varshaphala)."""
    yr = int(snapshot.get("year", TARGET_YEAR))
    lagna_idx = natal["ascendant_sign_idx"]
    moon_idx = natal["moon_sign_idx"]
    primary = dasha_2027["primary"]
    maha = primary["mahadasha"]
    antar = primary["antardasha"]

    maha_house = _whole_sign_house(int(natal["positions"].get(maha, 0.0) // 30), lagna_idx)
    antar_house = _whole_sign_house(int(natal["positions"].get(antar, 0.0) // 30), lagna_idx)

    m1_pos = snapshot["monthly"][1]["mid_positions"]
    m12_pos = snapshot["monthly"][12]["mid_positions"]
    j1_idx, j2_idx = int(m1_pos["jupiter"] // 30), int(m12_pos["jupiter"] // 30)
    j1_sign, j2_sign = ZODIAC_SIGNS[j1_idx], ZODIAC_SIGNS[j2_idx]
    j_m1_m = _whole_sign_house(j1_idx, moon_idx)
    j_m2_m = _whole_sign_house(j2_idx, moon_idx)
    j_m1_l = _whole_sign_house(j1_idx, lagna_idx)
    j_m2_l = _whole_sign_house(j2_idx, lagna_idx)
    j_badge = j1_sign if j1_sign == j2_sign else f"{j1_sign} → {j2_sign}"

    s1_idx, s2_idx = int(m1_pos["saturn"] // 30), int(m12_pos["saturn"] // 30)
    s_m1_m = _whole_sign_house(s1_idx, moon_idx)
    s_m2_m = _whole_sign_house(s2_idx, moon_idx)

    r1_idx = int(m1_pos["rahu"] // 30)
    k1_idx = int(m1_pos["ketu"] // 30)
    rahu_m = _whole_sign_house(r1_idx, moon_idx)
    ketu_m = _whole_sign_house(k1_idx, moon_idx)
    rk_badge = f"{ZODIAC_SIGNS[r1_idx]} / {ZODIAC_SIGNS[k1_idx]}"

    return [
        {
            "id": "dasha",
            "planet": "Vimshottari Dasha",
            "badge": primary["combination"],
            "title": {
                "en": f"Running Cycle: {primary['combination']} Dasha",
                "hinglish": f"{yr} ka Main Dasha: {primary['combination']}",
            },
            "subtitle": {
                "en": f"Activates House {maha_house} & House {antar_house}",
                "hinglish": f"House {maha_house} aur House {antar_house} ko active karta hai",
            },
            "summary": {
                "en": f"Focuses {HOUSE_THEME_EN.get(maha_house, 'life direction')} and {HOUSE_THEME_EN.get(antar_house, 'daily wins')} across {yr}.",
                "hinglish": f"{yr} mein {HOUSE_THEME_HINGLISH.get(maha_house, 'career')} aur {HOUSE_THEME_HINGLISH.get(antar_house, 'growth')} ko active rakhegi.",
            },
        },
        {
            "id": "jupiter",
            "planet": "Jupiter (Guru)",
            "badge": j_badge,
            "title": {
                "en": "Jupiter Brings Protection & Expansion",
                "hinglish": "Guru (Jupiter) — Kismat aur Growth Engine",
            },
            "subtitle": {
                "en": f"Moon H{j_m1_m}→H{j_m2_m} · Lagna H{j_m1_l}→H{j_m2_l}",
                "hinglish": f"Moon H{j_m1_m}→H{j_m2_m} · Lagna H{j_m1_l}→H{j_m2_l}",
            },
            "summary": {
                "en": f"Supports Moon H{j_m1_m} early on and shifts in {j2_sign} to boost {HOUSE_THEME_EN.get(j_m2_l, 'ambitions')}.",
                "hinglish": f"Shuruat mein H{j_m1_m} ko support, phir {j2_sign} mein jaakar {HOUSE_THEME_HINGLISH.get(j_m2_l, 'growth')} badhayenge.",
            },
        },
        {
            "id": "saturn",
            "planet": "Saturn (Shani)",
            "badge": "Sade Sati Active" if sade_sati["active"] else "Steady Karmic Anchor",
            "title": {
                "en": "Saturn Builds Durable Results",
                "hinglish": "Shani (Saturn) — Mehnat ka Pakka Phal",
            },
            "subtitle": {
                "en": sade_sati["label"],
                "hinglish": sade_sati["label_hinglish"],
            },
            "summary": {
                "en": f"Tests patience in Moon H{s_m1_m} & H{s_m2_m}; steady habits lock in long-term stability.",
                "hinglish": f"Chandra se H{s_m1_m} aur H{s_m2_m} mein mehnat maangte hain — rozana niyam pakka faayda dega.",
            },
        },
        {
            "id": "rahu_ketu",
            "planet": "Rahu & Ketu",
            "badge": rk_badge,
            "title": {
                "en": "Rahu–Ketu Push Bold Pivots",
                "hinglish": "Rahu–Ketu — Naye Experiments aur Clarity",
            },
            "subtitle": {
                "en": f"Rahu Moon H{rahu_m} · Ketu H{ketu_m}",
                "hinglish": f"Rahu Moon H{rahu_m} · Ketu H{ketu_m}",
            },
            "summary": {
                "en": f"Drives bold growth in {HOUSE_THEME_EN.get(rahu_m, 'new goals')} while Ketu brings calm clarity to H{ketu_m}.",
                "hinglish": f"Rahu {HOUSE_THEME_HINGLISH.get(rahu_m, 'ambitions')} badhayega aur Ketu H{ketu_m} mein clear soch dega.",
            },
        },
        {
            "id": "varshaphala",
            "planet": f"{yr} Varshaphala",
            "badge": f"Muntha H{varshaphala['muntha_house']} · {varshaphala['strength_score']}/100",
            "title": {
                "en": f"Year Lord: {varshaphala['varshesh_label']}",
                "hinglish": f"{yr} Varshesh: {varshaphala['varshesh_label']}",
            },
            "subtitle": {
                "en": f"Muntha in {varshaphala['muntha_sign']} · Solar Return {varshaphala['solar_return_date']}",
                "hinglish": f"Muntha {varshaphala['muntha_sign']} mein · Varsha Lagna {varshaphala['varsha_lagna']}",
            },
            "summary": varshaphala["summary"],
        },
    ]


# ===================================================================
# Main Public Report Generator
# ===================================================================

def generate_2027_annual_report(
    full_name: str,
    dob_str: str,
    tob_str: Optional[str],
    unknown_time: bool,
    place_name: str,
    latitude: float,
    longitude: float,
    timezone_offset: float,
    timezone_name: str = "Asia/Kolkata",
    focus_area: Optional[str] = "all",
    provider: EphemerisProvider = DEFAULT_EPHEMERIS_PROVIDER,
    llm_provider: str = "auto",
    target_year: int = TARGET_YEAR,
) -> Dict[str, Any]:
    """
    Generate the complete structured JSON report for "Know Your Year" for any requested target_year (default 2027).
    """
    dob = parse_date_str(dob_str)
    if unknown_time or not tob_str or not str(tob_str).strip():
        tob = datetime.time(12, 0, 0)
        used_time_str = "12:00 PM (Noon Fallback)"
        effective_unknown_time = True
    else:
        tob = parse_time_str(tob_str)
        used_time_str = tob.strftime("%I:%M %p")
        effective_unknown_time = False

    clean_name = (full_name or "Seeker").strip() or "Seeker"
    first_name = clean_name.split()[0]
    focus_key = NORMALIZE_FOCUS.get((focus_area or "all").strip().lower(), "all")

    # 1. Natal Chart + Ashtakavarga + Dasha + Varshaphala
    natal = provider.compute_natal_chart(dob, tob, latitude, longitude, timezone_offset)
    bav_data = compute_ashtakavarga(natal["positions"], natal["ascendant"])
    bav_map = {entry.planet: entry.bindu_per_house for entry in bav_data.planet_entries}
    sarva = bav_data.sarvashtakavarga

    snapshot = provider.get_year_snapshot(target_year)
    dasha_2027 = _collect_2027_dashas(natal["positions"]["moon"], dob, year=target_year)
    sade_sati = _compute_sade_sati_status(natal["moon_sign_idx"], snapshot)
    varshaphala = _compute_varshaphala_summary(
        natal, dob, latitude, longitude, timezone_offset, provider, target_year
    )

    lagna_idx = natal["ascendant_sign_idx"]
    moon_idx = natal["moon_sign_idx"]
    ref_idx = moon_idx if effective_unknown_time else lagna_idx

    # 2. Month-by-Month Target-Year Calculations (Jan - Dec)
    months_out: List[Dict[str, Any]] = []
    positive_gochar_from_moon = {2, 5, 7, 9, 11}
    saturn_positive_from_moon = {3, 6, 11}
    focus_houses = FOCUS_HOUSE_AFFINITY.get(focus_key, FOCUS_HOUSE_AFFINITY["all"])

    for m_idx in range(1, 13):
        m_snap = snapshot["monthly"][m_idx]
        mid_pos = m_snap["mid_positions"]
        sank = m_snap["sankranti"]
        dasha_seg = _segment_for_month(dasha_2027["segments"], m_idx, year=target_year)

        sun_sign_idx = sank["sign_idx"]
        sun_house = _whole_sign_house(sun_sign_idx, ref_idx)
        jup_sign_idx = int(mid_pos["jupiter"] // 30)
        sat_sign_idx = int(mid_pos["saturn"] // 30)
        mar_sign_idx = int(mid_pos["mars"] // 30)
        mer_sign_idx = int(mid_pos["mercury"] // 30)
        ven_sign_idx = int(mid_pos["venus"] // 30)

        jup_house_lagna = _whole_sign_house(jup_sign_idx, ref_idx)
        sat_house_lagna = _whole_sign_house(sat_sign_idx, ref_idx)
        jup_house_moon = _whole_sign_house(jup_sign_idx, moon_idx)
        sat_house_moon = _whole_sign_house(sat_sign_idx, moon_idx)

        mar_house = _whole_sign_house(mar_sign_idx, ref_idx)
        mer_house = _whole_sign_house(mer_sign_idx, ref_idx)
        ven_house = _whole_sign_house(ven_sign_idx, ref_idx)

        # Bhinna Ashtakavarga points for planets in their 2027 transiting signs
        sun_bav = _planet_bav_for_sign(bav_map, "sun", sun_sign_idx)
        jup_bav = _planet_bav_for_sign(bav_map, "jupiter", jup_sign_idx)
        sat_bav = _planet_bav_for_sign(bav_map, "saturn", sat_sign_idx)
        ven_bav = _planet_bav_for_sign(bav_map, "venus", ven_sign_idx)
        mar_bav = _planet_bav_for_sign(bav_map, "mars", mar_sign_idx)
        mer_bav = _planet_bav_for_sign(bav_map, "mercury", mer_sign_idx)
        bav_avg = round((sun_bav + jup_bav + sat_bav + ven_bav + mar_bav + mer_bav) / 6.0, 2)
        sun_sarva = int(sarva[_whole_sign_house(sun_sign_idx, lagna_idx) - 1])

        # User-specific key natal anchors for personalized monthly scoring
        lagna_lord = SIGN_LORDS[natal["ascendant_sign"]]
        tenth_sign = ZODIAC_SIGNS[(lagna_idx + 9) % 12]
        tenth_lord = SIGN_LORDS[tenth_sign]
        natal_key_signs = {
            lagna_idx,
            moon_idx,
            int(natal["positions"].get("sun", 0.0) // 30),
            int(natal["positions"].get(dasha_seg["antardasha"], 0.0) // 30),
            int(natal["positions"].get(lagna_lord, 0.0) // 30),
        }

        # Compute monthly intensity score anchored primarily in THIS user's BAV, Gochar, Dasha & Lagna Lords
        score = 56.0
        score += (bav_avg - 4.0) * 13.0
        score += (sun_bav - 4) * 2.8
        score += ((sun_sarva - 28) * 0.65)

        # Active Mahadasha & Antardasha BAV in transiting signs
        maha_lord = dasha_seg["mahadasha"]
        antar_lord = dasha_seg["antardasha"]
        if antar_lord in mid_pos:
            a_sign_idx = int(mid_pos[antar_lord] // 30)
            a_house = _whole_sign_house(a_sign_idx, ref_idx)
            a_bav = _planet_bav_for_sign(bav_map, antar_lord, a_sign_idx) if antar_lord in bav_map else 4
            score += (a_bav - 4) * 2.2
            if a_house in (1, 2, 5, 9, 10, 11):
                score += 5.0
            elif a_house in (6, 8, 12):
                score -= 4.0

        if maha_lord in mid_pos:
            m_sign_idx = int(mid_pos[maha_lord] // 30)
            m_house = _whole_sign_house(m_sign_idx, ref_idx)
            if m_house in (1, 4, 5, 9, 10, 11):
                score += 3.0
            elif m_house in (6, 8, 12):
                score -= 3.0

        # Lagna Lord & 10th Lord monthly Gochar strength
        if lagna_lord in mid_pos:
            ll_house = _whole_sign_house(int(mid_pos[lagna_lord] // 30), ref_idx)
            if ll_house in (1, 4, 5, 7, 9, 10, 11):
                score += 3.5
            elif ll_house in (6, 8, 12):
                score -= 4.0
        if tenth_lord in mid_pos and tenth_lord != lagna_lord:
            tl_house = _whole_sign_house(int(mid_pos[tenth_lord] // 30), ref_idx)
            if tl_house in (1, 2, 5, 9, 10, 11):
                score += 2.5
            elif tl_house in (6, 8, 12):
                score -= 2.5

        # Jupiter Gochar from Moon (personal Moon-sign axis)
        if jup_house_moon in positive_gochar_from_moon:
            score += 8.0
        elif jup_house_moon in (6, 8, 12):
            score -= 4.5

        # Saturn Gochar from Moon (personal Sade Sati / Dhaiya / Upachaya axis)
        if sat_house_moon in saturn_positive_from_moon:
            score += 5.5
        elif sat_house_moon in (1, 8, 12):
            score -= 5.0
        elif sat_house_moon in (2, 4):
            score -= 3.0

        # Sun / Venus / Mars transits relative to THIS user's Lagna/Moon & focus
        if sun_house in focus_houses:
            score += 3.5
        elif sun_house in (6, 8, 12):
            score -= 3.5
        if ven_house in (1, 2, 5, 7, 9, 11):
            score += 3.5
        elif ven_house in (6, 8, 12):
            score -= 2.5
        if mar_house in (3, 6, 10, 11):
            score += 3.0
        elif mar_house in (1, 7, 8, 12):
            score -= 2.5

        # Natal-specific Eclipse impact (heavy only when touching personal sensitive axis/planets; capped)
        month_eclipses: List[Dict[str, Any]] = []
        eclipse_penalty = 0.0
        for ec in m_snap["eclipses"]:
            ec_house = _whole_sign_house(ec["sign_idx"], ref_idx)
            ec_moon_house = _whole_sign_house(ec["sign_idx"], moon_idx)
            month_eclipses.append({
                "kind": ec["kind"],
                "date": ec["date"],
                "sign": ec["sign"],
                "natal_house": ec_house,
                "moon_house": ec_moon_house,
            })
            direct_hit = (
                ec["sign_idx"] in natal_key_signs
                or ec_house in (1, 7, 8)
                or ec_moon_house == 1
            )
            if direct_hit:
                eclipse_penalty += 5.5 if ec["kind"] == "solar" else 4.0
            elif ec_house in (4, 10, 12):
                eclipse_penalty += 2.0
            else:
                eclipse_penalty += 0.5
        score -= min(7.5, eclipse_penalty)

        # Natal-specific Retrograde impact (modulated by BAV, house & active Dasha; capped)
        retro_penalty = 0.0
        for ret in m_snap["retrogrades"]:
            rp = ret["planet"]
            if ret["days_count"] < 7 or rp not in ("mercury", "venus", "mars"):
                continue
            r_sign_idx = int(mid_pos.get(rp, 0.0) // 30)
            r_house = _whole_sign_house(r_sign_idx, ref_idx)
            r_bav = _planet_bav_for_sign(bav_map, rp, r_sign_idx)
            is_dasha_lord = rp in (maha_lord, antar_lord)
            if r_house in (6, 8, 12) or r_bav <= 3 or is_dasha_lord:
                retro_penalty += 3.0 if rp == "mercury" else 2.5
            elif r_bav >= 5 and r_house in (1, 4, 5, 7, 9, 10, 11):
                retro_penalty += 0.5
            else:
                retro_penalty += 1.5
        score -= min(4.5, retro_penalty)

        final_score = int(round(max(28.0, min(95.0, score))))
        if final_score >= 70:
            status = "high_growth"
            stars = 5 if final_score >= 82 else 4
        elif final_score >= 52:
            status = "steady"
            stars = 3 if final_score < 64 else 4
        else:
            status = "caution"
            stars = 2 if final_score >= 40 else 1

        jup_sign_name = get_sign_name(mid_pos["jupiter"])
        sat_sign_name = get_sign_name(mid_pos["saturn"])

        copy = _month_headline_and_copy(
            month=m_idx,
            status=status,
            focus_key=focus_key,
            jup_house=jup_house_lagna,
            sat_house=sat_house_lagna,
            sun_house=sun_house,
            venus_house=ven_house,
            mars_house=mar_house,
            dasha_combo=dasha_seg["combination"],
            retrogrades=m_snap["retrogrades"],
            eclipses=month_eclipses,
            bav_avg=bav_avg,
            natal_positions=natal["positions"],
            jup_sign=jup_sign_name,
            sat_sign=sat_sign_name,
            year=target_year,
        )

        months_out.append({
            "month_index": m_idx,
            "month_name": MONTH_NAMES[m_idx],
            "short_name": MONTH_SHORT[m_idx],
            "score": final_score,
            "energy_rating": stars,
            "status": status,
            "tagline": copy["tagline"],
            "predictions": copy["predictions"],
            "astro_reason": copy["astro_reason"],
            "remedy": copy["remedy"],
            "active_dasha": dasha_seg["combination"],
            "sankranti": {
                "date": sank["date"],
                "sign": sank["sign"],
                "natal_house": sun_house,
            },
            "gochar_houses": {
                "jupiter": jup_house_lagna,
                "jupiter_from_moon": jup_house_moon,
                "saturn": sat_house_lagna,
                "saturn_from_moon": sat_house_moon,
            },
            "fast_transits": {
                "mars": {"sign": get_sign_name(mid_pos["mars"]), "natal_house": mar_house},
                "mercury": {"sign": get_sign_name(mid_pos["mercury"]), "natal_house": mer_house},
                "venus": {"sign": get_sign_name(mid_pos["venus"]), "natal_house": ven_house},
            },
            "retrogrades": m_snap["retrogrades"],
            "eclipses": month_eclipses,
            "bhinna_ashtakavarga": {
                "avg_bindu": bav_avg,
                "sun_bindu": sun_bav,
                "jupiter_bindu": jup_bav,
                "saturn_bindu": sat_bav,
                "sarva_bindu": sun_sarva,
                "note": {
                    "en": (
                        f"Bhinna Ashtakavarga {bav_avg:.1f}/8 ({'smooth momentum' if bav_avg >= 4.2 else 'measured effort'})."
                    ),
                    "hinglish": (
                        f"Bhinna Ashtakavarga {bav_avg:.1f}/8 ({'achha flow aur support' if bav_avg >= 4.2 else 'thodi extra mehnat'})."
                    ),
                },
            },
        })

    # 3. Hero Summary, Golden / Caution Months & Top 3 Hook Predictions
    golden_m = max(months_out, key=lambda m: (m["score"], m["bhinna_ashtakavarga"]["avg_bindu"]))
    caution_m = min(months_out, key=lambda m: (m["score"], -len(m["eclipses"])))

    avg_month_score = sum(m["score"] for m in months_out) / 12.0
    combined_100 = (avg_month_score * 0.68) + (varshaphala["strength_score"] * 0.32)
    vibe_score = round(max(4.5, min(9.6, combined_100 / 10.0)), 1)

    if vibe_score >= 8.0:
        hero_headline_en = f"{first_name}, {target_year} Is Your Year of Major Breakthroughs & Upward Momentum"
        hero_headline_hi = f"{first_name}, {target_year} Aapke Liye Bade Breakthroughs aur Tez Tarraqi ka Saal Hai"
        vibe_label_en, vibe_label_hi = "High Momentum Year", "High Momentum & Shubh"
    elif vibe_score >= 6.8:
        hero_headline_en = f"{first_name}, {target_year} Brings Strategic Wins & Steady Life Upgrades"
        hero_headline_hi = f"{first_name}, {target_year} Smart Decisions, Naye Mauke aur Steady Wins Laayega"
        vibe_label_en, vibe_label_hi = "Growth & Expansion Year", "Growth aur Balance"
    else:
        hero_headline_en = f"{first_name}, {target_year} Rewards Patient Strategy & Selective Big Moves"
        hero_headline_hi = f"{first_name}, {target_year} Sabr, Smart Planning aur Sahi Waqt Par Bada Move Dega"
        vibe_label_en, vibe_label_hi = "Rebuilding & Clarity Year", "Planning aur Mazbooti"

    jup_house_2h = _whole_sign_house(4, moon_idx)
    sat_house_main = _whole_sign_house(11, moon_idx)
    top_3 = _build_top3_hooks(
        months_out,
        focus_key=focus_key,
        jup_house_2h=jup_house_2h,
        sat_house_main=sat_house_main,
        varshaphala=varshaphala,
        primary_dasha=dasha_2027["primary"],
    )

    macro_planets = _build_macro_planets(natal, dasha_2027, sade_sati, varshaphala, snapshot)
    eclipses_formatted = [
        {
            **ec,
            "natal_house": _whole_sign_house(ec["sign_idx"], ref_idx),
            "moon_house": _whole_sign_house(ec["sign_idx"], moon_idx),
        }
        for ec in snapshot["eclipses"]
    ]

    from backend.astrology.year_2027_llm import (
        extract_essential_planets,
        synthesize_2027_with_llm,
    )

    essential_planets = extract_essential_planets(natal, bav_map, ref_idx)
    cache_seed = (
        f"{first_name}|{dob.isoformat()}|{used_time_str}|{effective_unknown_time}|"
        f"{round(latitude, 2)}|{round(longitude, 2)}|{focus_key}|{target_year}"
    )
    synthesized = synthesize_2027_with_llm(
        cache_seed=cache_seed,
        first_name=first_name,
        focus_key=focus_key,
        natal=natal,
        essential_planets=essential_planets,
        dasha_2027=dasha_2027,
        sade_sati=sade_sati,
        varshaphala=varshaphala,
        months_out=months_out,
        eclipses_2027=eclipses_formatted,
        golden_m=golden_m,
        caution_m=caution_m,
        vibe_score=vibe_score,
        use_llm=True,
        llm_provider=llm_provider,
        target_year=target_year,
    )

    return {
        "year": target_year,
        "generated_at": datetime.datetime.utcnow().isoformat() + "Z",
        "focus_area": focus_key,
        "reasoning_source": synthesized.get("reasoning_source", "deterministic_engine"),
        "llm_provider_used": synthesized.get("llm_provider_used", "deterministic_engine"),
        "llm_latency_ms": synthesized.get("llm_latency_ms", 0),
        "chart_signatures": synthesized.get("chart_signatures", {}),
        "natal": {
            "full_name": clean_name,
            "first_name": first_name,
            "dob": dob.strftime("%d/%m/%Y"),
            "tob": used_time_str,
            "unknown_time": effective_unknown_time,
            "place_name": place_name or "Delhi, India",
            "latitude": round(latitude, 4),
            "longitude": round(longitude, 4),
            "timezone_name": timezone_name,
            "timezone_offset": timezone_offset,
            "ayanamsa": "Lahiri (Chitra Paksha)",
            "ayanamsa_deg": natal["ayanamsa_deg"],
            "lagna": natal["ascendant_sign"],
            "lagna_hindi": SIGN_HINDI.get(natal["ascendant_sign"], natal["ascendant_sign"]),
            "moon_sign": natal["moon_sign"],
            "moon_sign_hindi": SIGN_HINDI.get(natal["moon_sign"], natal["moon_sign"]),
            "nakshatra": natal["nakshatra"],
            "pada": natal["pada"],
            "nakshatra_lord": natal["nakshatra_lord"].capitalize(),
        },
        "hero": {
            "headline": synthesized.get("hero_headline") or {"en": hero_headline_en, "hinglish": hero_headline_hi},
            "subheadline": {
                "en": (
                    f"{natal['moon_sign']} Moon ({natal['nakshatra']} Pada {natal['pada']}) · "
                    f"{dasha_2027['primary']['combination']} Dasha · Varshaphala Muntha in House {varshaphala['muntha_house']}"
                ),
                "hinglish": (
                    f"{natal['moon_sign']} ({SIGN_HINDI.get(natal['moon_sign'], natal['moon_sign'])}) Rashi · "
                    f"{natal['nakshatra']} Nakshatra · {dasha_2027['primary']['combination']} Dasha"
                ),
            },
            "vibe_score": vibe_score,
            "vibe_label": {"en": vibe_label_en, "hinglish": vibe_label_hi},
            "top_3_predictions": top_3,
            "golden_month": {
                "month_index": golden_m["month_index"],
                "month_name": f"{golden_m['month_name']} {target_year}",
                "score": golden_m["score"],
                "tagline": golden_m["tagline"],
                "reason": golden_m["astro_reason"],
            },
            "caution_month": {
                "month_index": caution_m["month_index"],
                "month_name": f"{caution_m['month_name']} {target_year}",
                "score": caution_m["score"],
                "tagline": caution_m["tagline"],
                "reason": caution_m["astro_reason"],
            },
        },
        "overview": synthesized["overview"],
        "aspects": synthesized["aspects"],
        "conclusion": synthesized["conclusion"],
        "essential_planets": essential_planets,
        "varshaphala": varshaphala,
        "sade_sati": sade_sati,
        "dasha_2027": dasha_2027,
        "macro_planets": macro_planets,
        "months": months_out,
        "eclipses_2027": eclipses_formatted,
    }

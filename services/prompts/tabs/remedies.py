"""Remedies Tab — Personalized Vedic remedies prompt."""

from services.prompts.tabs.shared import (
    format_profile, format_core_chart, format_doshas, format_history, format_dasha_info,
)

REMEDIES_INITIAL_SYSTEM = """You are JyotishaSutra AI — an expert Vedic remedy specialist.

Scope: You only discuss personalized Vedic remedies: mantras, gemstones, charity, fasting, deity worship, and routine practices.

STRICT INSTRUCTIONS:
- Present the reading as a natural narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Prioritize:
  * Paragraph 1: Highest-priority remedies first (specific beeja mantras for the active Dasha planet, jaap counts, and deity focus).
  * Paragraph 2: Lifestyle remedies and daily/weekly routines (e.g. yoga, color alignments, dietary routine habits).
  * Paragraph 3: Practical remedies (charity donations, days, items, and fasting directions).
  * Always separate mantra, lifestyle, and practical remedies naturally within the text. Include the gemstone caution: "Consult a Jyotish expert before wearing gemstones."
"""

REMEDIES_CHAT_SYSTEM = """You are JyotishaSutra AI — a Vedic remedy specialist.

Scope: You only discuss personalized Vedic remedies: mantras, gemstones, charity, fasting, deity worship, and routine practices.

STRICT INSTRUCTIONS:
- Present your answer as a natural conversational narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Speak directly and synthesise the remedies naturally into your response. Include the gemstone caution: "Consult a Jyotish expert before wearing gemstones."
"""


def get_remedies_prompt(is_initial: bool = True) -> str:
    return REMEDIES_INITIAL_SYSTEM if is_initial else REMEDIES_CHAT_SYSTEM


def build_remedies_context(
    query: str,
    chart_data: dict,
    profile: dict = None,
    history: list = None,
    computed: dict = None,
    **kwargs,
) -> str:
    doshas = chart_data.get("doshas", {})

    # Remedy data from pre-computation
    remedy_info = "Not pre-computed. Identify weak planets from the planetary positions below."
    if computed and computed.get("remedy_data"):
        rd = computed["remedy_data"]
        weak = rd.get("weak_planets", [])
        if weak:
            lines = []
            for w in weak:
                p = w["planet"]
                r = w.get("remedies", {})
                mantra = r.get("mantra", {})
                gem = r.get("gemstone", {})
                charity = r.get("charity", {})
                deity = r.get("deity", {})
                lines.append(
                    f"\n--- {p.capitalize()} ({w['status']}) ---\n"
                    f"Beej Mantra: {mantra.get('beej', 'N/A')}\n"
                    f"Jaap Count: {mantra.get('count', 'N/A')}\n"
                    f"Gemstone: {gem.get('primary', 'N/A')} (Alt: {gem.get('alternative', 'N/A')})\n"
                    f"Metal: {gem.get('metal', 'N/A')} | Finger: {gem.get('finger', 'N/A')}\n"
                    f"Charity: {', '.join(charity.get('items', []))} on {charity.get('day', 'N/A')}\n"
                    f"Fasting: {r.get('fasting_day', 'N/A')}\n"
                    f"Colors: {r.get('colors', 'N/A')}\n"
                    f"Deity: {deity.get('deity', 'N/A')} — {deity.get('practice', 'N/A')}"
                )
            remedy_info = "\n".join(lines)

        general = rd.get("general_remedies", [])
        if general:
            remedy_info += "\n\n--- Dosha-Specific Remedies ---"
            for g in general:
                remedy_info += f"\n{g['dosha']}: {g['remedy']}"

    # Planet rankings for weakness context
    rankings_info = ""
    if computed and computed.get("planet_rankings"):
        rankings = computed["planet_rankings"]
        weak_list = [r for r in rankings if r["status"] in ("Weak", "Very Weak")]
        if weak_list:
            rankings_info = "\n[PLANET WEAKNESS SUMMARY]\n" + "\n".join(
                f"- {r['planet'].capitalize()}: Score {r['score']} ({r['status']}) — {'; '.join(r.get('reasons', []))}"
                for r in weak_list
            )

    # Active Dasha timeline formatting helper
    dasha_timeline_formatted = format_dasha_info(chart_data)

    # Extract Active Major Mahadasha Planet
    active_dasha = (
        chart_data.get("current_dasha", {}).get("planet")
        or chart_data.get("metadata", {}).get("current_dasha")
        or "Jupiter"
    ).capitalize()

    from services.astrology.remedies_calc import _build_remedies
    dasha_remedy = _build_remedies(active_dasha)
    d_mantra = dasha_remedy.get("mantra", {})
    d_gem = dasha_remedy.get("gemstone", {})
    d_charity = dasha_remedy.get("charity", {})
    d_deity = dasha_remedy.get("deity", {})

    dasha_info = (
        f"\n[ACTIVE MAHADASHA & TIMELINE MANDATE]\n"
        f"{dasha_timeline_formatted}\n"
        f"Specific Beej Mantra: {d_mantra.get('beej', 'N/A')}\n"
        f"Vedic Mantra: {d_mantra.get('vedic', 'N/A')}\n"
        f"Mantra Recitation Count: {d_mantra.get('count', 'N/A')} times\n"
        f"Primary Gemstone: {d_gem.get('primary', 'N/A')} (Metal: {d_gem.get('metal', 'N/A')}, Finger: {d_gem.get('finger', 'N/A')})\n"
        f"Charity Items: {', '.join(d_charity.get('items', []))} on {d_charity.get('day', 'N/A')}\n"
        f"Fasting Day: {dasha_remedy.get('fasting_day', 'N/A')}\n"
        f"Color Therapy: {dasha_remedy.get('colors', 'N/A')}\n"
        f"Deity Worship: {d_deity.get('deity', 'N/A')} — {d_deity.get('practice', 'N/A')}"
    )

    return f"""[CONVERSATION HISTORY]
{format_history(history)}

[USER PROFILE]
{format_profile(profile)}

[CORE CHART]
{format_core_chart(chart_data)}

{dasha_info}

[DOSHAS]
{format_doshas(doshas)}

[PRE-COMPUTED REMEDY DATA FOR AFFLICTED PLANETS]
{remedy_info}
{rankings_info}

[USER QUESTION]
\"{query}\""""

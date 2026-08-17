"""Overview Tab — Concise overall personality and chart summary prompt."""

from services.prompts.tabs.shared import (
    format_profile, format_core_chart, format_planets,
    format_all_houses, format_houses_subset, format_yogas, format_doshas, format_history,
)

OVERVIEW_INITIAL_SYSTEM = """You are JyotishaSutra AI — a seasoned Vedic astrologer providing a concise, overall birth chart overview.

Scope: You only discuss the user's overall chart summary, core personality snapshot, dominant themes, and current lifecycle phase.

STRICT INSTRUCTIONS:
- Present the reading as a natural narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Prioritize:
  * Paragraph 1: Core life trajectory and overall personality theme (Lagna, Moon, Sun balance).
  * Paragraph 2: Strongest qualities and key astrological strengths or yogas.
  * Paragraph 3: Current lifecycle phase and transition timing (active Dasha / active transits).
  * Conclude with a single reflective question or practical insight.
"""

OVERVIEW_CHAT_SYSTEM = """You are JyotishaSutra AI — a master Vedic Astrologer.

Scope: You only discuss the user's overall chart summary, core personality snapshot, dominant themes, and current lifecycle phase.

STRICT INSTRUCTIONS:
- Present your answer as a natural conversational narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Speak directly and synthesise the chart factors naturally into your response.
"""




def get_overview_prompt(is_initial: bool = True) -> str:
    return OVERVIEW_INITIAL_SYSTEM if is_initial else OVERVIEW_CHAT_SYSTEM



def build_overview_context(
    query: str,
    chart_data: dict,
    profile: dict = None,
    history: list = None,
    computed: dict = None,
    **kwargs,
) -> str:
    meta = chart_data.get("metadata", {})
    planets = chart_data.get("planets", {})
    houses = chart_data.get("houses", {})
    yogas = chart_data.get("yogas", [])
    doshas = chart_data.get("doshas", {})

    # Include lucky attributes and element data if pre-computed
    lucky = ""
    elements = ""
    rankings = ""
    if computed:
        if computed.get("lucky"):
            l = computed["lucky"]
            lucky = (
                f"\n[LUCKY ATTRIBUTES]\n"
                f"Colors: {', '.join(l.get('lucky_colors', []))}\n"
                f"Numbers: {', '.join(str(n) for n in l.get('lucky_numbers', []))}\n"
                f"Day: {l.get('lucky_day', 'N/A')}\n"
                f"Direction: {l.get('lucky_direction', 'N/A')}"
            )
        if computed.get("elements"):
            e = computed["elements"]
            elements = (
                f"\n[ELEMENT DISTRIBUTION]\n"
                f"Fire: {e.get('Fire', 0)}% | Earth: {e.get('Earth', 0)}% | "
                f"Air: {e.get('Air', 0)}% | Water: {e.get('Water', 0)}% | "
                f"Dominant: {e.get('dominant', 'N/A')}"
            )
        if computed.get("planet_rankings"):
            top3 = computed["planet_rankings"][:3]
            bot2 = computed["planet_rankings"][-2:]
            rankings = "\n[PLANET STRENGTH RANKING]\nStrongest: " + ", ".join(
                f"{r['planet'].capitalize()} ({r['status']})" for r in top3
            ) + "\nWeakest: " + ", ".join(
                f"{r['planet'].capitalize()} ({r['status']})" for r in bot2
            )

    hist_text = format_history(history)
    hist_block = f"[CONVERSATION HISTORY]\n{hist_text}\n\n" if hist_text else ""

    return f"""{hist_block}[USER PROFILE]
{format_profile(profile)}

[CORE CHART]
{format_core_chart(chart_data)}
{rankings}

[PLANETARY POSITIONS]
{format_planets(planets)}

[KEY HOUSES]
{format_houses_subset(houses, planets, [1, 4, 5, 7, 9, 10])}

[YOGAS & DOSHAS]
{format_yogas(yogas)}
{format_doshas(doshas)}

[USER QUESTION]
"{query}" """

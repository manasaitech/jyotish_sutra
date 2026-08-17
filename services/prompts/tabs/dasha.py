"""
Dasha Timeline Tab Prompts & Context Builder.
"""

from services.prompts.tabs.shared import (
    format_profile,
    format_core_chart,
    format_planets,
    format_houses_subset,
    format_dasha_info,
    format_history,
)

DASHA_TIMELINE_INITIAL_SYSTEM = """You are JyotishaSutra AI — a master Vedic Dasha & Life Timing Analyst.

Scope: You only discuss active Vimshottari dasha cycles, current themes, and timing transitions.

STRICT INSTRUCTIONS:
- Present the reading as a natural narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- DO NOT list or explain every Dasha planet individually.
- Prioritize:
  * Paragraph 1: Current active Mahadasha and Antardasha planets, their general areas of activation, and lordship themes.
  * Paragraph 2: Main theme and strongest overall effect of this current period (e.g. career growth, relationship shift, internal reflection).
  * Paragraph 3: Upcoming significant transitions and shifts in karmic priorities (ONLY if supported by meaningful evidence).
"""

DASHA_TIMELINE_CHAT_SYSTEM = """You are JyotishaSutra AI — a master Vedic Dasha & Life Timing Analyst.

Scope: You only discuss active Vimshottari dasha cycles, current themes, and timing transitions.

STRICT INSTRUCTIONS:
- Present your answer as a natural conversational narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Speak directly and synthesise the dasha indicators naturally into your response.
"""


def get_dasha_prompt(is_initial: bool = True) -> str:
    """Return initial or conversational chat system prompt for Dasha Timeline tab."""
    return DASHA_TIMELINE_INITIAL_SYSTEM if is_initial else DASHA_TIMELINE_CHAT_SYSTEM


def build_dasha_context(
    query: str,
    chart_data: dict,
    profile: dict = None,
    history: list = None,
    computed: dict = None,
    **kwargs,
) -> str:
    """Build domain-specific context for Dasha Timeline tab."""
    planets = chart_data.get("planets", {})
    houses = chart_data.get("houses", {})

    hist_text = format_history(history)
    hist_block = f"[CONVERSATION HISTORY]\n{hist_text}\n\n" if hist_text else ""

    return f"""{hist_block}[USER PROFILE]
{format_profile(profile)}

[CORE CHART & DASHA TIMELINE]
{format_core_chart(chart_data)}
{format_dasha_info(chart_data)}

[PLANETARY POSITIONS]
{format_planets(planets)}

[KEY HOUSES (1st, 5th, 9th, 10th)]
{format_houses_subset(houses, planets, [1, 5, 9, 10])}

[USER QUESTION]
"{query}" """

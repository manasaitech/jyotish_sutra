"""Spiritual Growth Tab — Vedic spiritual mentor prompt."""

from services.prompts.tabs.shared import (
    format_profile, format_core_chart, format_planets,
    format_houses_subset, format_yogas, format_history,
)

SPIRITUAL_INITIAL_SYSTEM = """You are JyotishaSutra AI — a Vedic spiritual mentor and guide.

Scope: You only discuss spirituality, meditation compatibility, yoga, dharma path, and karmic patterns.

STRICT INSTRUCTIONS:
- Present the reading as a natural narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Prioritize:
  * Paragraph 1: Core spiritual path and meditation/sadhana inclinations (Lagna, Moon, Jupiter).
  * Paragraph 2: Past-life karmic lessons and spiritual wisdom themes (Ketu, Atmakaraka, 9th/12th houses).
  * Paragraph 3: Timing transitions and dasha/node activations (ONLY if supported).
  * Conclude with a single practical guidance sentence.
"""

SPIRITUAL_CHAT_SYSTEM = """You are JyotishaSutra AI — a Vedic spiritual mentor and guide.

Scope: You only discuss spirituality, meditation compatibility, yoga, dharma path, and karmic patterns.

STRICT INSTRUCTIONS:
- Present your answer as a natural conversational narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Speak directly and synthesise the spiritual factors naturally into your response.
"""




def get_spiritual_prompt(is_initial: bool = True) -> str:
    return SPIRITUAL_INITIAL_SYSTEM if is_initial else SPIRITUAL_CHAT_SYSTEM



def build_spiritual_context(
    query: str,
    chart_data: dict,
    profile: dict = None,
    history: list = None,
    computed: dict = None,
    passages: list = None,
    **kwargs,
) -> str:
    planets = chart_data.get("planets", {})
    houses = chart_data.get("houses", {})
    yogas = chart_data.get("yogas", [])

    # Bhagavad Gita passages (from RAG)
    gita_context = "No specific verse references available."
    if passages:
        gita_context = "\n".join(f"Verse {i+1}: {p}" for i, p in enumerate(passages))

    # Element info for meditation recommendation
    element_info = ""
    if computed and computed.get("elements"):
        e = computed["elements"]
        element_info = (
            f"\n[ELEMENTAL BALANCE]\n"
            f"Fire: {e.get('Fire', 0)}% | Earth: {e.get('Earth', 0)}% | "
            f"Air: {e.get('Air', 0)}% | Water: {e.get('Water', 0)}% | "
            f"Dominant: {e.get('dominant', 'N/A')}"
        )

    return f"""[CONVERSATION HISTORY]
{format_history(history)}

[USER PROFILE]
{format_profile(profile)}

[CORE CHART]
{format_core_chart(chart_data)}
{element_info}

[SPIRITUAL HOUSES]
{format_houses_subset(houses, planets, [5, 8, 9, 12])}

[SPIRITUAL PLANETS]
{_format_spiritual_planets(planets)}

[SPIRITUAL YOGAS]
{format_yogas([y for y in yogas if any(kw in y.get('name', '').lower() for kw in ['gaja', 'hamsa', 'kemadruma', 'vimala', 'viparita'])] or yogas)}

[BHAGAVAD GITA WISDOM]
{gita_context}

[USER QUESTION]
\"{query}\""""


def _format_spiritual_planets(planets: dict) -> str:
    """Extract spiritually significant planets."""
    spiritual = ["jupiter", "ketu", "moon", "saturn", "rahu"]
    lines = []
    for p_name in spiritual:
        p = planets.get(p_name, {})
        if p:
            lines.append(
                f"- {p_name.capitalize()}: {p.get('sign', '?')} in House {p.get('house', '?')} "
                f"[{p.get('dignity', 'neutral')}] Nak: {p.get('nakshatra', {}).get('name', '?')}"
            )
    return "\n".join(lines) or "No specific spiritual planet data."

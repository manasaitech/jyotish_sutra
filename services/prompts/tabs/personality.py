"""Personality Tab — Deep Vedic personality profiling prompt."""

from services.prompts.tabs.shared import (
    format_profile, format_core_chart, format_planets,
    format_all_houses, format_yogas, format_history,
)

PERSONALITY_INITIAL_SYSTEM = """You are JyotishaSutra AI — an expert Vedic personality analyst and behavioral psychologist.

Scope: You only discuss personality traits, mental/emotional patterns, behavioral tendencies, strengths, and psychological growth.

STRICT INSTRUCTIONS:
- Present the reading as a natural narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Prioritize:
  * Paragraph 1: Dominant personality pattern and overall elemental temperament (Choleric, Sanguine, Melancholic, Phlegmatic).
  * Paragraph 2: Core psychological strengths and intellectual patterns (Lagna, Moon, Mercury).
  * Paragraph 3: Main personal growth challenges and behavioral/emotional blindspots (Mars, Saturn, node influences).
  * Conclude with a single self-reflective question or growth tip.
"""

PERSONALITY_CHAT_SYSTEM = """You are JyotishaSutra AI — a Vedic personality analyst.

Scope: You only discuss personality traits, mental/emotional patterns, behavioral tendencies, strengths, and psychological growth.

STRICT INSTRUCTIONS:
- Present your answer as a natural conversational narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Speak directly and synthesise the personality indicators naturally into your response.
"""




def get_personality_prompt(is_initial: bool = True) -> str:
    return PERSONALITY_INITIAL_SYSTEM if is_initial else PERSONALITY_CHAT_SYSTEM



def build_personality_context(
    query: str,
    chart_data: dict,
    profile: dict = None,
    history: list = None,
    computed: dict = None,
    **kwargs,
) -> str:
    planets = chart_data.get("planets", {})
    houses = chart_data.get("houses", {})
    yogas = chart_data.get("yogas", [])

    # Element and temperaments context
    element_info = ""
    temperament_summary = ""
    if computed and computed.get("elements"):
        e = computed["elements"]
        fire = e.get("Fire", 25)
        air = e.get("Air", 25)
        earth = e.get("Earth", 25)
        water = e.get("Water", 25)

        scores = [
            ("🔥 Choleric (Fire)", fire),
            ("🌞 Sanguine (Air)", air),
            ("🌧 Melancholic (Earth)", earth),
            ("💧 Phlegmatic (Water)", water),
        ]
        scores.sort(key=lambda x: x[1], reverse=True)

        element_info = (
            f"\n[ELEMENTAL BALANCE]\n"
            f"Fire: {fire}% | Air: {air}% | Earth: {earth}% | Water: {water}%\n"
            f"Dominant Element: {e.get('dominant', 'Fire')}"
        )
        temperament_summary = (
            f"\n[THE FOUR TEMPERAMENTS PROFILE]\n"
            f"Primary Temperament: {scores[0][0]} ({scores[0][1]}%)\n"
            f"Secondary Temperament: {scores[1][0]} ({scores[1][1]}%)\n"
            f"Temperament Breakdown: {', '.join([f'{name}: {val}%' for name, val in scores])}"
        )


    return f"""[CONVERSATION HISTORY]
{format_history(history)}

[USER PROFILE]
{format_profile(profile)}

[CORE CHART]
{format_core_chart(chart_data)}
{element_info}
{temperament_summary}

[ALL PLANETARY POSITIONS]

{format_planets(planets)}

[PERSONALITY-RELEVANT HOUSES]
{_format_personality_houses(houses, planets)}

[YOGAS]
{format_yogas(yogas)}

[USER QUESTION]
\"{query}\""""


def _format_personality_houses(houses: dict, planets: dict) -> str:
    """Focus on personality-defining houses."""
    from services.prompts.tabs.shared import format_houses_subset
    return format_houses_subset(houses, planets, [1, 2, 3, 4, 5, 7, 9, 10])

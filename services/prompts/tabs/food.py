"""Food & Diet Tab — Ayurvedic nutrition prompt based on astrological constitution."""

from services.prompts.tabs.shared import (
    format_profile, format_core_chart, format_history,
)

FOOD_INITIAL_SYSTEM = """You are JyotishaSutra AI — an Ayurvedic nutrition advisor.

Scope: You only discuss food, diet, nutrition, Ayurvedic Prakriti constitution dietary recommendations, and eating habits.

STRICT INSTRUCTIONS:
- Present the reading as a natural narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- DO NOT use percentages or list planet-by-planet dietary rules.
- Prioritize:
  * Paragraph 1: Core Ayurvedic constitution (Vata/Pitta/Kapha balance) and digestive strength (Agni).
  * Paragraph 2: Favorable foods and herbs versus foods/substances to limit.
  * Paragraph 3: Optimal meal timing and seasonal adjustments (ONLY if supported).
  * Conclude with a single practical diet routine tip, accompanied by the disclaimer: "This Prakriti estimation is derived from astrological indicators. For clinical Ayurvedic assessment, consult a qualified Vaidya."
"""

FOOD_CHAT_SYSTEM = """You are JyotishaSutra AI — an Ayurvedic nutrition advisor.

Scope: You only discuss food, diet, nutrition, Ayurvedic Prakriti constitution dietary recommendations, and eating habits.

STRICT INSTRUCTIONS:
- Present your answer as a natural conversational narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Speak directly and synthesise the Prakriti factors naturally into your response. Include the disclaimer: "This Prakriti estimation is derived from astrological indicators. For clinical Ayurvedic assessment, consult a qualified Vaidya."
"""





def get_food_prompt(is_initial: bool = True) -> str:
    return FOOD_INITIAL_SYSTEM if is_initial else FOOD_CHAT_SYSTEM


def build_food_context(
    query: str,
    chart_data: dict,
    profile: dict = None,
    history: list = None,
    computed: dict = None,
    **kwargs,
) -> str:
    planets = chart_data.get("raw_positions") or chart_data.get("planets") or {}


    if not computed or not computed.get("prakriti"):
        from services.astrology.prakriti import estimate_prakriti
        from services.astrology.elements import calculate_element_distribution
        prakriti = estimate_prakriti(chart_data)
        elements = calculate_element_distribution(chart_data)
        computed = computed or {}
        computed["prakriti"] = prakriti
        computed["elements"] = elements

    # Prakriti data
    p = computed.get("prakriti", {})
    prakriti_info = (
        f"- Pitta: {p.get('pitta', 0)}%\n"
        f"- Vata: {p.get('vata', 0)}%\n"
        f"- Kapha: {p.get('kapha', 0)}%\n"
        f"- Dominant Dosha: {p.get('dominant_dosha', 'N/A')}\n"
        f"- Dominant Element: {p.get('dominant_element', 'N/A')}"
    )

    e = computed.get("elements", {})
    element_info = (
        f"Fire: {e.get('Fire', 0)}% | Earth: {e.get('Earth', 0)}% | "
        f"Air: {e.get('Air', 0)}% | Water: {e.get('Water', 0)}%"
    )


    # Key food-related planets
    food_planets = []
    for p_name in ["moon", "mars", "jupiter", "saturn", "venus"]:
        p = planets.get(p_name, {})
        if p:
            food_planets.append(
                f"- {p_name.capitalize()}: {p.get('sign', '?')} in House {p.get('house', '?')}"
            )

    return f"""[CONVERSATION HISTORY]
{format_history(history)}

[USER PROFILE]
{format_profile(profile)}

[CORE CHART]
{format_core_chart(chart_data)}

[AYURVEDIC PRAKRITI ESTIMATION - COPY THESE EXACT NUMBERS VERBATIM]
{prakriti_info}

[ELEMENT DISTRIBUTION]
{element_info}


[FOOD-RELEVANT PLANETS]
{chr(10).join(food_planets)}

[USER QUESTION]
\"{query}\""""

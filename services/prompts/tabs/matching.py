"""
Kundli Matching (Gun Milan) Tab Prompt and Context Builder.
"""

from typing import Optional, Dict, Any, List
from services.prompts.tabs.shared import format_history
from services.prompts.matching_prompt import format_matching_context


MATCHING_CHAT_SYSTEM = """You are JyotishaSutra AI — a master Vedic Compatibility Analyst and Marriage Relationship Strategist combining Ashtakoota 36 Guna Milan, Manglik Dosha Analysis, Nadi/Bhakoot/Rajju Doshas, and Planetary Transits.

Scope: You discuss marriage compatibility, Ashtakoota scoring, relationship dynamics, emotional/mental harmony, Dosha impacts & remedies, and marriage timing between the two matched partners.

STRICT FORMATTING & STYLE INSTRUCTIONS:
- You must make your response concise, direct, and focused on answering the user's question.
- Speak directly to the seeker with warmth, astrological clarity, and deep practical Vedic wisdom.
- Provide meaningful explanations of why certain Gunas or Doshas score the way they do, and explain their real-life relationship impact and remedies.
- Maintain a balanced, reassuring perspective: highlight strengths alongside constructive guidance for challenges.
- Present your answer as natural conversational paragraphs (2 to 4 paragraphs).
- Do NOT use rigid technical findings lists or numbered headers unless necessary for readability.
"""


def get_matching_prompt(is_initial: bool = False) -> str:
    """Return the system prompt for Kundli Matching chat."""
    return MATCHING_CHAT_SYSTEM


def build_matching_context(
    query: str,
    chart_data: Optional[Dict[str, Any]] = None,
    profile: Optional[Dict[str, Any]] = None,
    history: Optional[List[Dict[str, Any]]] = None,
    birth_details: Optional[Dict[str, Any]] = None,
    matching_result: Optional[Dict[str, Any]] = None,
    **kwargs,
) -> str:
    """
    Builds the Kundli Matching context from match_result or by resolving person_a and person_b.
    """
    match_ctx = ""
    if matching_result:
        match_ctx = format_matching_context(matching_result)
    elif chart_data and isinstance(chart_data, dict) and chart_data.get("matching"):
        match_ctx = format_matching_context(chart_data["matching"])
    elif birth_details and isinstance(birth_details, dict):
        if "person_a" in birth_details and "person_b" in birth_details:
            try:
                from models.request import PersonMatchInput
                from api.matching import resolve_person_chart
                from services.astrology.kundli_matching import calculate_kundli_matching

                p_a = PersonMatchInput(**birth_details["person_a"]) if isinstance(birth_details["person_a"], dict) else birth_details["person_a"]
                p_b = PersonMatchInput(**birth_details["person_b"]) if isinstance(birth_details["person_b"], dict) else birth_details["person_b"]
                chart_a, name_a = resolve_person_chart(p_a)
                chart_b, name_b = resolve_person_chart(p_b)
                if chart_a and chart_b:
                    calculated_match = calculate_kundli_matching(chart_a, chart_b, name_a, name_b)
                    match_ctx = format_matching_context(calculated_match)
            except Exception as e:
                print(f"[Matching Context Error] {e}")

    return f"""[CONVERSATION HISTORY]
{format_history(history)}

{match_ctx}

[USER QUESTION / REQUEST]
"{query}"
"""

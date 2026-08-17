"""Marriage & Relationships Tab — Comprehensive Multi-Target Vedic Relationship Engine Prompt."""

from services.prompts.tabs.shared import format_profile, format_history
from services.astrology.relationship_engine import analyze_relationship, format_relationship_subset_context

MARRIAGE_INITIAL_SYSTEM = """You are JyotishaSutra AI — a master Vedic Relationship Analyst (Sambandha Jyotish).

Scope: You only discuss marriage, partnership dynamics, family bonds, emotional compatibility, and timing.

STRICT INSTRUCTIONS:
- Present the reading as a natural narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Prioritize:
  * Paragraph 1: Relationship nature and spouse/partner characteristics (Navamsha D9, 7th house, Lords, Karakas).
  * Paragraph 2: Emotional/communication pattern, main compatibility strengths, and primary friction trigger.
  * Paragraph 3: Important relationship timings and transitions (ONLY if strongly supported by converging dasha and transit activations).
  * Conclude with a single practical harmonization suggestion.
"""

MARRIAGE_CHAT_SYSTEM = """You are JyotishaSutra AI — a master Vedic Relationship Analyst.

Scope: You only discuss marriage, partnership dynamics, family bonds, emotional compatibility, and timing.

STRICT INSTRUCTIONS:
- Present your answer as a natural conversational narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Speak directly and synthesise the relationship indicators naturally into your response.
"""


def get_marriage_prompt(is_initial: bool = True) -> str:
    return MARRIAGE_INITIAL_SYSTEM if is_initial else MARRIAGE_CHAT_SYSTEM


def build_marriage_context(
    query: str,
    chart_data: dict,
    profile: dict = None,
    history: list = None,
    computed: dict = None,
    relationship_type: str = "spouse",
    **kwargs,
) -> str:
    """
    Computes the target-specific relationship analysis and extracts ONLY the relevant subset of horoscope data.
    """
    target = kwargs.get("relationship_type") or relationship_type or "spouse"

    # Compute dedicated relationship analysis package
    rel_analysis = analyze_relationship(chart_data, relationship_type=target)
    subset_text = format_relationship_subset_context(rel_analysis, profile=profile, history=history)

    return f"""[CONVERSATION HISTORY]
{format_history(history)}

[USER PROFILE]
{format_profile(profile)}

{subset_text}

[USER QUESTION / REQUEST]
"{query}" (Selected Relationship Target: {rel_analysis.get('title', target.upper())})"""

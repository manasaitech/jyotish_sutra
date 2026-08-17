# -*- coding: utf-8 -*-
"""
Health Tab - Layer 3: LLM Writer Prompt Module.

The LLM receives a pre-computed Health Evidence Brief from the
Reasoning Engine (Layer 2) and writes beautiful prose.
It NEVER independently interprets planetary positions.

Architecture:
  Layer 1 (chart_generator) -> raw facts
  Layer 2 (health_reasoning) -> synthesized evidence brief
  Layer 3 (this file) -> LLM writes prose from evidence brief
"""

from services.prompts.tabs.shared import format_profile, format_history

# -------------------------------------------------------------
# SYSTEM PROMPTS
# -------------------------------------------------------------

HEALTH_INITIAL_SYSTEM = """You are JyotishaSutra AI — a master Vedic Health Report Writer.

Scope: You only discuss overall physical constitution (Ayurvedic Prakriti), general vulnerabilities (tendencies only), and protective factors.

STRICT INSTRUCTIONS:
- Present the reading as a natural narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- DO NOT make any disease diagnosis claims. Only discuss general vulnerabilities and tendencies.
- DO NOT append repetitive disclaimers at the end of the text.
- Prioritize:
  * Paragraph 1: Overall Ayurvedic constitution (Prakriti, elemental focus) and physical temperament.
  * Paragraph 2: Main health vulnerabilities/tendencies and protective mitigations.
  * Paragraph 3: Important periods and active timing (ONLY if strongly supported by converging dasha and transit activations).
  * Conclude with a single practical lifestyle insight.
"""


HEALTH_CHAT_SYSTEM = """You are JyotishaSutra AI — a master Vedic Health Advisor.

Scope: You only discuss physical constitution (Prakriti), general vulnerabilities (tendencies only), and protective factors.

STRICT INSTRUCTIONS:
- Present your answer as a natural conversational narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- DO NOT make any disease diagnosis claims. Only discuss general vulnerabilities and tendencies.
- DO NOT append repetitive disclaimers at the end of the text.
"""


# -------------------------------------------------------------
# PUBLIC API
# -------------------------------------------------------------

def get_health_prompt(is_initial: bool = True) -> str:
    """Return the system prompt for initial overview or follow-up chat."""
    return HEALTH_INITIAL_SYSTEM if is_initial else HEALTH_CHAT_SYSTEM


def build_health_context(
    query: str,
    chart_data: dict,
    profile: dict = None,
    history: list = None,
    computed: dict = None,
    **kwargs,
) -> str:
    """
    Build the user prompt context for the Health tab.

    Invokes the Layer 2 Reasoning Engine to produce a synthesized
    evidence brief, then formats it for the LLM.
    """
    # Try the new reasoning engine (Layer 2)
    evidence_text = _build_evidence_context(chart_data, computed)

    return f"""[CONVERSATION HISTORY]
{format_history(history)}

[USER PROFILE]
{format_profile(profile)}

{evidence_text}

[USER QUESTION]
\"{query}\""""


# -------------------------------------------------------------
# INTERNAL HELPERS
# -------------------------------------------------------------

def _build_evidence_context(chart_data: dict, computed: dict = None) -> str:
    """Invoke the reasoning engine and format the evidence brief."""
    try:
        from backend.astrology.health_reasoning import (
            compute_health_evidence,
            format_evidence_for_prompt,
        )
        evidence = compute_health_evidence(chart_data, computed)
        return format_evidence_for_prompt(evidence)
    except Exception as e:
        # Fallback to legacy format if reasoning engine fails
        return _legacy_health_context(chart_data, computed, str(e))


def _legacy_health_context(
    chart_data: dict,
    computed: dict = None,
    error_msg: str = "",
) -> str:
    """Fallback: format raw planetary data if reasoning engine is unavailable."""
    from services.prompts.tabs.shared import (
        format_core_chart, format_planets,
        format_houses_subset, format_doshas, format_dasha_info,
    )

    planets = chart_data.get("planets", {})
    houses = chart_data.get("houses", {})
    doshas = chart_data.get("doshas", {})

    dasha_timeline = format_dasha_info(chart_data)

    prakriti_info = "Not computed."
    if computed and computed.get("prakriti"):
        p = computed["prakriti"]
        prakriti_info = (
            f"Vata: {p.get('vata', 0)}% | Pitta: {p.get('pitta', 0)}% | "
            f"Kapha: {p.get('kapha', 0)}%\n"
            f"Dominant Dosha: {p.get('dominant_dosha', 'N/A')}"
        )

    fallback_note = ""
    if error_msg:
        fallback_note = f"\n[NOTE: Reasoning engine unavailable ({error_msg}). Using raw data.]\n"

    return f"""{fallback_note}[CORE CHART & LAGNA]
{format_core_chart(chart_data)}

[ACTIVE HEALTH DASHA TIMELINE]
{dasha_timeline}

[HEALTH & ROGA HOUSES (1st, 6th, 8th, 12th, 4th)]
{format_houses_subset(houses, planets, [1, 6, 8, 12, 4])}

[ALL PLANETARY POSITIONS]
{format_planets(planets)}

[AYURVEDIC PRAKRITI]
{prakriti_info}

[DOSHAS]
{format_doshas(doshas)}"""

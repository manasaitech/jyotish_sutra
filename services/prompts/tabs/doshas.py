"""
Doshas Timeline Tab Prompts & Context Builder.
"""

from services.prompts.tabs.shared import (
    format_profile,
    format_core_chart,
    format_planets,
    format_history,
)

DOSHAS_INITIAL_SYSTEM = """You are JyotishaSutra AI — a master Vedic Dosha & Remedial Expert.

Scope: You only discuss Vedic astrology afflictions (doshas), severity, active/latent status, mitigations, and timing.

STRICT INSTRUCTIONS:
- Present the reading as a natural narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Prioritize:
  * Paragraph 1: Most significant detected doshas and their severity/actual impact on major life areas.
  * Paragraph 2: Current status (whether they are active, latent, or mitigated by benefic placements like Jupiter's aspect).
  * Paragraph 3: Timeline for activation or mitigation periods (ONLY if strongly supported by dasha or Saturn transits).
  * Conclude with a single practical remedy or alignment suggestion.
"""

DOSHAS_CHAT_SYSTEM = """You are JyotishaSutra AI — a master Vedic Dosha & Remedial Expert.

Scope: You only discuss Vedic astrology afflictions (doshas), severity, active/latent status, mitigations, and timing.

STRICT INSTRUCTIONS:
- Present your answer as a natural conversational narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Speak directly and synthesise the doshas naturally into your response.

Target Length: 180–300 words.
"""

def get_doshas_prompt(is_initial: bool = True) -> str:
    """Return initial or conversational chat system prompt for Doshas Timeline tab."""
    return DOSHAS_INITIAL_SYSTEM if is_initial else DOSHAS_CHAT_SYSTEM

def format_dosha_timeline_info(chart_data: dict) -> str:
    """Consolidated description of the computed doshas timeline."""
    from backend.astrology.dosha_reasoning import compute_doshas
    try:
        dosha_res = compute_doshas(chart_data, chart_data.get("computed"))
    except Exception:
        return "No precalculated dosha timeline details available."
    
    summary = dosha_res.get("summary", {})
    completed = dosha_res.get("completed", [])
    ongoing = dosha_res.get("ongoing", [])
    upcoming = dosha_res.get("upcoming", [])
    
    lines = []
    lines.append(f"Summary: Total Detected={summary.get('total_detected')}, Ongoing={summary.get('ongoing')}, Completed={summary.get('completed')}, Upcoming={summary.get('upcoming')}")
    
    lines.append("\n[ONGOING DOSHAS & ACTIVE TRANSITS]")
    if ongoing:
        for d in ongoing:
            lines.append(f"- {d['name']}: {d['activation_reason']} (Expected end: {d.get('expected_end')}). Impact: {d.get('practical_impact')}. Strength: {d.get('formation_strength')}★. Why exists: {', '.join(d.get('why_exists', []))}")
    else:
        lines.append("None")
        
    lines.append("\n[UPCOMING DOSHAS]")
    if upcoming:
        for d in upcoming:
            lines.append(f"- {d['name']}: Expected: {d.get('expected_start')} to {d.get('expected_end')}. Impact: {d.get('practical_impact')}. Strength: {d.get('formation_strength')}★.")
    else:
        lines.append("None")

    lines.append("\n[COMPLETED DOSHAS]")
    if completed:
        for d in completed:
            lines.append(f"- {d['name']}: Active Period: {d.get('active_period')}. Impact: {d.get('practical_impact')}. Strength: {d.get('formation_strength')}★.")
    else:
        lines.append("None")
        
    return "\n".join(lines)

def build_doshas_context(
    query: str,
    chart_data: dict,
    profile: dict = None,
    history: list = None,
    computed: dict = None,
    **kwargs,
) -> str:
    """Build domain-specific context for Doshas Timeline tab."""
    planets = chart_data.get("planets", {})
    
    hist_text = format_history(history)
    hist_block = f"[CONVERSATION HISTORY]\n{hist_text}\n\n" if hist_text else ""
    
    # Pre-inject computed analyses if missing
    if computed and not chart_data.get("computed"):
        chart_data["computed"] = computed
        
    return f"""{hist_block}[USER PROFILE]
{format_profile(profile)}

[CORE CHART DETAILS]
{format_core_chart(chart_data)}

[PLANETARY POSITIONS]
{format_planets(planets)}

[PRECALCULATED DOSHA TIMELINE STATUS]
{format_dosha_timeline_info(chart_data)}

[USER QUESTION]
"{query}" """

# -*- coding: utf-8 -*-
"""Finance Tab - High-Precision Vedic Wealth & D2 Hora Financial Analyst Prompt."""

from services.prompts.tabs.shared import (
    format_profile, format_core_chart, format_history,
)
from services.astrology.finance_engine import (
    analyze_financial_profile, format_finance_context_subset,
)

FINANCE_INITIAL_SYSTEM = """You are JyotishaSutra AI — an elite Vedic Financial Analyst and Wealth Strategist.

Scope: You only discuss money, wealth capacity, income streams, savings, investments, and timing.

STRICT INSTRUCTIONS:
- Present the reading as a natural narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Prioritize:
  * Paragraph 1: Core wealth pattern and long-term income/savings capacity (D2 Hora, Indu Lagna).
  * Paragraph 2: Key financial strengths and risks/cautions.
  * Paragraph 3: Important timelines and transition periods (ONLY if strongly supported by converging dasha and transit activations).
  * Conclude with a single practical wealth management tip.
"""

FINANCE_CHAT_SYSTEM = """You are JyotishaSutra AI — an elite Vedic Financial Analyst and Wealth Strategist.

Scope: You only discuss money, wealth capacity, income streams, savings, investments, and timing.

STRICT INSTRUCTIONS:
- Present your answer as a natural conversational narrative in 2 to 4 short paragraphs.
- Do NOT use headers, section labels, or bulleted lists.
- Speak directly and synthesise the financial factors naturally into your response.
"""


def get_finance_prompt(is_initial: bool = True) -> str:
    return FINANCE_INITIAL_SYSTEM if is_initial else FINANCE_CHAT_SYSTEM


def build_finance_context(
    query: str,
    chart_data: dict,
    profile: dict = None,
    history: list = None,
    computed: dict = None,
    **kwargs,
) -> str:
    # Generate comprehensive D2 Hora & Financial Sub-Chart analysis
    fin_analysis = analyze_financial_profile(chart_data)
    fin_subset_text = format_finance_context_subset(fin_analysis)

    return f"""[CONVERSATION HISTORY]
{format_history(history)}

[USER PROFILE]
{format_profile(profile)}

[CORE CHART]
{format_core_chart(chart_data)}

{fin_subset_text}

[USER QUESTION]
"{query}" """

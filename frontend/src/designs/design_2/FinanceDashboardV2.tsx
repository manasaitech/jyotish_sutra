import { useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { formatPlanetWithHindi, formatSignWithHindi } from '../../utils/hindiMapping'
import type { StructuredReport } from '../../types/structuredReport'
import {
  parseFinanceReport,
  type AstroPlacement,
  type ParsedFinanceReport,
} from './structuredReportParser'
import ExpandableAiText from './ExpandableAiText'

interface FinanceDashboardV2Props {
  chartData: any
  birthData?: any
  sessionId: string
  userId?: string
  apiBaseUrl: string
  initialReading: string
  structuredData: StructuredReport | null
  loadingInitial: boolean
  historyLoaded: boolean
  isFreemiumGated: boolean
  freeQueriesUsed: number
  onGenerate: () => void
  onOpenPricing?: () => void
}

function stripMd(text: string): string {
  return (text || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/^#+\s*/gm, '')
    .trim()
}

function shortSign(sign?: string): string {
  if (!sign) return '—'
  return formatSignWithHindi(sign).split(' (')[0]
}

function shortPlanet(planet?: string): string {
  if (!planet) return '—'
  return formatPlanetWithHindi(planet).split(' (')[0]
}

function buildFallbackFinance(
  chartData: any,
  dashaLabel: string,
  initialReading: string
): ParsedFinanceReport {
  const houses = chartData?.houses || {}
  const planets = chartData?.raw_positions || chartData?.planets || {}
  const h2 = houses['2'] || {}
  const h11 = houses['11'] || {}
  const h2Lord = shortPlanet(h2.lord || 'Jupiter')
  const h11Lord = shortPlanet(h11.lord || 'Mercury')

  const bullets = initialReading
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- ') || l.startsWith('* '))
    .map((l) => stripMd(l.slice(2)))

  const placements: AstroPlacement[] = Object.entries(planets)
    .slice(0, 6)
    .map(([name, data]: [string, any]) => ({
      planet: shortPlanet(name),
      tag: `${shortSign(data?.sign)} · H${data?.house ?? '?'}`,
      detail: data?.dignity ? `Dignity: ${data.dignity}` : '2nd / 11th house wealth factor',
    }))

  return {
    meta: {
      reportType: 'Finance & Wealth',
      userName: '',
      birthLine: '',
      location: null,
      dashaBadge: dashaLabel,
      placements,
    },
    wealthStyleTitle: 'Disciplined Compounder',
    wealthStyleSub: 'Steady Dhana & 11th-House Gains',
    heroTakeaway:
      bullets[0] ||
      `${h2Lord} (2nd house savings) & ${h11Lord} (11th house income) reward patience, skill mastery, and recurring cashflow.`,
    earningTitle: 'Primary Income Channels',
    earningText:
      bullets[0] ||
      'Income accelerates through high-value advisory, strategic leadership, and collaborative alliances.',
    earningTags: ['Leadership Scope', 'Skill Assets', 'Long-Term Equity'],
    timingTitle: `${dashaLabel} Wealth Window`,
    timingText:
      bullets[1] ||
      'Gradual savings expansion through disciplined allocation and structured quarterly reviews.',
    timingReason: `${dashaLabel} wealth rhythm`,
    cautionTitle: 'Leakage & Risk Watchouts',
    cautionText:
      bullets[2] ||
      'Avoid impulsive speculation or emotional high-ticket purchases during intense transit weeks.',
    cautionReason: `${dashaLabel}: keep emergency liquidity cushioned and verify contracts cleanly.`,
    actions:
      bullets.length > 0
        ? bullets.slice(0, 4)
        : [
            'Automate monthly long-term savings before discretionary spending.',
            'Build high-margin consulting or skill-backed recurring income.',
            'Review speculative exposure conservatively during volatile weeks.',
          ],
    disclaimer: 'Vedic financial tendencies only — not certified financial or investment advice.',
  }
}

export default function FinanceDashboardV2({
  chartData,
  birthData,
  sessionId,
  userId,
  apiBaseUrl,
  initialReading,
  structuredData,
  loadingInitial,
  historyLoaded,
  isFreemiumGated,
  freeQueriesUsed,
  onGenerate,
  onOpenPricing,
}: FinanceDashboardV2Props) {
  const [checkedMap, setCheckedMap] = useState<Record<number, boolean>>({})
  const [copiedPlan, setCopiedPlan] = useState(false)
  const [rating, setRating] = useState(0)
  const [hoverRating, setHoverRating] = useState(0)
  const [feedbackSaved, setFeedbackSaved] = useState(false)
  const [showBasisModal, setShowBasisModal] = useState(false)
  const [showFullModal, setShowFullModal] = useState(false)

  const houses = chartData?.houses || {}
  const planets = chartData?.raw_positions || chartData?.planets || {}
  const h2 = houses['2'] || {}
  const h11 = houses['11'] || {}

  const h2Sign = shortSign(h2.sign || 'Sagittarius')
  const h2Lord = shortPlanet(h2.lord || 'Jupiter')
  const h11Sign = shortSign(h11.sign || 'Virgo')
  const h11Lord = shortPlanet(h11.lord || 'Mercury')

  const currentMaha = chartData?.current_dasha ? shortPlanet(chartData.current_dasha) : 'Sun'
  const currentAntar = chartData?.current_antardasha?.planet
    ? shortPlanet(chartData.current_antardasha.planet)
    : null
  const dashaLabel = currentAntar ? `${currentMaha}–${currentAntar}` : `${currentMaha} Dasha`

  const parsed = useMemo<ParsedFinanceReport>(() => {
    if (structuredData?.report) {
      return parseFinanceReport(structuredData.report)
    }
    return buildFallbackFinance(chartData, dashaLabel, initialReading)
  }, [structuredData, chartData, dashaLabel, initialReading])

  const placements: AstroPlacement[] = useMemo(() => {
    if (parsed.meta.placements.length > 0) return parsed.meta.placements
    return Object.entries(planets)
      .slice(0, 6)
      .map(([name, data]: [string, any]) => ({
        planet: shortPlanet(name),
        tag: `${shortSign(data?.sign)} · H${data?.house ?? '?'}`,
        detail: data?.dignity ? `Dignity: ${data.dignity}` : 'Dhana yoga factor',
      }))
  }, [parsed.meta.placements, planets])

  const checklistItems = useMemo(() => {
    const base =
      parsed.actions.length > 0
        ? parsed.actions
        : [
            'Automate systematic savings immediately after monthly inflows.',
            'Invest in high-leverage skills & repeatable income channels.',
            'Keep clear 6-month liquidity reserves before speculative bets.',
          ]
    return base.slice(0, 4).map((text, idx) => ({
      id: idx,
      text: stripMd(text),
    }))
  }, [parsed.actions])

  const doneCount = checklistItems.filter((item) => checkedMap[item.id]).length

  const handleCopy = async () => {
    const text = checklistItems.map((c, i) => `${i + 1}. ${c.text}`).join('\n')
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // ignore clipboard errors
    }
    setCopiedPlan(true)
    setTimeout(() => setCopiedPlan(false), 1800)
  }

  const handleRate = async (stars: number) => {
    setRating(stars)
    try {
      await fetch(`${apiBaseUrl}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birth_details: birthData || null,
          tab: 'finance',
          user_prompt: 'Initial Finance & Wealth Analysis',
          ai_response: initialReading || '',
          rating: stars,
          user_id: userId || 'anonymous',
          session_id: sessionId || 'session',
        }),
      })
    } catch {
      // optional rating
    }
    setFeedbackSaved(true)
  }

  const openChatbotSafely = () => {
    const dlg = document.querySelector('[role="dialog"][aria-label="Ask Jyotish AI Chatbot"]')
    if (!dlg) {
      document
        .querySelector<HTMLButtonElement>('button[aria-label="Open Jyotish AI Chatbot"]')
        ?.click()
    }
  }

  return (
    <div className="space-y-4">
      {/* ROW 1: Deep Sapphire Wealth Hero + 2x2 Color-Blocked Dhana Tiles */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div
          className="lg:col-span-8 rounded-3xl p-5 sm:p-6 relative overflow-hidden flex flex-col justify-between gap-4"
          style={{
            backgroundColor: 'var(--d2-tile-royal-bg)',
            color: 'var(--d2-text-on-primary)',
            boxShadow: 'var(--d2-shadow-card)',
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full opacity-25 blur-3xl"
            style={{ backgroundColor: 'var(--d2-primary)' }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-12 w-52 h-52 rounded-full opacity-15 blur-3xl"
            style={{ backgroundColor: 'var(--d2-accent)' }}
          />

          <div className="relative z-10 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: 'var(--d2-tile-gold-bg)',
                  color: 'var(--d2-text-main)',
                }}
              >
                Dhana &amp; Labha Profile
              </span>
              <span className="px-3 py-1 rounded-full bg-white/15 text-white/90 text-[11px] font-semibold">
                {parsed.meta.dashaBadge || dashaLabel}
              </span>
            </div>

            <h2 className="d2-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              {parsed.wealthStyleTitle}
            </h2>
            <p className="text-xs sm:text-sm text-white/85 max-w-xl leading-relaxed">
              <ExpandableAiText
                text={parsed.heroTakeaway}
                max={155}
                title={parsed.wealthStyleTitle}
                eyebrow="Dhana & Labha Profile"
                badge={parsed.meta.dashaBadge || dashaLabel}
                tone="on-dark"
                placements={parsed.meta.placements}
              />
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-white/10 border border-white/12 px-3.5 py-2.5">
              <div className="text-[11px] text-white/75 font-medium">Wealth Focus</div>
              <div className="text-sm font-bold text-white mt-0.5 truncate">
                {parsed.wealthStyleSub}
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/12 px-3.5 py-2.5">
              <div className="text-[11px] text-white/75 font-medium">2nd House Savings</div>
              <div className="text-sm font-bold text-white mt-0.5 truncate">
                {h2Sign} ({h2Lord})
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/12 px-3.5 py-2.5">
              <div className="text-[11px] text-white/75 font-medium">11th House Gains</div>
              <div className="text-sm font-bold text-white mt-0.5 truncate">
                {h11Sign} ({h11Lord})
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 Cols: 2x2 Finance Metric Tiles */}
        <div className="lg:col-span-4 grid grid-cols-2 gap-3">
          <div
            className="rounded-[22px] p-4 flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--d2-tile-gold-bg)',
              border: '1px solid var(--d2-accent-border)',
            }}
          >
            <div
              className="w-9 h-9 rounded-xl bg-white/75 flex items-center justify-center"
              style={{ color: 'var(--d2-tile-gold-icon)' }}
            >
              <span className="material-symbols-outlined text-[18px]">savings</span>
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-tile-gold-sub)' }}>
                2nd Lord
              </div>
              <div className="text-xl font-bold leading-tight truncate" style={{ color: 'var(--d2-text-main)' }}>
                {h2Lord}
              </div>
              <div className="text-[11px] font-medium truncate" style={{ color: 'var(--d2-tile-gold-sub)' }}>
                Accumulation
              </div>
            </div>
          </div>

          <div
            className="rounded-[22px] p-4 flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--d2-tile-mint-bg)',
              border: '1px solid var(--d2-success-border)',
            }}
          >
            <div
              className="w-9 h-9 rounded-xl bg-white/85 flex items-center justify-center"
              style={{ color: 'var(--d2-success)' }}
            >
              <span className="material-symbols-outlined text-[18px]">trending_up</span>
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-success)' }}>
                11th Lord
              </div>
              <div className="text-xl font-bold leading-tight truncate" style={{ color: 'var(--d2-text-main)' }}>
                {h11Lord}
              </div>
              <div className="text-[11px] font-medium truncate" style={{ color: 'var(--d2-success)' }}>
                Gains Flow
              </div>
            </div>
          </div>

          <div
            className="rounded-[22px] p-4 flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--d2-tile-blush-bg)',
              border: '1px solid var(--d2-coral-border)',
            }}
          >
            <div
              className="w-9 h-9 rounded-xl bg-white/85 flex items-center justify-center"
              style={{ color: 'var(--d2-coral-deep)' }}
            >
              <span className="material-symbols-outlined text-[18px]">schedule</span>
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-coral-deep)' }}>
                Dasha Window
              </div>
              <div className="text-lg font-bold leading-tight truncate" style={{ color: 'var(--d2-text-main)' }}>
                {dashaLabel}
              </div>
              <div className="text-[11px] font-medium truncate" style={{ color: 'var(--d2-coral-deep)' }}>
                Cashflow Cycle
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowBasisModal(true)}
            className="rounded-[22px] p-4 flex flex-col justify-between text-left cursor-pointer transition-transform hover:-translate-y-0.5"
            style={{
              backgroundColor: 'var(--d2-tile-lavender-bg)',
              border: '1px solid var(--d2-primary-soft)',
            }}
          >
            <div className="flex items-center justify-between w-full">
              <div
                className="w-9 h-9 rounded-xl bg-white/85 flex items-center justify-center"
                style={{ color: 'var(--d2-primary)' }}
              >
                <span className="material-symbols-outlined text-[18px]">orbit</span>
              </div>
              <span className="material-symbols-outlined text-[16px]" style={{ color: 'var(--d2-primary)' }}>
                arrow_outward
              </span>
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-text-secondary)' }}>
                Astro Basis
              </div>
              <div className="text-xl font-bold leading-tight" style={{ color: 'var(--d2-text-main)' }}>
                {placements.length || 6} Factors
              </div>
              <div className="text-[11px] font-bold" style={{ color: 'var(--d2-primary)' }}>
                Inspect →
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* Generate / Loading Gate OR Rows 2-4 */}
      {loadingInitial || (!initialReading && !historyLoaded) ? (
        <section className="d2-card p-6 flex items-center justify-center gap-3">
          <div
            className="w-6 h-6 rounded-full border-2 border-t-transparent animate-spin"
            style={{ borderColor: 'var(--d2-primary)', borderTopColor: 'transparent' }}
          />
          <span className="text-sm font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
            {loadingInitial
              ? 'Analyzing 2nd & 11th house Dhana Yogas…'
              : 'Restoring your saved finance reading…'}
          </span>
        </section>
      ) : !initialReading ? (
        <section
          className="d2-card p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 border"
          style={{
            backgroundColor: 'var(--d2-bg-ai)',
            borderColor: 'var(--d2-border)',
          }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--d2-tile-mint-bg)',
                color: 'var(--d2-success)',
              }}
            >
              <span className="material-symbols-outlined text-xl">payments</span>
            </div>
            <div className="min-w-0">
              <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
                Unlock Personalized Finance &amp; Wealth Reading
              </h3>
              <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--d2-text-secondary)' }}>
                {isFreemiumGated
                  ? `Free Queries Remaining: ${Math.max(0, 3 - freeQueriesUsed)} / 3`
                  : 'Reveal income channels, Dhana yogas, financial cautions & allocation steps.'}
              </p>
            </div>
          </div>

          {isFreemiumGated && freeQueriesUsed >= 3 ? (
            <button
              type="button"
              onClick={() => onOpenPricing?.()}
              className="px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold cursor-pointer shrink-0"
              style={{
                backgroundColor: 'var(--d2-primary)',
                color: 'var(--d2-text-on-primary)',
              }}
            >
              Upgrade Plan
            </button>
          ) : (
            <button
              type="button"
              onClick={onGenerate}
              className="px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold cursor-pointer shrink-0 inline-flex items-center gap-1.5 hover:opacity-95"
              style={{
                backgroundColor: 'var(--d2-primary)',
                color: 'var(--d2-text-on-primary)',
              }}
            >
              <span className="material-symbols-outlined text-base">bolt</span>
              <span>Generate Finance Reading</span>
            </button>
          )}
        </section>
      ) : (
        <>
          {/* ROW 2: Earning Strengths (Mint) vs Risk Cautions (Blush Pink) */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            <div
              className="rounded-3xl p-5 flex flex-col justify-between gap-4"
              style={{
                backgroundColor: 'var(--d2-tile-mint-bg)',
                border: '1px solid var(--d2-success-border)',
              }}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--d2-bg-card)',
                      color: 'var(--d2-success)',
                    }}
                  >
                    {parsed.earningTitle}
                  </span>
                  <span
                    className="w-9 h-9 rounded-xl bg-white/85 flex items-center justify-center shrink-0"
                    style={{ color: 'var(--d2-success)' }}
                  >
                    <span className="material-symbols-outlined text-[18px]">trending_up</span>
                  </span>
                </div>

                <p className="text-sm font-semibold leading-relaxed" style={{ color: 'var(--d2-text-main)' }}>
                  <ExpandableAiText
                    text={parsed.earningText}
                    max={145}
                    title={parsed.earningTitle}
                    eyebrow="Primary Income Channels"
                    tone="mint"
                    placements={parsed.meta.placements}
                  />
                </p>

                {parsed.earningTags.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {parsed.earningTags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="px-3 py-1 rounded-full text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--d2-bg-card)',
                          color: 'var(--d2-text-main)',
                        }}
                      >
                        + {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {parsed.timingText && (
                <div
                  className="rounded-2xl px-4 py-3 text-xs font-semibold flex items-start gap-2"
                  style={{
                    backgroundColor: 'var(--d2-bg-card)',
                    color: 'var(--d2-success)',
                  }}
                >
                  <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">
                    calendar_clock
                  </span>
                  <span>
                    <ExpandableAiText
                      prefix={`${parsed.timingTitle}: `}
                      text={parsed.timingText}
                      max={105}
                      title={parsed.timingTitle}
                      eyebrow="Financial Dasha Timing"
                      reason={parsed.timingReason}
                      tone="mint"
                      placements={parsed.meta.placements}
                    />
                  </span>
                </div>
              )}
            </div>

            <div
              className="rounded-3xl p-5 flex flex-col justify-between gap-4"
              style={{
                backgroundColor: 'var(--d2-tile-blush-bg)',
                border: '1px solid var(--d2-coral-border)',
              }}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--d2-bg-card)',
                      color: 'var(--d2-coral-deep)',
                    }}
                  >
                    {parsed.cautionTitle}
                  </span>
                  <span
                    className="w-9 h-9 rounded-xl bg-white/85 flex items-center justify-center shrink-0"
                    style={{ color: 'var(--d2-coral-deep)' }}
                  >
                    <span className="material-symbols-outlined text-[18px]">shield</span>
                  </span>
                </div>

                <p className="text-sm font-semibold leading-relaxed" style={{ color: 'var(--d2-text-main)' }}>
                  <ExpandableAiText
                    text={parsed.cautionText}
                    max={145}
                    title={parsed.cautionTitle}
                    eyebrow="Savings Discipline & Risk"
                    reason={parsed.cautionReason}
                    tone="crimson"
                    placements={parsed.meta.placements}
                  />
                </p>
              </div>

              <div
                className="rounded-2xl px-4 py-3 text-xs font-semibold flex items-start gap-2"
                style={{
                  backgroundColor: 'var(--d2-bg-card)',
                  color: 'var(--d2-coral-deep)',
                }}
              >
                <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">
                  verified_user
                </span>
                <span>
                  <ExpandableAiText
                    text={parsed.cautionReason || 'Maintain calm budgeting during volatile transits.'}
                    max={115}
                    title={parsed.cautionTitle}
                    eyebrow="Risk Watchout Reason"
                    tone="crimson"
                    placements={parsed.meta.placements}
                  />
                </span>
              </div>
            </div>
          </section>

          {/* ROW 3: Interactive Wealth & Allocation Checklist */}
          <section className="d2-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
                  Wealth &amp; Allocation Checklist
                </h3>
                <span
                  className="px-2.5 py-0.5 rounded-full text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--d2-success-bg)',
                    color: 'var(--d2-success)',
                  }}
                >
                  {doneCount} / {checklistItems.length} Done
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border"
                  style={{
                    backgroundColor: 'var(--d2-tile-mint-bg)',
                    borderColor: 'var(--d2-success-border)',
                    color: 'var(--d2-success)',
                  }}
                >
                  <span className="material-symbols-outlined text-sm">content_copy</span>
                  <span>{copiedPlan ? 'Copied!' : 'Copy Plan'}</span>
                </button>
                <button
                  type="button"
                  onClick={openChatbotSafely}
                  className="px-4 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--d2-primary)',
                    color: 'var(--d2-text-on-primary)',
                  }}
                >
                  <span>🙏 Ask AI</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {checklistItems.map((item) => {
                const checked = Boolean(checkedMap[item.id])
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCheckedMap((p) => ({ ...p, [item.id]: !checked }))}
                    className="text-left rounded-2xl p-3.5 flex items-start gap-3 border-2 transition-all cursor-pointer"
                    style={{
                      backgroundColor: checked ? 'var(--d2-tile-mint-bg)' : 'var(--d2-bg-page)',
                      borderColor: checked ? 'var(--d2-success-border)' : 'var(--d2-border-subtle)',
                    }}
                  >
                    <span
                      className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-xs font-bold"
                      style={{
                        backgroundColor: checked ? 'var(--d2-success)' : 'var(--d2-bg-card)',
                        border: checked ? 'none' : '1.5px solid var(--d2-border)',
                        color: 'var(--d2-text-on-primary)',
                      }}
                    >
                      {checked ? '✓' : ''}
                    </span>
                    <span
                      className={`text-xs font-semibold leading-snug ${checked ? 'line-through' : ''}`}
                      style={{ color: checked ? 'var(--d2-success)' : 'var(--d2-text-main)' }}
                    >
                      {item.text}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* ROW 4: Compact Footer */}
          <section className="d2-card px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold" style={{ color: 'var(--d2-text-secondary)' }}>
                {feedbackSaved ? `Saved ${rating}★ — thank you!` : 'Accurate?'}
              </span>
              {!feedbackSaved && (
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const filled = star <= (hoverRating || rating)
                    return (
                      <button
                        key={star}
                        type="button"
                        onMouseEnter={() => setHoverRating(star)}
                        onMouseLeave={() => setHoverRating(0)}
                        onClick={() => handleRate(star)}
                        className="p-0.5 cursor-pointer transition-transform hover:scale-110"
                        aria-label={`Rate ${star} stars`}
                      >
                        <span
                          className="material-symbols-outlined text-lg leading-none"
                          style={{
                            color: filled ? 'var(--d2-accent)' : 'var(--d2-border)',
                            fontVariationSettings: filled ? "'FILL' 1" : "'FILL' 0",
                          }}
                        >
                          star
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="hidden md:inline text-[11px]" style={{ color: 'var(--d2-text-secondary)' }}>
                {parsed.disclaimer}
              </span>
              <button
                type="button"
                onClick={() => setShowFullModal(true)}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer"
                style={{
                  backgroundColor: 'var(--d2-bg-page)',
                  borderColor: 'var(--d2-border)',
                  color: 'var(--d2-text-main)',
                }}
              >
                Full Report
              </button>
              <button
                type="button"
                onClick={onGenerate}
                disabled={loadingInitial}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--d2-bg-page)',
                  borderColor: 'var(--d2-border)',
                  color: 'var(--d2-text-secondary)',
                }}
              >
                <span className="material-symbols-outlined text-sm">refresh</span>
                <span>Refresh</span>
              </button>
            </div>
          </section>
        </>
      )}

      {/* Basis Modal */}
      {showBasisModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Finance Planetary Factors"
          onClick={() => setShowBasisModal(false)}
        >
          <div
            className="w-full max-w-xl rounded-3xl overflow-hidden shadow-2xl border"
            style={{ backgroundColor: 'var(--d2-bg-card)', borderColor: 'var(--d2-border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-6 py-4 flex items-center justify-between gap-3"
              style={{ backgroundColor: 'var(--d2-tile-royal-bg)', color: 'var(--d2-text-on-primary)' }}
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--d2-accent)' }}>
                  Dhana &amp; Labha Yoga Basis
                </div>
                <h3 className="d2-display text-xl font-bold text-white">
                  {placements.length || 6} Wealth Placements
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBasisModal(false)}
                className="px-3 py-1 rounded-full text-xs font-bold bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[65vh] overflow-y-auto">
              {placements.map((pl, idx) => {
                const bgTints = [
                  'var(--d2-tile-gold-bg)',
                  'var(--d2-tile-mint-bg)',
                  'var(--d2-tile-lavender-bg)',
                  'var(--d2-tile-blush-bg)',
                ]
                return (
                  <div
                    key={`${pl.planet}-${idx}`}
                    className="rounded-2xl p-3.5 text-xs space-y-1"
                    style={{ backgroundColor: bgTints[idx % bgTints.length] }}
                  >
                    <div className="font-bold" style={{ color: 'var(--d2-text-main)' }}>
                      {pl.planet} · {pl.tag}
                    </div>
                    <p style={{ color: 'var(--d2-text-secondary)' }}>{pl.detail}</p>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Full Report Modal */}
      {showFullModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Full Finance Report"
          onClick={() => setShowFullModal(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col border"
            style={{ backgroundColor: 'var(--d2-bg-card)', borderColor: 'var(--d2-border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-6 py-4 flex items-center justify-between gap-3 shrink-0"
              style={{ backgroundColor: 'var(--d2-tile-royal-bg)', color: 'var(--d2-text-on-primary)' }}
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--d2-accent)' }}>
                  {parsed.wealthStyleTitle}
                </div>
                <h3 className="d2-display text-xl font-bold text-white">
                  Full Finance &amp; Wealth Analysis
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowFullModal(false)}
                className="px-3 py-1 rounded-full text-xs font-bold bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-sm leading-relaxed" style={{ color: 'var(--d2-text-main)' }}>
              {structuredData?.report?.sections?.map((sec) => (
                <div key={sec.sectionId} className="space-y-2">
                  <h4 className="font-bold text-base">{sec.title}</h4>
                  {sec.summary && <p className="text-xs sm:text-sm" style={{ color: 'var(--d2-text-secondary)' }}>{stripMd(sec.summary)}</p>}
                  {sec.table?.map((row, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl p-3 border text-xs space-y-1"
                      style={{ backgroundColor: 'var(--d2-bg-page)', borderColor: 'var(--d2-border-subtle)' }}
                    >
                      <div className="font-bold">{row.primaryFinding}</div>
                      <div style={{ color: 'var(--d2-text-secondary)' }}>{stripMd(row.details)}</div>
                    </div>
                  ))}
                </div>
              ))}
              {!structuredData?.report && initialReading && (
                <div className="markdown-container">
                  <ReactMarkdown>{initialReading}</ReactMarkdown>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

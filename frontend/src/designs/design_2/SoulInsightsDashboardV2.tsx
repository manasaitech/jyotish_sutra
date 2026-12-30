import { useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { formatPlanetWithHindi, formatSignWithHindi } from '../../utils/hindiMapping'
import type { TabType } from '../../components/dashboard/TabNavigation'
import type { StructuredReport } from '../../types/structuredReport'
import { parseGeneralReport, type ParsedGeneralReport } from './structuredReportParser'
import ExpandableAiText from './ExpandableAiText'

interface SoulInsightsDashboardV2Props {
  tab: TabType
  displayTitle: string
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

interface DomainThemeConfig {
  eyebrow: string
  headline: string
  focusHouses: string
  icon: string
  heroBg: string
  heroBorder?: string
  heroInk: string
  subInk: string
  isDarkHero: boolean
  defaultTakeaway: string
  defaultActions: string[]
}

const DOMAIN_THEMES: Record<string, DomainThemeConfig> = {
  wounds_trauma: {
    eyebrow: 'Emotional Healing · 4th, 8th & 12th',
    headline: 'Karmic Wounds & Release',
    focusHouses: 'Mars H4 · Saturn H8 · Ketu',
    icon: 'healing',
    heroBg: 'var(--d2-tile-blush-bg)',
    heroBorder: 'var(--d2-coral-border)',
    heroInk: 'var(--d2-text-main)',
    subInk: 'var(--d2-text-secondary)',
    isDarkHero: false,
    defaultTakeaway:
      'Gentle awareness transforms ancestral patterns and emotional guardedness into grounded resilience.',
    defaultActions: [
      'Notice emotional triggers gently before reacting in close family spaces.',
      'Use calm breathwork or journaling to release stored tension.',
      'Honor forgiving boundaries while keeping daily rest consistent.',
    ],
  },
  gifts_talents: {
    eyebrow: 'Purva Punya · 5th & 9th Houses',
    headline: 'Innate Gifts & Mastery',
    focusHouses: 'Jupiter · Mercury · Lagna',
    icon: 'diamond',
    heroBg: 'var(--d2-tile-royal-bg)',
    heroInk: 'var(--d2-text-on-primary)',
    subInk: 'rgba(255,255,255,0.85)',
    isDarkHero: true,
    defaultTakeaway:
      'Past-life competencies surface naturally when creative expression aligns with disciplined craft.',
    defaultActions: [
      'Dedicate weekly creative studio hours to your sharpest natural skill.',
      'Share insights through teaching, writing, or building lasting systems.',
      'Pair bold intuition with structured execution milestones.',
    ],
  },
  soul_growth: {
    eyebrow: 'Dharma Axis · Rahu, Ketu & Atmakaraka',
    headline: 'Soul Growth & Purpose',
    focusHouses: '9th Dharma · Nodal Axis',
    icon: 'route',
    heroBg: 'var(--d2-tile-royal-bg)',
    heroInk: 'var(--d2-text-on-primary)',
    subInk: 'rgba(255,255,255,0.85)',
    isDarkHero: true,
    defaultTakeaway:
      'Your nodal evolution invites moving beyond familiar comfort zones toward purposeful service and clarity.',
    defaultActions: [
      'Spend 10 daily minutes in quiet contemplation or mantra before checking screens.',
      'Align work choices with long-term contribution rather than short-term applause.',
      'Cultivate gratitude and steady dharmic habits during transit shifts.',
    ],
  },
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

export default function SoulInsightsDashboardV2({
  tab,
  displayTitle,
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
}: SoulInsightsDashboardV2Props) {
  const cfg = DOMAIN_THEMES[tab] || {
    eyebrow: `Vedic Insight · ${displayTitle}`,
    headline: displayTitle,
    focusHouses: 'Natal Chart & Active Dasha',
    icon: 'auto_awesome',
    heroBg: 'var(--d2-tile-royal-bg)',
    heroInk: 'var(--d2-text-on-primary)',
    subInk: 'rgba(255,255,255,0.85)',
    isDarkHero: true,
    defaultTakeaway: 'Key natal planetary activations and practical next steps.',
    defaultActions: ['Review key chart findings carefully and align weekly habits.'],
  }

  const parsed = useMemo<ParsedGeneralReport | null>(() => {
    if (structuredData?.report) return parseGeneralReport(structuredData.report)
    return null
  }, [structuredData])

  const ascSign = shortSign(chartData?.metadata?.ascendant_sign || chartData?.ascendant_sign)
  const moonSign = shortSign(chartData?.metadata?.moon_sign || chartData?.moon_sign)
  const currentMaha = chartData?.current_dasha ? shortPlanet(chartData.current_dasha) : 'Sun'
  const currentAntar = chartData?.current_antardasha?.planet
    ? shortPlanet(chartData.current_antardasha.planet)
    : null
  const dashaLabel = currentAntar ? `${currentMaha}–${currentAntar}` : `${currentMaha} Dasha`

  const [selectedIdx, setSelectedIdx] = useState(0)
  const [checkedMap, setCheckedMap] = useState<Record<number, boolean>>({})
  const [copiedPlan, setCopiedPlan] = useState(false)
  const [rating, setRating] = useState(0)
  const [hoverRating, setHoverRating] = useState(0)
  const [feedbackSaved, setFeedbackSaved] = useState(false)
  const [showFullModal, setShowFullModal] = useState(false)

  const selectedFinding = parsed?.findings[selectedIdx] || parsed?.findings[0] || null
  const actionList = (parsed?.actions.length ? parsed.actions : cfg.defaultActions).slice(0, 4)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(actionList.map((a, i) => `${i + 1}. ${stripMd(a)}`).join('\n'))
    } catch {
      // ignore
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
          tab,
          user_prompt: `Initial ${displayTitle} Analysis`,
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
      {/* ROW 1: Domain Hero + 2x2 Chart Anchor Tiles */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div
          className="lg:col-span-8 rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4 border"
          style={{
            backgroundColor: cfg.heroBg,
            borderColor: cfg.heroBorder || 'transparent',
            color: cfg.heroInk,
            boxShadow: 'var(--d2-shadow-card)',
          }}
        >
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: cfg.isDarkHero ? 'var(--d2-tile-gold-bg)' : 'var(--d2-bg-card)',
                  color: cfg.isDarkHero ? 'var(--d2-text-main)' : 'var(--d2-coral-deep)',
                }}
              >
                <span className="material-symbols-outlined text-[14px]">{cfg.icon}</span>
                <span>{cfg.eyebrow}</span>
              </span>
              <span
                className="px-3 py-1 rounded-full text-[11px] font-semibold"
                style={{
                  backgroundColor: cfg.isDarkHero ? 'rgba(255,255,255,0.15)' : 'var(--d2-bg-card)',
                  color: cfg.isDarkHero ? '#FFFFFF' : 'var(--d2-text-secondary)',
                }}
              >
                {cfg.focusHouses}
              </span>
            </div>

            <h2 className="d2-display text-3xl sm:text-4xl font-bold tracking-tight" style={{ color: cfg.heroInk }}>
              {cfg.headline}
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed max-w-xl" style={{ color: cfg.subInk }}>
              <ExpandableAiText
                text={parsed?.heroTakeaway || cfg.defaultTakeaway}
                max={165}
                title={cfg.headline}
                eyebrow={displayTitle}
                badge={cfg.focusHouses}
                tone={cfg.isDarkHero ? 'on-dark' : 'crimson'}
                placements={parsed?.meta.placements}
              />
            </p>
          </div>
        </div>

        <div className="lg:col-span-4 grid grid-cols-2 gap-3">
          <div
            className="rounded-[22px] p-4 flex flex-col justify-between"
            style={{ backgroundColor: 'var(--d2-tile-gold-bg)', border: '1px solid var(--d2-accent-border)' }}
          >
            <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-tile-gold-sub)' }}>
              Ascendant
            </div>
            <div className="text-lg font-bold truncate mt-2" style={{ color: 'var(--d2-text-main)' }}>
              {ascSign}
            </div>
          </div>
          <div
            className="rounded-[22px] p-4 flex flex-col justify-between"
            style={{ backgroundColor: 'var(--d2-tile-mint-bg)', border: '1px solid var(--d2-success-border)' }}
          >
            <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-success)' }}>
              Moon Sign
            </div>
            <div className="text-lg font-bold truncate mt-2" style={{ color: 'var(--d2-text-main)' }}>
              {moonSign}
            </div>
          </div>
          <div
            className="rounded-[22px] p-4 flex flex-col justify-between"
            style={{ backgroundColor: 'var(--d2-tile-lavender-bg)', border: '1px solid var(--d2-primary-soft)' }}
          >
            <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-primary)' }}>
              Active Period
            </div>
            <div className="text-lg font-bold truncate mt-2" style={{ color: 'var(--d2-text-main)' }}>
              {dashaLabel}
            </div>
          </div>
          <button
            type="button"
            onClick={openChatbotSafely}
            className="rounded-[22px] p-4 flex flex-col justify-between text-left cursor-pointer"
            style={{ backgroundColor: 'var(--d2-tile-blush-bg)', border: '1px solid var(--d2-coral-border)' }}
          >
            <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-coral-deep)' }}>
              Interactive Guide
            </div>
            <div className="text-base font-bold mt-2" style={{ color: 'var(--d2-text-main)' }}>
              🙏 Ask AI →
            </div>
          </button>
        </div>
      </section>

      {/* Gate OR Interactive Themes + Guidance */}
      {loadingInitial || (!initialReading && !historyLoaded) ? (
        <section className="d2-card p-6 flex items-center justify-center gap-3">
          <div
            className="w-6 h-6 rounded-full border-2 border-t-transparent animate-spin"
            style={{ borderColor: 'var(--d2-primary)', borderTopColor: 'transparent' }}
          />
          <span className="text-sm font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
            {loadingInitial ? `Analyzing ${displayTitle} chart signatures…` : 'Restoring saved reading…'}
          </span>
        </section>
      ) : !initialReading ? (
        <section
          className="d2-card p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 border"
          style={{ backgroundColor: 'var(--d2-bg-ai)', borderColor: 'var(--d2-border)' }}
        >
          <div>
            <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
              Unlock Your {displayTitle} Reading
            </h3>
            <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--d2-text-secondary)' }}>
              {isFreemiumGated
                ? `Free Queries Remaining: ${Math.max(0, 3 - freeQueriesUsed)} / 3`
                : `Generate personalized ${displayTitle.toLowerCase()} discoveries and daily alignment steps.`}
            </p>
          </div>
          {isFreemiumGated && freeQueriesUsed >= 3 ? (
            <button
              type="button"
              onClick={() => onOpenPricing?.()}
              className="px-5 py-2.5 rounded-full text-xs font-bold cursor-pointer shrink-0"
              style={{ backgroundColor: 'var(--d2-primary)', color: 'var(--d2-text-on-primary)' }}
            >
              Upgrade Plan
            </button>
          ) : (
            <button
              type="button"
              onClick={onGenerate}
              className="px-5 py-2.5 rounded-full text-xs font-bold cursor-pointer shrink-0 inline-flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--d2-primary)', color: 'var(--d2-text-on-primary)' }}
            >
              <span className="material-symbols-outlined text-base">bolt</span>
              <span>Generate {displayTitle} Reading</span>
            </button>
          )}
        </section>
      ) : (
        <>
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-7 d2-card p-5 space-y-3">
              {parsed && parsed.findings.length > 0 ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
                      Key Discoveries ({parsed.findings.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {parsed.findings.map((f, idx) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSelectedIdx(idx)}
                          className="px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer transition-colors"
                          style={{
                            backgroundColor: idx === selectedIdx ? 'var(--d2-primary)' : 'var(--d2-bg-page)',
                            borderColor: idx === selectedIdx ? 'var(--d2-primary)' : 'var(--d2-border)',
                            color: idx === selectedIdx ? 'var(--d2-text-on-primary)' : 'var(--d2-text-main)',
                          }}
                        >
                          {f.title}
                        </button>
                      ))}
                    </div>
                  </div>

                  {selectedFinding && (
                    <div
                      className="rounded-2xl p-4 border space-y-2"
                      style={{ backgroundColor: 'var(--d2-bg-page)', borderColor: 'var(--d2-border-subtle)' }}
                    >
                      <div className="text-sm font-bold" style={{ color: 'var(--d2-text-main)' }}>
                        {selectedFinding.title}
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
                        <ExpandableAiText
                          text={selectedFinding.details}
                          max={240}
                          title={selectedFinding.title}
                          eyebrow={displayTitle}
                          reason={selectedFinding.reason}
                          placements={parsed?.meta.placements}
                        />
                      </p>
                      {selectedFinding.reason && (
                        <div className="text-xs font-semibold pt-1" style={{ color: 'var(--d2-primary)' }}>
                          {selectedFinding.reason}
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="markdown-container text-xs sm:text-sm leading-relaxed">
                  <ReactMarkdown>{initialReading}</ReactMarkdown>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 d2-card p-5 flex flex-col justify-between gap-3">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
                    Practical Guidance
                  </h3>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="px-3 py-1 rounded-full text-xs font-bold border cursor-pointer"
                    style={{
                      backgroundColor: 'var(--d2-tile-mint-bg)',
                      borderColor: 'var(--d2-success-border)',
                      color: 'var(--d2-success)',
                    }}
                  >
                    {copiedPlan ? 'Copied!' : 'Copy'}
                  </button>
                </div>

                <div className="space-y-2">
                  {actionList.map((act, idx) => {
                    const checked = Boolean(checkedMap[idx])
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setCheckedMap((p) => ({ ...p, [idx]: !checked }))}
                        className="w-full text-left rounded-2xl p-3 flex items-start gap-2.5 border transition-all cursor-pointer"
                        style={{
                          backgroundColor: checked ? 'var(--d2-tile-mint-bg)' : 'var(--d2-bg-page)',
                          borderColor: checked ? 'var(--d2-success-border)' : 'var(--d2-border-subtle)',
                        }}
                      >
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold"
                          style={{
                            backgroundColor: checked ? 'var(--d2-success)' : 'var(--d2-bg-card)',
                            border: checked ? 'none' : '1.5px solid var(--d2-border)',
                            color: 'var(--d2-text-on-primary)',
                          }}
                        >
                          {checked ? '✓' : ''}
                        </span>
                        <span className="text-xs font-medium" style={{ color: 'var(--d2-text-main)' }}>
                          {stripMd(act)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </section>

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
                        className="p-0.5 cursor-pointer"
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

      {showFullModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Full ${displayTitle} Report`}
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
                  {cfg.eyebrow}
                </div>
                <h3 className="d2-display text-xl font-bold text-white">
                  Full {displayTitle} Analysis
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

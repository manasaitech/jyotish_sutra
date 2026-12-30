import { useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import type { CareerSubTab } from '../../components/dashboard/CareerSubTabNavigation'
import KalaVidyaDashboard from '../../components/dashboard/KalaVidyaDashboard'
import LockedTabOverlay from '../../components/dashboard/LockedTabOverlay'
import { isCareerSubTabAllowed } from '../../config/subscriptionConfig'
import { getCurrentTier } from '../../utils/subscriptionManager'
import { formatPlanetWithHindi, formatSignWithHindi } from '../../utils/hindiMapping'
import type { StructuredReport } from '../../types/structuredReport'
import { parseCareerReport, type AstroPlacement, type ParsedCareerReport } from './structuredReportParser'
import ExpandableAiText from './ExpandableAiText'

interface CareerDashboardV2Props {
  activeSubTab: CareerSubTab
  onSubTabChange: (subTab: CareerSubTab) => void
  chartData: any
  computed?: any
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

function shortSign(sign?: string): string {
  if (!sign) return '—'
  return formatSignWithHindi(sign).split(' (')[0]
}

function shortPlanet(planet?: string): string {
  if (!planet) return '—'
  return formatPlanetWithHindi(planet).split(' (')[0]
}

function stripMd(text: string): string {
  return (text || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/^#+\s*/gm, '')
    .trim()
}

function buildFallbackParsedCareer(chartData: any, initialReading: string): ParsedCareerReport {
  const planets = chartData?.raw_positions || chartData?.planets || {}
  const houses = chartData?.houses || {}
  const h10 = houses['10'] || {}
  const h10Lord = shortPlanet(h10.lord || 'Sun')
  const h10Sign = shortSign(h10.sign || 'Leo')
  const yogas = Array.isArray(chartData?.yogas) ? chartData.yogas : []

  const bullets = (initialReading || '')
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- ') || l.startsWith('* '))
    .map((l) => stripMd(l.replace(/^[-*]\s*/, '')))
    .filter((l) => l.length > 8)

  const sun = planets.sun || {}
  const merc = planets.mercury || {}
  const jup = planets.jupiter || {}

  return {
    meta: {
      reportType: 'Career & Professional Path',
      userName: '',
      birthLine: '',
      location: null,
      dashaBadge: chartData?.current_dasha ? `${shortPlanet(chartData.current_dasha)} Dasha` : null,
      placements: [
        { planet: h10Lord, tag: '10th Lord', detail: `${h10Sign} House 10 alignment` },
        ...(sun.sign ? [{ planet: 'Sun', tag: `H${sun.house || 10}`, detail: `Sun in ${shortSign(sun.sign)}` }] : []),
        ...(merc.sign ? [{ planet: 'Mercury', tag: `H${merc.house || 10}`, detail: `Mercury in ${shortSign(merc.sign)}` }] : []),
        ...(jup.sign ? [{ planet: 'Jupiter', tag: `H${jup.house || 10}`, detail: `Jupiter in ${shortSign(jup.sign)}` }] : []),
      ],
    },
    heroTitle: `${h10Lord}-Guided Leadership`,
    heroSub: `10th House in ${h10Sign}`,
    heroTakeaway: bullets[0] || `Your 10th house in ${h10Sign} governed by ${h10Lord} points to purposeful leadership.`,
    tracks: [
      {
        id: 'track-1',
        label: 'Primary Path',
        title: `${h10Sign} Strategic & Leadership Path`,
        details: bullets[0] || `Roles involving structured decision ownership and visible leadership fit your 10th house ${h10Sign}.`,
        reason: `${h10Lord} governs House 10`,
        action: bullets[1] || `Focus on visible ownership and measurable project milestones.`,
        tags: ['Leadership', 'Ownership'],
      },
      {
        id: 'track-2',
        label: 'Secondary Stream',
        title: 'Advisory, Teaching & Domain Synthesis',
        details: bullets[2] || 'Pair core execution with structured mentorship, writing, or specialized consulting.',
        reason: 'Mercury & Jupiter axis',
        action: bullets[2] || 'Cultivate a parallel advisory or publishing channel.',
        tags: ['Advisory', 'Synthesis'],
      },
    ],
    qualitiesTitle: 'Core Strengths',
    qualitiesText: 'Leadership & Authority, Strategic Vision, Clear Communication',
    qualityTags: ['Leadership & Authority', 'Strategic Vision', 'Clear Communication'],
    timingTitle: 'Breakthrough Roadmap',
    timingText: bullets[3] || `Steady momentum builds across your active planetary period.`,
    timingReason: null,
    actions: bullets.length > 0 ? bullets.slice(0, 3) : [
      'Own visible flagship milestones cleanly',
      'Build trusted senior alliances this cycle',
      'Balance intense work sprints with regular rest',
    ],
    yogas: yogas.map((y: any) => ({
      name: y.name || 'Planetary Yoga',
      effect: y.description || y.effect || '',
      reason: 'Birth chart placement',
    })),
    disclaimer:
      'Astrological interpretations indicate tendencies and should not be considered medical, legal, or financial advice.',
  }
}

export default function CareerDashboardV2({
  activeSubTab,
  onSubTabChange,
  chartData,
  computed,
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
}: CareerDashboardV2Props) {
  const [checkedMap, setCheckedMap] = useState<Record<number, boolean>>({})
  const [copiedPlan, setCopiedPlan] = useState(false)
  const [modalContent, setModalContent] = useState<{
    eyebrow: string
    heading: string
    badgeText?: string
    bodyText?: string
    placements?: AstroPlacement[]
  } | null>(null)
  const [rating, setRating] = useState(0)
  const [hoverRating, setHoverRating] = useState(0)
  const [feedbackSaved, setFeedbackSaved] = useState(false)

  const currentTier = getCurrentTier()
  const isKalaAllowed = isCareerSubTabAllowed('kala_vidya', currentTier)

  // Live 4-card top Astro Signals (directly from chartData)
  const topSignals = useMemo(() => {
    const planets = chartData?.raw_positions || chartData?.planets || {}
    const houses = chartData?.houses || {}
    const h10 = houses['10'] || {}
    const h10LordName = (h10.lord || 'sun').toLowerCase()
    const h10LordData = planets[h10LordName] || planets.sun || {}
    const dignityRaw = h10LordData.dignity || 'Placed'
    const dignityLabel =
      dignityRaw === 'own'
        ? 'Own Sign'
        : dignityRaw.charAt(0).toUpperCase() + dignityRaw.slice(1)

    const yogaCount = Array.isArray(chartData?.yogas) ? chartData.yogas.length : 1
    const element = computed?.elements?.dominant || chartData?.computed?.elements?.dominant || 'Pitta'
    const dashaName = chartData?.current_dasha ? shortPlanet(chartData.current_dasha) : 'Active'

    return [
      {
        label: '10th House (Karma)',
        value: `${shortPlanet(h10.lord || 'Sun')} · ${shortSign(h10.sign || 'Leo')} (H10)`,
        icon: 'wb_sunny',
        bg: 'var(--d2-tile-gold-bg)',
        iconBg: 'rgba(15,23,42,0.08)',
        labelColor: 'var(--d2-tile-gold-sub)',
      },
      {
        label: '10th Lord Status',
        value: dignityLabel,
        icon: 'workspace_premium',
        bg: 'var(--d2-tile-mint-bg)',
        iconBg: 'rgba(255,255,255,0.85)',
        labelColor: 'var(--d2-success)',
      },
      {
        label: 'Career Yogas',
        value: `${yogaCount} Active`,
        icon: 'star',
        bg: 'var(--d2-tile-lavender-bg)',
        iconBg: 'rgba(255,255,255,0.85)',
        labelColor: 'var(--d2-primary)',
      },
      {
        label: 'Work Rhythm',
        value: `${element} · ${dashaName} Phase`,
        icon: 'local_fire_department',
        bg: 'var(--d2-tile-blush-bg)',
        iconBg: 'rgba(255,255,255,0.85)',
        labelColor: 'var(--d2-coral-deep)',
      },
    ]
  }, [chartData, computed])

  // Parsed Career Report (structuredData preferred, markdown fallback)
  const parsedCareer = useMemo<ParsedCareerReport | null>(() => {
    if (!initialReading && !structuredData?.report) return null
    if (structuredData?.report) return parseCareerReport(structuredData.report)
    return buildFallbackParsedCareer(chartData, initialReading)
  }, [structuredData, initialReading, chartData])

  // Derived Core Edge Summary + 3-Step Roadmap
  const { edgeFullText, roadmapSteps, checklistItems } = useMemo(() => {
    const rawQualities = parsedCareer?.qualitiesText || parsedCareer?.heroTakeaway || ''
    const rawTiming = parsedCareer?.timingText || ''
    const fullParts = [rawQualities, rawTiming].filter(Boolean)
    const fullEdgeText =
      fullParts.join('\n\n') ||
      'Your chart aligns 10th-house strategic clarity with steady execution. Pace intense sprints with consistent recovery to compound results.'

    const dashaPlanet = chartData?.current_dasha ? shortPlanet(chartData.current_dasha) : 'Current'
    const antarPlanet = chartData?.current_antardasha?.planet ? shortPlanet(chartData.current_antardasha.planet) : null
    const dashaEnd = chartData?.current_dasha_end_date || 'Mid Cycle'

    const steps = [
      {
        label: `Now · ${dashaEnd}`,
        title: antarPlanet ? `${dashaPlanet}–${antarPlanet}` : `${dashaPlanet} Dasha`,
        note: parsedCareer?.timingText || 'Build network alliances & visible deliverables',
        bg: 'var(--d2-tile-gold-bg)',
        titleColor: 'var(--d2-text-main)',
        subColor: 'var(--d2-tile-gold-sub)',
      },
      {
        label: 'Key Transition',
        title: 'Next Phase Shift',
        note: 'Step into broader initiative & strategic leadership',
        bg: 'var(--d2-tile-royal-bg)',
        titleColor: 'var(--d2-tile-royal-ink)',
        subColor: 'var(--d2-tile-royal-sub)',
      },
      {
        label: 'Long Horizon',
        title: 'Compounding Gains',
        note: 'Consolidate authority, mentoring & independent leverage',
        bg: 'var(--d2-tile-lavender-bg)',
        titleColor: 'var(--d2-text-main)',
        subColor: 'var(--d2-text-secondary)',
      },
    ]

    const trackActionSet = new Set(
      (parsedCareer?.tracks || []).map((t) => (t.action || '').toLowerCase()).filter(Boolean)
    )
    const uniqueActions = (parsedCareer?.actions || []).filter(
      (act) => !trackActionSet.has(act.toLowerCase())
    )
    const fallbackMoves = [
      'Own visible quarterly milestones with clear executive communication',
      'Build trusted senior alliances during this active phase',
      'Schedule deliberate recovery between high-intensity sprints',
    ]
    const mergedMoves = [...uniqueActions]
    for (const fb of fallbackMoves) {
      if (mergedMoves.length >= 3) break
      if (!mergedMoves.some((m) => m.toLowerCase().includes(fb.slice(0, 18).toLowerCase()))) {
        mergedMoves.push(fb)
      }
    }
    const actions = (mergedMoves.length > 0 ? mergedMoves : parsedCareer?.actions || []).slice(0, 3)

    return {
      edgeFullText: fullEdgeText,
      roadmapSteps: steps,
      checklistItems: actions,
    }
  }, [parsedCareer, chartData])

  const checkedCount = checklistItems.filter((_, i) => checkedMap[i]).length

  const handleCopyPlan = async () => {
    const text = checklistItems.map((item, i) => `${i + 1}. ${item}`).join('\n')
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // ignore clipboard restrictions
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
          tab: 'career',
          user_prompt: 'Initial Career Horoscope Analysis',
          ai_response: initialReading || '',
          rating: stars,
          user_id: userId || 'anonymous',
          session_id: sessionId || 'session',
        }),
      })
    } catch {
      // ignore network error on optional rating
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

  const openPlacementsModal = () => {
    setModalContent({
      eyebrow: 'Astrological & Scientific Basis',
      heading: `${parsedCareer?.meta.placements.length || 0} Planetary Career Factors`,
      placements: parsedCareer?.meta.placements || [],
      bodyText: parsedCareer?.disclaimer,
    })
  }

  return (
    <div className="space-y-2.5">
      {/* Top Sub-Tab Strip + Planetary Basis & Refresh Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="inline-flex items-center p-1 rounded-full border gap-0.5"
          style={{
            backgroundColor: 'var(--d2-bg-card)',
            borderColor: 'var(--d2-border)',
          }}
        >
          <button
            type="button"
            onClick={() => onSubTabChange('overview')}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer"
            style={{
              backgroundColor: activeSubTab === 'overview' ? 'var(--d2-primary)' : 'transparent',
              color: activeSubTab === 'overview' ? 'var(--d2-text-on-primary)' : 'var(--d2-text-secondary)',
            }}
          >
            Career Overview
          </button>

          <button
            type="button"
            onClick={() => onSubTabChange('kala_vidya')}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1"
            style={{
              backgroundColor: activeSubTab === 'kala_vidya' ? 'var(--d2-primary)' : 'transparent',
              color: activeSubTab === 'kala_vidya' ? 'var(--d2-text-on-primary)' : 'var(--d2-text-secondary)',
            }}
          >
            <span>64 Kalas &amp; Receptivity</span>
            {!isKalaAllowed && (
              <span
                className="material-symbols-outlined text-[13px]"
                style={{
                  color: activeSubTab === 'kala_vidya' ? 'var(--d2-accent)' : 'var(--d2-amber)',
                  fontVariationSettings: "'FILL' 1",
                }}
              >
                lock
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {parsedCareer && activeSubTab === 'overview' && (
            <button
              type="button"
              onClick={openPlacementsModal}
              className="px-3 py-1.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all"
              style={{
                backgroundColor: 'var(--d2-primary-soft)',
                borderColor: 'var(--d2-border)',
                color: 'var(--d2-primary)',
              }}
            >
              <span className="material-symbols-outlined text-sm">science</span>
              <span>{parsedCareer.meta.placements.length || 'Key'} Planetary Factors</span>
            </button>
          )}

          {initialReading && activeSubTab === 'overview' && (
            <button
              type="button"
              onClick={onGenerate}
              disabled={loadingInitial}
              className="px-3 py-1.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-all disabled:opacity-50"
              style={{
                backgroundColor: 'var(--d2-bg-card)',
                borderColor: 'var(--d2-border)',
                color: 'var(--d2-text-secondary)',
              }}
            >
              <span className="material-symbols-outlined text-sm">refresh</span>
              <span>Refresh</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-view B: 64 Kalas & Receptivity */}
      {activeSubTab === 'kala_vidya' ? (
        !isKalaAllowed ? (
          <LockedTabOverlay
            requiredTier="pro"
            tabLabel="64 Kalas & Receptivity"
            onUpgrade={() => onOpenPricing?.()}
          />
        ) : (
          <KalaVidyaDashboard chartData={chartData} />
        )
      ) : (
        <>
          {/* ROW 1: 4 Compact Color-Blocked Astro Signals */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {topSignals.map((sig) => (
              <div
                key={sig.label}
                className="rounded-[20px] px-3.5 py-3 flex items-center gap-3"
                style={{
                  backgroundColor: sig.bg,
                  boxShadow: 'var(--d2-shadow-card)',
                }}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: sig.iconBg, color: sig.labelColor }}
                >
                  <span className="material-symbols-outlined text-[18px]">{sig.icon}</span>
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold truncate" style={{ color: sig.labelColor }}>
                    {sig.label}
                  </div>
                  <div className="text-sm font-bold truncate" style={{ color: 'var(--d2-text-main)' }}>
                    {sig.value}
                  </div>
                </div>
              </div>
            ))}
          </section>

          {/* Loading or Unlock Prompt OR Full Bento Career Workspace */}
          {loadingInitial || (!initialReading && !historyLoaded) ? (
            <section className="d2-card p-6 flex items-center justify-center gap-3">
              <div
                className="w-6 h-6 rounded-full border-2 border-t-transparent animate-spin"
                style={{ borderColor: 'var(--d2-primary)', borderTopColor: 'transparent' }}
              />
              <span className="text-sm font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
                {loadingInitial
                  ? 'Analyzing 10th-house Karma & career breakthroughs…'
                  : 'Restoring your saved career report…'}
              </span>
            </section>
          ) : !parsedCareer ? (
            <section
              className="d2-card p-5 flex flex-col sm:flex-row items-center justify-between gap-4 border"
              style={{
                backgroundColor: 'var(--d2-bg-ai)',
                borderColor: 'var(--d2-border)',
              }}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--d2-tile-royal-bg)',
                    color: 'var(--d2-tile-royal-icon)',
                  }}
                >
                  <span className="material-symbols-outlined text-xl">work_outline</span>
                </div>
                <div className="min-w-0">
                  <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
                    Unlock Career &amp; Karma Path
                  </h3>
                  <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--d2-text-secondary)' }}>
                    {isFreemiumGated
                      ? `Free Queries Remaining: ${Math.max(0, 3 - freeQueriesUsed)} / 3`
                      : 'Reveal your primary & secondary career tracks, strengths, and breakthrough timing.'}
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
                    boxShadow: 'var(--d2-shadow-pill)',
                  }}
                >
                  Upgrade Plan
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onGenerate}
                  className="px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                  style={{
                    backgroundColor: 'var(--d2-primary)',
                    color: 'var(--d2-text-on-primary)',
                    boxShadow: 'var(--d2-shadow-pill)',
                  }}
                >
                  <span className="material-symbols-outlined text-base">bolt</span>
                  <span>Generate Career Prediction</span>
                </button>
              )}
            </section>
          ) : (
            <>
              {/* ROW 2: Primary & Secondary Career Paths */}
              {parsedCareer.tracks.length > 0 && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
                  {parsedCareer.tracks.slice(0, 2).map((track, idx) => {
                    const isPrimary = idx === 0
                    return (
                      <div
                        key={track.id}
                        className={`${isPrimary ? 'lg:col-span-7' : 'lg:col-span-5'} rounded-[22px] p-4 relative overflow-hidden flex flex-col justify-between gap-3 border`}
                        style={{
                          backgroundColor: isPrimary ? 'var(--d2-tile-royal-bg)' : 'var(--d2-tile-lavender-bg)',
                          borderColor: isPrimary ? 'transparent' : 'var(--d2-border)',
                          color: isPrimary ? 'var(--d2-tile-royal-ink)' : 'var(--d2-text-main)',
                          boxShadow: 'var(--d2-shadow-card)',
                        }}
                      >
                        {isPrimary && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full opacity-25 blur-3xl"
                            style={{ backgroundColor: 'var(--d2-primary)' }}
                          />
                        )}

                        <div className="relative z-10 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider"
                              style={{
                                backgroundColor: isPrimary ? 'var(--d2-accent)' : 'var(--d2-bg-card)',
                                color: isPrimary ? 'var(--d2-text-main)' : 'var(--d2-primary)',
                              }}
                            >
                              <span className="material-symbols-outlined text-[13px]">
                                {isPrimary ? 'work' : 'hub'}
                              </span>
                              <span>{isPrimary ? 'Primary Path' : 'Secondary Stream'}</span>
                            </span>

                            <button
                              type="button"
                              onClick={() =>
                                setModalContent({
                                  eyebrow: isPrimary ? 'Primary Career Path' : 'Secondary Career Stream',
                                  heading: track.title,
                                  badgeText: track.reason || undefined,
                                  bodyText: track.details,
                                })
                              }
                              className="px-3 py-0.5 rounded-full text-xs font-semibold cursor-pointer transition-all"
                              style={{
                                backgroundColor: isPrimary ? 'rgba(255,255,255,0.16)' : 'var(--d2-bg-card)',
                                color: isPrimary ? 'var(--d2-tile-royal-ink)' : 'var(--d2-primary)',
                              }}
                            >
                              Details
                            </button>
                          </div>

                          <h2 className="d2-display text-xl sm:text-2xl font-bold leading-snug">
                            {track.title}
                          </h2>
                        </div>

                        <div
                          className="relative z-10 rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 border"
                          style={{
                            backgroundColor: isPrimary ? 'rgba(255,255,255,0.1)' : 'var(--d2-bg-card)',
                            borderColor: isPrimary ? 'rgba(255,255,255,0.12)' : 'var(--d2-border-subtle)',
                          }}
                        >
                          <span
                            className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: isPrimary ? 'var(--d2-accent)' : 'var(--d2-tile-blush-bg)',
                              color: isPrimary ? 'var(--d2-text-main)' : 'var(--d2-coral-deep)',
                            }}
                          >
                            <span className="material-symbols-outlined text-[15px]">
                              {isPrimary ? 'arrow_forward' : 'edit'}
                            </span>
                          </span>
                          <p
                            className="text-xs font-medium leading-snug"
                            style={{
                              color: isPrimary ? 'rgba(255,255,255,0.95)' : 'var(--d2-text-secondary)',
                            }}
                          >
                            <ExpandableAiText
                              text={track.action || track.details}
                              fullMarkdown={track.details}
                              max={95}
                              title={track.title}
                              eyebrow={track.label}
                              badge={parsedCareer.meta.dashaBadge || undefined}
                              reason={track.reason}
                              placements={parsedCareer.meta.placements}
                              tone={isPrimary ? 'on-dark' : 'crimson'}
                            />
                          </p>
                        </div>
                      </div>
                    )
                  })}
                </section>
              )}

              {/* ROW 3: Core Edge & Timing (7 cols) + Next Moves Checklist (5 cols) */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
                {/* Left 7 Cols */}
                <div className="lg:col-span-7 d2-card p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="d2-display text-lg font-bold" style={{ color: 'var(--d2-text-main)' }}>
                      Core Edge &amp; Timing
                    </h3>
                    <span
                      className="px-2.5 py-0.5 rounded-full text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--d2-primary-soft)',
                        color: 'var(--d2-primary)',
                      }}
                    >
                      {parsedCareer.meta.dashaBadge || 'Jupiter + Mercury'}
                    </span>
                  </div>

                  {/* Concise Description + Read more link */}
                  <div
                    className="rounded-2xl border px-3.5 py-3 text-xs sm:text-sm leading-relaxed"
                    style={{
                      backgroundColor: 'var(--d2-bg-subtle)',
                      borderColor: 'var(--d2-border-subtle)',
                      color: 'var(--d2-text-main)',
                    }}
                  >
                    <ExpandableAiText
                      text={edgeFullText}
                      fullMarkdown={edgeFullText}
                      max={155}
                      title={parsedCareer.qualitiesTitle || 'Core Edge & Strengths'}
                      eyebrow="Core Edge & Planetary Timing"
                      badge={parsedCareer.meta.dashaBadge || undefined}
                      placements={parsedCareer.meta.placements}
                    />
                  </div>

                  {/* 3-Step Visual Breakthrough Roadmap */}
                  <div
                    className="rounded-2xl border p-3"
                    style={{
                      backgroundColor: 'var(--d2-bg-page)',
                      borderColor: 'var(--d2-border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span
                        className="text-xs font-bold inline-flex items-center gap-1.5"
                        style={{ color: 'var(--d2-text-main)' }}
                      >
                        <span className="material-symbols-outlined text-[15px]" style={{ color: 'var(--d2-primary)' }}>
                          schedule
                        </span>
                        <span>Breakthrough Roadmap</span>
                      </span>
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--d2-text-secondary)' }}>
                        Timeline Arc
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {roadmapSteps.map((step) => (
                        <div
                          key={step.title}
                          className="rounded-2xl px-3 py-2"
                          style={{ backgroundColor: step.bg }}
                        >
                          <div className="text-[10px] font-bold uppercase truncate" style={{ color: step.subColor }}>
                            {step.label}
                          </div>
                          <div className="text-xs font-bold mt-0.5 truncate" style={{ color: step.titleColor }}>
                            {step.title}
                          </div>
                          <div className="text-[11px] mt-0.5 leading-tight" style={{ color: step.subColor }}>
                            <ExpandableAiText
                              text={step.note}
                              max={52}
                              title={step.title}
                              eyebrow="Breakthrough Roadmap"
                              tone={step.titleColor === 'var(--d2-tile-royal-ink)' ? 'on-dark' : 'default'}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right 5 Cols: Interactive Next Moves Checklist */}
                <div className="lg:col-span-5 d2-card p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <h3 className="d2-display text-lg font-bold" style={{ color: 'var(--d2-text-main)' }}>
                        Next Moves
                      </h3>
                      <span
                        className="px-2.5 py-0.5 rounded-full text-xs font-bold"
                        style={{
                          backgroundColor: 'var(--d2-success-bg)',
                          color: 'var(--d2-success)',
                        }}
                      >
                        {checkedCount} / {checklistItems.length} Done
                      </span>
                    </div>

                    <div className="space-y-2">
                      {checklistItems.map((action, idx) => {
                        const checked = Boolean(checkedMap[idx])
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setCheckedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
                            }
                            className="w-full text-left px-3 py-2 rounded-2xl border-2 transition-all flex items-start gap-2.5 cursor-pointer"
                            style={{
                              backgroundColor: checked ? 'var(--d2-success-bg)' : 'var(--d2-bg-page)',
                              borderColor: checked ? 'var(--d2-success-border)' : 'var(--d2-border-subtle)',
                            }}
                          >
                            <span
                              className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 border-2"
                              style={{
                                backgroundColor: checked ? 'var(--d2-success)' : 'var(--d2-bg-card)',
                                borderColor: checked ? 'var(--d2-success)' : 'var(--d2-border)',
                                color: 'var(--d2-text-on-primary)',
                              }}
                            >
                              {checked && <span className="material-symbols-outlined text-[12px]">check</span>}
                            </span>
                            <span
                              className={`text-xs font-medium leading-snug ${checked ? 'line-through' : ''}`}
                              style={{ color: checked ? 'var(--d2-success)' : 'var(--d2-text-main)' }}
                            >
                              {action}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div
                    className="pt-2.5 border-t flex items-center justify-between gap-2"
                    style={{ borderColor: 'var(--d2-border-subtle)' }}
                  >
                    <button
                      type="button"
                      onClick={handleCopyPlan}
                      className="flex-1 py-2 px-3 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                      style={{
                        backgroundColor: 'var(--d2-success-bg)',
                        color: 'var(--d2-success)',
                      }}
                    >
                      <span className="material-symbols-outlined text-sm">
                        {copiedPlan ? 'check' : 'content_copy'}
                      </span>
                      <span>{copiedPlan ? 'Copied Career Plan!' : 'Copy Career Plan'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={openChatbotSafely}
                      className="py-2 px-3.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-all"
                      style={{
                        backgroundColor: 'var(--d2-tile-royal-bg)',
                        color: 'var(--d2-tile-royal-ink)',
                      }}
                    >
                      <span>🙏 Ask AI</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* ROW 4: Compact Career Footer */}
              <section className="d2-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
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
                    Vedic tendencies only · not financial advice
                  </span>
                  <button
                    type="button"
                    onClick={openPlacementsModal}
                    className="px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border"
                    style={{
                      backgroundColor: 'var(--d2-primary-soft)',
                      borderColor: 'var(--d2-border)',
                      color: 'var(--d2-primary)',
                    }}
                  >
                    <span className="material-symbols-outlined text-sm">planet</span>
                    <span>Show {parsedCareer.meta.placements.length || 'Key'} Placements</span>
                  </button>
                </div>
              </section>
            </>
          )}
        </>
      )}

      {/* Detail / Planetary Factors Modal */}
      {modalContent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)', backdropFilter: 'blur(6px)' }}
          onClick={() => setModalContent(null)}
        >
          <div
            role="dialog"
            aria-label={modalContent.heading}
            className="w-full max-w-xl max-h-[82vh] flex flex-col rounded-[28px] overflow-hidden border shadow-2xl"
            style={{
              backgroundColor: 'var(--d2-bg-card)',
              borderColor: 'var(--d2-border)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-6 py-4 flex items-center justify-between gap-3 shrink-0"
              style={{
                backgroundColor: 'var(--d2-tile-royal-bg)',
                color: 'var(--d2-tile-royal-ink)',
              }}
            >
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--d2-accent)' }}>
                  {modalContent.eyebrow}
                </span>
                <h3 className="d2-display text-2xl font-bold text-white mt-0.5">
                  {modalContent.heading}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalContent(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer text-white"
                style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto d2-scroll-thin">
              {modalContent.badgeText && (
                <div
                  className="rounded-2xl px-4 py-2.5 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--d2-tile-gold-bg)',
                    color: 'var(--d2-text-main)',
                  }}
                >
                  {modalContent.badgeText}
                </div>
              )}

              {modalContent.placements && modalContent.placements.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {modalContent.placements.map((pl, i) => (
                    <div
                      key={`${pl.planet}-${i}`}
                      className="rounded-2xl p-3 border text-xs"
                      style={{
                        backgroundColor: i % 2 === 0 ? 'var(--d2-bg-subtle)' : 'var(--d2-bg-page)',
                        borderColor: 'var(--d2-border)',
                        color: 'var(--d2-text-main)',
                      }}
                    >
                      <span className="font-bold" style={{ color: 'var(--d2-primary)' }}>
                        {pl.planet} ({pl.tag}):
                      </span>{' '}
                      <span>{pl.detail}</span>
                    </div>
                  ))}
                </div>
              )}

              {modalContent.bodyText && (
                <div className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--d2-text-main)' }}>
                  <ReactMarkdown>{modalContent.bodyText}</ReactMarkdown>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

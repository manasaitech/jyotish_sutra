import { useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { getPrakriti } from '../../components/dashboard/SummaryCards'
import { formatPlanetWithHindi, formatSignWithHindi } from '../../utils/hindiMapping'
import type { StructuredReport } from '../../types/structuredReport'
import { parseHealthReport, type AstroPlacement, type ParsedHealthReport } from './structuredReportParser'
import ExpandableAiText from './ExpandableAiText'

interface HealthDashboardV2Props {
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

const SIGN_LORDS: Record<string, string> = {
  Aries: 'Mars',
  Taurus: 'Venus',
  Gemini: 'Mercury',
  Cancer: 'Moon',
  Leo: 'Sun',
  Virgo: 'Mercury',
  Libra: 'Venus',
  Scorpio: 'Mars',
  Sagittarius: 'Jupiter',
  Capricorn: 'Saturn',
  Aquarius: 'Saturn',
  Pisces: 'Jupiter',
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

function buildFallbackParsedHealth(
  chartData: any,
  dominantDosha: string,
  dashaLabel: string,
  initialReading: string
): ParsedHealthReport {
  const cleanBullets = initialReading
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- ') || l.startsWith('* '))
    .map((l) => stripMd(l.slice(2)))

  const planets = chartData?.raw_positions || chartData?.planets || {}
  const placements: AstroPlacement[] = Object.entries(planets)
    .slice(0, 5)
    .map(([name, data]: [string, any]) => ({
      planet: shortPlanet(name),
      tag: `${shortSign(data?.sign)} · H${data?.house ?? '?'}`,
      detail: data?.dignity ? `Dignity: ${data.dignity}` : 'Nakshatra health influence',
    }))

  return {
    meta: {
      reportType: 'Health & Prakriti',
      userName: '',
      birthLine: '',
      location: null,
      dashaBadge: dashaLabel,
      placements,
    },
    constitutionTitle: `${dominantDosha} Constitution`,
    constitutionSub: 'Non-diagnostic Vedic wellness outlook',
    heroTakeaway:
      cleanBullets[0] ||
      `${dominantDosha}-led constitutional rhythm shaped by your Ascendant and 6th-house balance.`,
    strengthsText: cleanBullets[1] || 'Steady vitality and resilient recovery through balanced routines.',
    strengthTags: ['Balanced Immunity', 'Routine Recovery', 'Pranic Flow'],
    vulnerabilityText:
      cleanBullets[2] || 'Pace daily stress and heat exposure during intense dasha transits.',
    vulnerabilityTags: ['Stress Load', 'Digestive Fire', 'Sleep Rhythm'],
    vulnerabilityTrigger: `${dashaLabel}: keep hydration, sleep & gentle breathing steady.`,
    dashaWindowTitle: dashaLabel,
    dashaWindowDetails: 'Ideal window for restorative habits, breathwork, and preventive check-ins.',
    actions:
      cleanBullets.length > 0
        ? cleanBullets.slice(0, 4)
        : [
            'Follow a constitutional meal schedule with fresh, whole foods.',
            'Practice 10 minutes of calming pranayama and evening screen-free wind-down.',
            'Engage in moderate daily movement like brisk walking or swimming.',
            'Schedule routine preventive health checks and stay consistently hydrated.',
          ],
    disclaimer:
      'Vedic wellness outlook only — not medical advice. Consult a qualified physician for medical care.',
  }
}

export default function HealthDashboardV2({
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
}: HealthDashboardV2Props) {
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({})
  const [copied, setCopied] = useState(false)
  const [rating, setRating] = useState(0)
  const [hoverRating, setHoverRating] = useState(0)
  const [feedbackSaved, setFeedbackSaved] = useState(false)
  const [showFactorsModal, setShowFactorsModal] = useState(false)
  const [showFullModal, setShowFullModal] = useState(false)

  const prakriti = useMemo(() => getPrakriti(computed, chartData), [computed, chartData])
  const pittaPct = Number(prakriti?.pitta ?? 34)
  const vataPct = Number(prakriti?.vata ?? 33)
  const kaphaPct = Number(prakriti?.kapha ?? 33)
  const dominantDoshaName = String(prakriti?.dominant_dosha || 'Pitta')

  const doshaSlices = useMemo(() => {
    const circumference = 289.03
    const list = [
      {
        key: 'Pitta',
        pct: pittaPct,
        sub: 'Sharp Agni',
        color: 'var(--d2-accent)',
      },
      {
        key: 'Vata',
        pct: vataPct,
        sub: 'Active Mind',
        color: 'var(--d2-primary-soft)',
      },
      {
        key: 'Kapha',
        pct: kaphaPct,
        sub: 'Endurance',
        color: 'var(--d2-success-border)',
      },
    ].sort((a, b) => b.pct - a.pct)

    let acc = 0
    return list.map((s) => {
      const len = (Math.max(0, s.pct) / 100) * circumference
      const item = {
        ...s,
        dashArray: `${len.toFixed(1)} ${circumference}`,
        dashOffset: `-${acc.toFixed(1)}`,
      }
      acc += len
      return item
    })
  }, [pittaPct, vataPct, kaphaPct])

  const ascSign =
    chartData?.metadata?.ascendant_sign || chartData?.ascendant_sign || 'Aries'
  const houses = chartData?.houses || {}
  const planets = chartData?.raw_positions || chartData?.planets || {}

  const h1LordRaw = houses['1']?.lord || SIGN_LORDS[ascSign] || 'Mars'
  const h6Sign = houses['6']?.sign
  const h6LordRaw = houses['6']?.lord || (h6Sign ? SIGN_LORDS[h6Sign] : undefined) || h1LordRaw
  const h1Lord = shortPlanet(h1LordRaw)
  const h6Lord = shortPlanet(h6LordRaw)

  const currentMaha = chartData?.current_dasha ? shortPlanet(chartData.current_dasha) : 'Sun'
  const currentAntar = chartData?.current_antardasha?.planet
    ? shortPlanet(chartData.current_antardasha.planet)
    : null
  const dashaLabel = currentAntar ? `${currentMaha}–${currentAntar}` : `${currentMaha} Dasha`
  const dashaUntil = chartData?.current_dasha_end_date
    ? `Until ${chartData.current_dasha_end_date}`
    : 'Active Phase'

  const weakPlanetInfo = useMemo(() => {
    const compWeak = computed?.remedy_data?.weak_planets?.[0]
    if (compWeak?.display_name || compWeak?.planet) {
      return {
        name: compWeak.display_name || shortPlanet(compWeak.planet),
        sub: compWeak.status || 'Needs Balance',
      }
    }
    const entries = Object.entries(planets) as Array<[string, any]>
    const debilitated = entries.find(([, d]) =>
      String(d?.dignity || '').toLowerCase().includes('debilitat')
    )
    if (debilitated) {
      const [name, data] = debilitated
      return {
        name: shortPlanet(name),
        sub: `${shortSign(data?.sign)} · H${data?.house ?? '?'}`,
      }
    }
    return { name: 'Balanced', sub: 'No Severe Affliction' }
  }, [computed, planets])

  const parsed = useMemo<ParsedHealthReport>(() => {
    if (structuredData?.report) {
      return parseHealthReport(structuredData.report)
    }
    return buildFallbackParsedHealth(chartData, dominantDoshaName, dashaLabel, initialReading)
  }, [structuredData, chartData, dominantDoshaName, dashaLabel, initialReading])

  const placements: AstroPlacement[] = useMemo(() => {
    if (parsed.meta.placements.length > 0) return parsed.meta.placements
    return Object.entries(planets)
      .slice(0, 6)
      .map(([name, data]: [string, any]) => ({
        planet: shortPlanet(name),
        tag: `${shortSign(data?.sign)} · H${data?.house ?? '?'}`,
        detail: data?.dignity ? `Dignity: ${data.dignity}` : 'Constitutional planetary influence',
      }))
  }, [parsed.meta.placements, planets])

  const strengthHeadline = useMemo(() => {
    if (parsed.strengthTags.length > 0) return parsed.strengthTags[0]
    return 'Vitality & Immunity'
  }, [parsed.strengthTags])

  const sensitivityHeadline = useMemo(() => {
    if (parsed.vulnerabilityTags.length > 0) return parsed.vulnerabilityTags[0]
    return `${dominantDoshaName} Balance & Stress`
  }, [parsed.vulnerabilityTags, dominantDoshaName])

  const routineItems = useMemo(() => {
    const palettes = [
      { bg: 'var(--d2-tile-mint-bg)', ink: 'var(--d2-success)', icon: 'spa' },
      { bg: 'var(--d2-tile-lavender-bg)', ink: 'var(--d2-primary)', icon: 'air' },
      { bg: 'var(--d2-tile-gold-bg)', ink: 'var(--d2-tile-gold-sub)', icon: 'waves' },
      { bg: 'var(--d2-tile-blush-bg)', ink: 'var(--d2-coral-deep)', icon: 'palette' },
    ]
    const titles = [
      `${dominantDoshaName}-Balancing Diet`,
      'Daily Calming Ritual',
      'Balanced Movement',
      'Self-Care & Review',
    ]

    const baseActions =
      parsed.actions.length > 0
        ? parsed.actions
        : [
            `Favor cooling, fresh whole foods aligned with ${dominantDoshaName} balance.`,
            'Practice gentle pranayama and unwind from screens before sleep.',
            'Keep moderate daily movement to support circulation without fatigue.',
            'Maintain hydration and regular preventive check-ins.',
          ]

    return baseActions.slice(0, 4).map((text, idx) => {
      const pal = palettes[idx % palettes.length]
      const clean = stripMd(text)
      const [explicitTitle, rest] = clean.split(/:\s+/, 2)
      return {
        id: `hr-${idx}`,
        title:
          rest && explicitTitle.length <= 28
            ? explicitTitle
            : titles[idx % titles.length],
        fullText: clean,
        icon: pal.icon,
        tint: pal.bg,
        ink: pal.ink,
      }
    })
  }, [parsed.actions, dominantDoshaName])

  const completedCount = routineItems.filter((item) => checkedIds[item.id]).length

  const handleCopyRoutine = async () => {
    const text = routineItems.map((r, i) => `${i + 1}. ${r.title}: ${r.fullText}`).join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const handleRate = async (stars: number) => {
    setRating(stars)
    try {
      await fetch(`${apiBaseUrl}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birth_details: birthData || null,
          tab: 'health',
          user_prompt: 'Initial Health & Prakriti Horoscope Analysis',
          ai_response: initialReading || '',
          rating: stars,
          user_id: userId || 'anonymous',
          session_id: sessionId || 'session',
        }),
      })
    } catch {
      // Optional rating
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

  const dominantSlice = doshaSlices[0]

  return (
    <div className="space-y-4">
      {/* ROW 1: Deep Sapphire Blue Prakriti Donut Hero + 2x2 Astro Metric Tiles */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left 8 Cols: Tridosha Donut Hero */}
        <div
          className="lg:col-span-8 rounded-3xl p-5 sm:p-6 relative overflow-hidden flex flex-col justify-center"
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

          <div className="relative z-10 flex flex-col sm:flex-row items-center gap-5 sm:gap-6">
            {/* Tridosha Donut Ring */}
            <div className="relative w-36 h-36 sm:w-40 sm:h-40 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="13"
                />
                {doshaSlices.map((slice) => (
                  <circle
                    key={slice.key}
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    stroke={slice.color}
                    strokeWidth="13"
                    strokeDasharray={slice.dashArray}
                    strokeDashoffset={slice.dashOffset}
                    strokeLinecap="butt"
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span
                  className="text-2xl font-extrabold leading-none"
                  style={{ color: 'var(--d2-accent)' }}
                >
                  {Math.round(dominantSlice?.pct ?? pittaPct)}%
                </span>
                <span className="text-[11px] font-semibold text-white/85 mt-1">
                  {dominantSlice?.key || dominantDoshaName}
                </span>
              </div>
            </div>

            {/* Constitution Headline + 3 Dosha Ratio Pills */}
            <div className="flex-1 w-full text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-2.5">
                <span
                  className="px-3 py-1 rounded-full text-[11px] font-bold"
                  style={{
                    backgroundColor: 'var(--d2-success-bg)',
                    color: 'var(--d2-success)',
                  }}
                >
                  Prakriti Outlook
                </span>
                <span className="px-3 py-1 rounded-full bg-white/12 text-white/85 text-[11px] font-medium">
                  Non-diagnostic Vedic wellness
                </span>
              </div>

              <h2 className="d2-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                {parsed.constitutionTitle}
              </h2>

              <div className="mt-4 grid grid-cols-3 gap-2.5">
                {doshaSlices.map((slice) => (
                  <div
                    key={slice.key}
                    className="rounded-2xl bg-white/10 border border-white/12 px-3 py-2.5 text-left"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-white/80 font-medium">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span>{slice.key}</span>
                    </div>
                    <div className="text-sm font-bold text-white mt-0.5 tabular-nums">
                      {slice.pct.toFixed(1)}%
                    </div>
                    <div className="text-[10px] font-medium truncate text-white/80">
                      {slice.sub}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 Cols: 2x2 Color-Blocked Health Metric Tiles */}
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
              <span className="material-symbols-outlined text-[18px]">bolt</span>
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-tile-gold-sub)' }}>
                1st Lord
              </div>
              <div className="text-xl font-bold leading-tight truncate" style={{ color: 'var(--d2-text-main)' }}>
                {h1Lord}
              </div>
              <div className="text-[11px] font-medium" style={{ color: 'var(--d2-tile-gold-sub)' }}>
                Vitality Lord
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
              className="w-9 h-9 rounded-xl bg-white/80 flex items-center justify-center"
              style={{ color: 'var(--d2-success)' }}
            >
              <span className="material-symbols-outlined text-[18px]">verified_user</span>
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-success)' }}>
                6th Lord
              </div>
              <div className="text-xl font-bold leading-tight truncate" style={{ color: 'var(--d2-text-main)' }}>
                {h6Lord}
              </div>
              <div className="text-[11px] font-medium" style={{ color: 'var(--d2-success)' }}>
                Immunity Lord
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
              className="w-9 h-9 rounded-xl bg-white/80 flex items-center justify-center"
              style={{ color: 'var(--d2-coral-deep)' }}
            >
              <span className="material-symbols-outlined text-[18px]">local_fire_department</span>
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-coral-deep)' }}>
                Cycle Trigger
              </div>
              <div className="text-lg sm:text-xl font-bold leading-tight truncate" style={{ color: 'var(--d2-text-main)' }}>
                {dashaLabel}
              </div>
              <div className="text-[11px] font-medium truncate" style={{ color: 'var(--d2-coral-deep)' }}>
                {dashaUntil}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowFactorsModal(true)}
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
                <span className="material-symbols-outlined text-[18px]">warning</span>
              </div>
              <span
                className="material-symbols-outlined text-[16px]"
                style={{ color: 'var(--d2-primary)' }}
              >
                arrow_outward
              </span>
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-text-secondary)' }}>
                Focus Planet
              </div>
              <div className="text-xl font-bold leading-tight truncate" style={{ color: 'var(--d2-text-main)' }}>
                {weakPlanetInfo.name}
              </div>
              <div className="text-[11px] font-bold truncate" style={{ color: 'var(--d2-primary)' }}>
                {placements.length || 5} Placements →
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* Reading State Gate OR Rows 2-4 */}
      {loadingInitial || (!initialReading && !historyLoaded) ? (
        <section className="d2-card p-6 flex items-center justify-center gap-3">
          <div
            className="w-6 h-6 rounded-full border-2 border-t-transparent animate-spin"
            style={{ borderColor: 'var(--d2-primary)', borderTopColor: 'transparent' }}
          />
          <span className="text-sm font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
            {loadingInitial
              ? 'Consulting Vedic Ephemeris for your Prakriti & Health profile…'
              : 'Restoring your saved health reading…'}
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
              <span className="material-symbols-outlined text-xl">health_and_safety</span>
            </div>
            <div className="min-w-0">
              <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
                Unlock Detailed Health &amp; Prakriti Analysis
              </h3>
              <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--d2-text-secondary)' }}>
                {isFreemiumGated
                  ? `Free Queries Remaining: ${Math.max(0, 3 - freeQueriesUsed)} / 3`
                  : 'Generate your protective strengths, bodily sensitivities, and daily Ayurvedic wellness checklist.'}
              </p>
            </div>
          </div>

          {isFreemiumGated && freeQueriesUsed >= 3 ? (
            <button
              type="button"
              onClick={() => onOpenPricing?.()}
              className="px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold cursor-pointer shrink-0 transition-all hover:opacity-95"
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
              className="px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold cursor-pointer shrink-0 inline-flex items-center gap-1.5 transition-all hover:opacity-95"
              style={{
                backgroundColor: 'var(--d2-primary)',
                color: 'var(--d2-text-on-primary)',
              }}
            >
              <span className="material-symbols-outlined text-base">bolt</span>
              <span>Generate Health Reading</span>
            </button>
          )}
        </section>
      ) : (
        <>
          {/* ROW 2: Protective Strengths (Mint) vs. Sensitivities to Watch (Blush Pink) */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            {/* Strengths Card */}
            <div
              className="rounded-3xl p-5 flex flex-col justify-between gap-4"
              style={{
                backgroundColor: 'var(--d2-tile-mint-bg)',
                border: '1px solid var(--d2-success-border)',
              }}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span
                    className="px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--d2-bg-card)',
                      color: 'var(--d2-success)',
                    }}
                  >
                    Protective Strengths
                  </span>
                  <span
                    className="w-9 h-9 rounded-xl bg-white/85 flex items-center justify-center shrink-0"
                    style={{ color: 'var(--d2-success)' }}
                  >
                    <span className="material-symbols-outlined text-[18px]">health_and_safety</span>
                  </span>
                </div>

                <h3
                  className="d2-display text-2xl font-bold"
                  style={{ color: 'var(--d2-text-main)' }}
                >
                  {strengthHeadline}
                </h3>

                <div className="flex flex-wrap gap-2 mt-3">
                  {parsed.strengthTags.slice(0, 4).map((tag) => (
                    <span
                      key={tag}
                      className="px-3 py-1 rounded-full text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--d2-bg-card)',
                        color: 'var(--d2-text-main)',
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div
                className="rounded-2xl px-4 py-3 flex items-start gap-2.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--d2-bg-card)',
                  color: 'var(--d2-success)',
                }}
              >
                <span className="material-symbols-outlined text-[17px] shrink-0 mt-0.5">
                  schedule
                </span>
                <span>
                  <ExpandableAiText
                    prefix={`${parsed.dashaWindowTitle}: `}
                    text={parsed.dashaWindowDetails || parsed.strengthsText}
                    max={105}
                    title={parsed.dashaWindowTitle}
                    eyebrow="Protective Health Factors"
                    tone="mint"
                    placements={parsed.meta.placements}
                  />
                </span>
              </div>
            </div>

            {/* Sensitivities Card */}
            <div
              className="rounded-3xl p-5 flex flex-col justify-between gap-4"
              style={{
                backgroundColor: 'var(--d2-tile-blush-bg)',
                border: '1px solid var(--d2-coral-border)',
              }}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span
                    className="px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--d2-bg-card)',
                      color: 'var(--d2-coral-deep)',
                    }}
                  >
                    Sensitivities to Watch
                  </span>
                  <span
                    className="w-9 h-9 rounded-xl bg-white/85 flex items-center justify-center shrink-0"
                    style={{ color: 'var(--d2-coral-deep)' }}
                  >
                    <span className="material-symbols-outlined text-[18px]">thermostat</span>
                  </span>
                </div>

                <h3
                  className="d2-display text-2xl font-bold"
                  style={{ color: 'var(--d2-text-main)' }}
                >
                  {sensitivityHeadline}
                </h3>

                <div className="flex flex-wrap gap-2 mt-3">
                  {parsed.vulnerabilityTags.slice(0, 4).map((tag) => (
                    <span
                      key={tag}
                      className="px-3 py-1 rounded-full text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--d2-bg-card)',
                        color: 'var(--d2-text-main)',
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div
                className="rounded-2xl px-4 py-3 flex items-start gap-2.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--d2-bg-card)',
                  color: 'var(--d2-coral-deep)',
                }}
              >
                <span className="material-symbols-outlined text-[17px] shrink-0 mt-0.5">
                  water_drop
                </span>
                <span>
                  <ExpandableAiText
                    text={parsed.vulnerabilityTrigger || parsed.vulnerabilityText}
                    max={110}
                    title={sensitivityHeadline}
                    eyebrow="Health Sensitivities to Watch"
                    tone="crimson"
                    placements={parsed.meta.placements}
                    fullMarkdown={parsed.vulnerabilityText || parsed.vulnerabilityTrigger}
                  />
                </span>
              </div>
            </div>
          </section>

          {/* ROW 3: Interactive 2x2 Daily Wellness Routine */}
          <section className="d2-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h3
                  className="d2-display text-xl font-bold"
                  style={{ color: 'var(--d2-text-main)' }}
                >
                  Daily Wellness Routine
                </h3>
                <span
                  className="px-2.5 py-1 rounded-full text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--d2-success-bg)',
                    color: 'var(--d2-success)',
                  }}
                >
                  {completedCount} / {routineItems.length} Done
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyRoutine}
                  className="px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border transition-colors"
                  style={{
                    backgroundColor: 'var(--d2-tile-mint-bg)',
                    borderColor: 'var(--d2-success-border)',
                    color: 'var(--d2-success)',
                  }}
                >
                  <span className="material-symbols-outlined text-sm">content_copy</span>
                  <span>{copied ? 'Copied!' : 'Copy Routine'}</span>
                </button>

                <button
                  type="button"
                  onClick={openChatbotSafely}
                  className="px-4 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-95"
                  style={{
                    backgroundColor: 'var(--d2-primary)',
                    color: 'var(--d2-text-on-primary)',
                  }}
                >
                  <span>🙏 Ask AI</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {routineItems.map((item) => {
                const checked = Boolean(checkedIds[item.id])
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setCheckedIds((prev) => ({ ...prev, [item.id]: !checked }))
                    }
                    className="text-left rounded-2xl p-4 flex items-start gap-3.5 border-2 transition-all cursor-pointer"
                    style={{
                      backgroundColor: checked ? 'var(--d2-tile-mint-bg)' : 'var(--d2-bg-page)',
                      borderColor: checked ? 'var(--d2-success-border)' : 'var(--d2-border-subtle)',
                    }}
                  >
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: checked ? 'var(--d2-success)' : item.tint,
                        color: checked ? 'var(--d2-text-on-primary)' : item.ink,
                      }}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {checked ? 'check' : item.icon}
                      </span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-xs font-bold ${checked ? 'line-through' : ''}`}
                        style={{
                          color: checked ? 'var(--d2-success)' : 'var(--d2-text-main)',
                        }}
                      >
                        {item.title}
                      </div>
                      <p
                        className="text-xs mt-0.5 leading-snug"
                        style={{ color: 'var(--d2-text-secondary)' }}
                      >
                        <ExpandableAiText
                          text={item.fullText}
                          max={90}
                          title={item.title}
                          eyebrow="Daily Wellness Routine"
                          tone="mint"
                          placements={parsed.meta.placements}
                        />
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>

          {/* ROW 4: Compact Health Footer */}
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
                Vedic wellness outlook only · not medical advice
              </span>
              <button
                type="button"
                onClick={() => setShowFullModal(true)}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border"
                style={{
                  backgroundColor: 'var(--d2-bg-page)',
                  borderColor: 'var(--d2-border)',
                  color: 'var(--d2-text-main)',
                }}
              >
                <span>Full Report</span>
              </button>
              <button
                type="button"
                onClick={onGenerate}
                disabled={loadingInitial}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer border disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--d2-bg-page)',
                  borderColor: 'var(--d2-border)',
                  color: 'var(--d2-text-secondary)',
                }}
              >
                <span className="material-symbols-outlined text-sm">refresh</span>
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => setShowFactorsModal(true)}
                className="px-4 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: 'var(--d2-tile-lavender-bg)',
                  color: 'var(--d2-primary)',
                  border: '1px solid var(--d2-primary-soft)',
                }}
              >
                <span className="material-symbols-outlined text-sm">science</span>
                <span>{placements.length || 5} Planetary Factors</span>
              </button>
            </div>
          </section>
        </>
      )}

      {/* Modal 1: Planetary Factors / Placements */}
      {showFactorsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Key Health Planetary Placements"
          onClick={() => setShowFactorsModal(false)}
        >
          <div
            className="w-full max-w-xl rounded-3xl overflow-hidden shadow-2xl border"
            style={{
              backgroundColor: 'var(--d2-bg-card)',
              borderColor: 'var(--d2-border)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-6 py-4 flex items-center justify-between gap-3"
              style={{
                backgroundColor: 'var(--d2-tile-royal-bg)',
                color: 'var(--d2-text-on-primary)',
              }}
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--d2-accent)' }}>
                  Vedic Wellness Basis
                </div>
                <h3 className="d2-display text-xl font-bold text-white">
                  {placements.length || 5} Key Health Placements
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowFactorsModal(false)}
                className="px-3 py-1 rounded-full text-xs font-bold bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[65vh] overflow-y-auto">
              {placements.map((pl, idx) => {
                const bgTints = [
                  'var(--d2-tile-gold-bg)',
                  'var(--d2-tile-blush-bg)',
                  'var(--d2-tile-mint-bg)',
                  'var(--d2-tile-lavender-bg)',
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

      {/* Modal 2: Full Narrative Report */}
      {showFullModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Full Health and Prakriti Report"
          onClick={() => setShowFullModal(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col border"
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
                color: 'var(--d2-text-on-primary)',
              }}
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--d2-accent)' }}>
                  {parsed.constitutionTitle}
                </div>
                <h3 className="d2-display text-xl font-bold text-white">
                  Full Health &amp; Prakriti Analysis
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
              {parsed.heroTakeaway && (
                <div
                  className="rounded-2xl p-4 font-medium text-xs sm:text-sm"
                  style={{
                    backgroundColor: 'var(--d2-tile-lavender-bg)',
                    border: '1px solid var(--d2-primary-soft)',
                  }}
                >
                  {parsed.heroTakeaway}
                </div>
              )}
              {structuredData?.report?.sections?.map((sec) => (
                <div key={sec.sectionId} className="space-y-2">
                  <h4 className="font-bold text-base">{sec.title}</h4>
                  {sec.summary && <p className="text-xs sm:text-sm" style={{ color: 'var(--d2-text-secondary)' }}>{stripMd(sec.summary)}</p>}
                  {sec.table?.map((row, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl p-3 border text-xs space-y-1"
                      style={{
                        backgroundColor: 'var(--d2-bg-page)',
                        borderColor: 'var(--d2-border-subtle)',
                      }}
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

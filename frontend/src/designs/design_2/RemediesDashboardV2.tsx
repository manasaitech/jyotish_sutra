import { useEffect, useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  CHANTING_INSTRUCTIONS,
  PLANET_REMEDIES_DATABASE,
  type PlanetRemedyData,
} from '../../components/dashboard/RemediesDashboard'
import { getCurrentDashaFromChart } from '../../utils/dashaCalculator'
import type { StructuredReport } from '../../types/structuredReport'
import { parseRemediesReport, type ParsedRemediesReport } from './structuredReportParser'
import ExpandableAiText from './ExpandableAiText'

interface RemediesDashboardV2Props {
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

const NAVAGRAHA_ORDER: Array<{ key: string; sub: string }> = [
  { key: 'sun', sub: 'Vitality' },
  { key: 'moon', sub: 'Peace' },
  { key: 'mars', sub: 'Courage' },
  { key: 'mercury', sub: 'Intellect' },
  { key: 'jupiter', sub: 'Wisdom' },
  { key: 'venus', sub: 'Harmony' },
  { key: 'saturn', sub: 'Endurance' },
  { key: 'rahu', sub: 'Clarity' },
  { key: 'ketu', sub: 'Intuition' },
]

function stripMd(text: string): string {
  return (text || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/^#+\s*/gm, '')
    .trim()
}

function buildFallbackParsedRemedies(
  initialReading: string,
  activeDashaName: string,
  weakName: string
): ParsedRemediesReport {
  const bullets = initialReading
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- ') || l.startsWith('* '))
    .map((l) => stripMd(l.slice(2)))

  return {
    meta: {
      reportType: 'Remedies & Mitigations',
      userName: '',
      birthLine: '',
      location: null,
      dashaBadge: `${activeDashaName} Mahadasha`,
      placements: [],
    },
    heroTitle: 'Balanced Planetary Remedies',
    heroSub: 'Sattvic Mantras, Lifestyle & Daana',
    heroTakeaway:
      bullets[0] ||
      `Tailored remedies supporting ${activeDashaName} Mahadasha and ${weakName} balance.`,
    mantra: {
      title: '1 · Daily Anchor Mantra',
      details: bullets[0] || `Consistent morning Beej mantra repetition strengthens ${activeDashaName} clarity.`,
      action: 'Chant 11 or 108 times cleanly after bath',
      reason: `${activeDashaName} Dasha Alignment`,
    },
    lifestyle: {
      title: '2 · Lifestyle & Routine',
      details: bullets[1] || `Balance ${weakName} through calm evening walks, hydration, and clutter-free rest.`,
      action: 'Keep daily wind-down routine consistent',
      reason: `${weakName} Balance`,
    },
    charity: {
      title: '3 · Weekly Daana & Seva',
      details: bullets[2] || `Offer sattvic food or quiet charity on the planet’s dedicated weekday.`,
      action: 'Practice selfless weekly giving',
      reason: 'Karmic Harmonization',
    },
    extraActions: [],
    disclaimer: 'Traditional Vedic spiritual practices — complementary to practical decisions.',
  }
}

export default function RemediesDashboardV2({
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
}: RemediesDashboardV2Props) {
  const activeDashaRaw = getCurrentDashaFromChart(chartData, birthData)
  const activeDashaKey = PLANET_REMEDIES_DATABASE[activeDashaRaw] ? activeDashaRaw : 'sun'
  const activeDashaData = PLANET_REMEDIES_DATABASE[activeDashaKey]

  const weakInfo = useMemo(() => {
    const compWeak: Array<{ planet?: string; display_name?: string }> =
      computed?.remedy_data?.weak_planets || []
    if (compWeak.length > 0) {
      const keys = compWeak
        .map((w) => String(w.planet || w.display_name || '').toLowerCase())
        .filter((k) => Boolean(PLANET_REMEDIES_DATABASE[k]))
      const firstKey = keys[0] || 'venus'
      return {
        keys: keys.length > 0 ? keys : [firstKey],
        count: compWeak.length,
        primaryKey: firstKey,
        primaryLabel: compWeak[0].display_name || PLANET_REMEDIES_DATABASE[firstKey].name,
      }
    }

    const planets = chartData?.raw_positions || chartData?.planets || {}
    const flagged: string[] = []
    Object.entries(planets).forEach(([name, data]: [string, any]) => {
      const k = name.toLowerCase()
      const dig = String(data?.dignity || '').toLowerCase()
      const house = Number(data?.house ?? 0)
      if (
        PLANET_REMEDIES_DATABASE[k] &&
        (dig.includes('debilitat') || dig.includes('enemy') || house === 6 || house === 8 || house === 12)
      ) {
        flagged.push(k)
      }
    })
    const primaryKey = flagged[0] || (activeDashaKey === 'venus' ? 'saturn' : 'venus')
    return {
      keys: flagged.length > 0 ? flagged : [primaryKey],
      count: flagged.length || 1,
      primaryKey,
      primaryLabel: PLANET_REMEDIES_DATABASE[primaryKey].name,
    }
  }, [computed, chartData, activeDashaKey])

  const [selectedKey, setSelectedKey] = useState<string>(activeDashaKey)
  const [malaCount, setMalaCount] = useState<number>(0)
  const [copiedMantra, setCopiedMantra] = useState(false)
  const [showGuideModal, setShowGuideModal] = useState(false)
  const [showFullModal, setShowFullModal] = useState(false)
  const [rating, setRating] = useState(0)
  const [hoverRating, setHoverRating] = useState(0)
  const [feedbackSaved, setFeedbackSaved] = useState(false)

  useEffect(() => {
    setSelectedKey(activeDashaKey)
    setMalaCount(0)
  }, [activeDashaKey])

  const selectedPlanet: PlanetRemedyData =
    PLANET_REMEDIES_DATABASE[selectedKey] || activeDashaData
  const selectedInstructions = CHANTING_INSTRUCTIONS[selectedKey] || CHANTING_INSTRUCTIONS[activeDashaKey]

  const parsedSynthesis = useMemo<ParsedRemediesReport>(() => {
    if (structuredData?.report) {
      return parseRemediesReport(structuredData.report)
    }
    return buildFallbackParsedRemedies(
      initialReading,
      activeDashaData.name,
      weakInfo.primaryLabel
    )
  }, [structuredData, initialReading, activeDashaData.name, weakInfo.primaryLabel])

  const handleSelectPlanet = (key: string) => {
    setSelectedKey(key)
    setMalaCount(0)
  }

  const handleCopyMantra = async () => {
    try {
      await navigator.clipboard.writeText(selectedPlanet.beejMantra)
    } catch {
      // ignore clipboard errors
    }
    setCopiedMantra(true)
    setTimeout(() => setCopiedMantra(false), 1800)
  }

  const handleRate = async (stars: number) => {
    setRating(stars)
    try {
      await fetch(`${apiBaseUrl}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birth_details: birthData || null,
          tab: 'remedies',
          user_prompt: 'Initial Remedies & Mitigations Analysis',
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

  const idleTilePalettes = [
    { bg: 'var(--d2-tile-gold-bg)', ink: 'var(--d2-tile-gold-sub)' },
    { bg: 'var(--d2-tile-lavender-bg)', ink: 'var(--d2-primary)' },
    { bg: 'var(--d2-tile-blush-bg)', ink: 'var(--d2-coral-deep)' },
    { bg: 'var(--d2-tile-mint-bg)', ink: 'var(--d2-success)' },
  ]

  const isSelectedActiveDasha = selectedKey === activeDashaKey
  const isSelectedWeak = weakInfo.keys.includes(selectedKey)

  return (
    <div className="space-y-4">
      {/* ROW 1: 4 Color-Blocked Top Remedy Summary Tiles */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => handleSelectPlanet(activeDashaKey)}
          className="rounded-[22px] p-4 flex items-center gap-3 text-left cursor-pointer transition-transform hover:-translate-y-0.5"
          style={{
            backgroundColor: 'var(--d2-tile-gold-bg)',
            border: '1px solid var(--d2-accent-border)',
          }}
        >
          <div
            className="w-10 h-10 rounded-xl bg-white/75 flex items-center justify-center shrink-0"
            style={{ color: 'var(--d2-tile-gold-icon)' }}
          >
            <span className="material-symbols-outlined text-[20px]">{activeDashaData.icon}</span>
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-tile-gold-sub)' }}>
              Active Dasha
            </div>
            <div className="text-sm sm:text-base font-bold truncate" style={{ color: 'var(--d2-text-main)' }}>
              {activeDashaData.name} ({activeDashaData.sanskrit.split(' ')[0]})
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleSelectPlanet(weakInfo.primaryKey)}
          className="rounded-[22px] p-4 flex items-center gap-3 text-left cursor-pointer transition-transform hover:-translate-y-0.5"
          style={{
            backgroundColor: 'var(--d2-tile-blush-bg)',
            border: '1px solid var(--d2-coral-border)',
          }}
        >
          <div
            className="w-10 h-10 rounded-xl bg-white/80 flex items-center justify-center shrink-0"
            style={{ color: 'var(--d2-coral-deep)' }}
          >
            <span className="material-symbols-outlined text-[20px]">warning</span>
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-coral-deep)' }}>
              Care Needed ({weakInfo.count})
            </div>
            <div className="text-sm sm:text-base font-bold truncate" style={{ color: 'var(--d2-text-main)' }}>
              Primary: {weakInfo.primaryLabel}
            </div>
          </div>
        </button>

        <div
          className="rounded-[22px] p-4 flex items-center gap-3"
          style={{
            backgroundColor: 'var(--d2-tile-lavender-bg)',
            border: '1px solid var(--d2-primary-soft)',
          }}
        >
          <div
            className="w-10 h-10 rounded-xl bg-white/85 flex items-center justify-center shrink-0"
            style={{ color: 'var(--d2-primary)' }}
          >
            <span className="material-symbols-outlined text-[20px]">diamond</span>
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-text-secondary)' }}>
              Recommended Gem
            </div>
            <div className="text-sm sm:text-base font-bold truncate" style={{ color: 'var(--d2-text-main)' }}>
              {selectedPlanet.gemstone}
            </div>
          </div>
        </div>

        <div
          className="rounded-[22px] p-4 flex items-center gap-3"
          style={{
            backgroundColor: 'var(--d2-tile-mint-bg)',
            border: '1px solid var(--d2-success-border)',
          }}
        >
          <div
            className="w-10 h-10 rounded-xl bg-white/85 flex items-center justify-center shrink-0"
            style={{ color: 'var(--d2-success)' }}
          >
            <span className="material-symbols-outlined text-[20px]">event_available</span>
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-success)' }}>
              Fasting Day (Vrata)
            </div>
            <div className="text-sm sm:text-base font-bold truncate" style={{ color: 'var(--d2-text-main)' }}>
              {selectedPlanet.fastingDay}
            </div>
          </div>
        </div>
      </section>

      {/* ROW 2: Unified 9-Planet Navagraha Explorer Dock */}
      <section className="d2-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="d2-display text-lg font-bold" style={{ color: 'var(--d2-text-main)' }}>
              Navagraha Remedies Explorer
            </h2>
            <span
              className="px-2.5 py-0.5 rounded-full text-[11px] font-bold"
              style={{
                backgroundColor: 'var(--d2-primary-soft)',
                color: 'var(--d2-primary)',
              }}
            >
              Exact Planetary Mantras
            </span>
          </div>
          <span className="text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
            Tap any planet to switch mantra, gem &amp; daana
          </span>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
          {NAVAGRAHA_ORDER.map((item, idx) => {
            const data = PLANET_REMEDIES_DATABASE[item.key]
            const active = item.key === selectedKey
            const isDasha = item.key === activeDashaKey
            const isWeak = weakInfo.keys.includes(item.key)
            const pal = idleTilePalettes[idx % idleTilePalettes.length]

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelectPlanet(item.key)}
                className="relative px-2 py-2.5 rounded-2xl flex flex-col items-center text-center gap-1 border-2 transition-all cursor-pointer hover:-translate-y-0.5"
                style={{
                  backgroundColor: active ? 'var(--d2-tile-royal-bg)' : 'var(--d2-bg-page)',
                  borderColor: active ? 'var(--d2-tile-royal-bg)' : 'var(--d2-border-subtle)',
                  color: active ? 'var(--d2-text-on-primary)' : 'var(--d2-text-main)',
                  boxShadow: active ? 'var(--d2-shadow-card)' : 'none',
                }}
              >
                {isDasha && (
                  <span
                    className="w-2 h-2 rounded-full absolute top-1.5 right-1.5"
                    title="Active Mahadasha"
                    style={{ backgroundColor: active ? 'var(--d2-accent)' : 'var(--d2-primary)' }}
                  />
                )}
                {!isDasha && isWeak && (
                  <span
                    className="w-2 h-2 rounded-full absolute top-1.5 right-1.5"
                    title="Care Needed"
                    style={{ backgroundColor: 'var(--d2-coral)' }}
                  />
                )}

                <span
                  className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: active ? 'var(--d2-accent)' : pal.bg,
                    color: active ? 'var(--d2-text-main)' : pal.ink,
                  }}
                >
                  <span className="material-symbols-outlined text-[17px]">{data.icon}</span>
                </span>
                <span className="text-xs font-bold leading-tight">{data.name}</span>
                <span
                  className="text-[10px] font-medium leading-tight"
                  style={{
                    color: active ? 'var(--d2-primary-soft)' : 'var(--d2-text-secondary)',
                  }}
                >
                  {isDasha ? 'Dasha' : isWeak ? 'Care' : item.sub}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* ROW 3: Deep Sapphire Mantra Studio + 3 Practice Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left 7 Cols: Deep Sapphire Mantra & Interactive Mala Counter */}
        <div
          className="lg:col-span-7 rounded-3xl p-5 sm:p-6 relative overflow-hidden flex flex-col justify-between gap-5"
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

          <div className="relative z-10">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider"
                  style={{
                    backgroundColor: 'var(--d2-tile-gold-bg)',
                    color: 'var(--d2-text-main)',
                  }}
                >
                  {isSelectedActiveDasha
                    ? 'Active Dasha'
                    : isSelectedWeak
                      ? 'Care Needed'
                      : 'Vedic Upaya'}
                </span>
                <span className="px-3 py-1 rounded-full bg-white/15 text-white text-[11px] font-semibold">
                  {selectedPlanet.jaapCount}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowGuideModal(true)}
                className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-sm">menu_book</span>
                <span>Guide</span>
              </button>
            </div>

            <h3 className="d2-display text-3xl font-bold text-white">
              {selectedPlanet.name} · {selectedPlanet.sanskrit}
            </h3>

            {/* Authentic Beej Mantra Box */}
            <div className="mt-4 rounded-2xl bg-white/12 border border-white/15 p-4">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--d2-accent)' }}
                >
                  Authentic Beej Mantra
                </span>
                <button
                  type="button"
                  onClick={handleCopyMantra}
                  className="text-[11px] font-semibold text-white/85 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-xs">content_copy</span>
                  <span>{copiedMantra ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-base sm:text-lg font-bold text-white leading-snug">
                “{selectedPlanet.beejMantra}”
              </p>
              <p className="text-xs italic text-white/75 mt-2">
                “{selectedPlanet.vedicMantra}”
              </p>
            </div>
          </div>

          {/* Interactive Tap-to-Chant Mala Bar */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-black/25 px-4 py-3">
            <div>
              <div className="text-[11px] text-white/75 font-medium">Daily Japam Counter</div>
              <div className="text-sm font-bold" style={{ color: 'var(--d2-accent)' }}>
                {malaCount} / 108 chants
                {malaCount === 108 ? ' 🙏 Complete!' : ''}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMalaCount(0)}
                className="px-3 py-1.5 rounded-full bg-white/12 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setMalaCount((c) => (c >= 108 ? 0 : c + 1))}
                className="px-4 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: 'var(--d2-tile-gold-bg)',
                  color: 'var(--d2-text-main)',
                }}
              >
                <span className="material-symbols-outlined text-sm">auto_awesome</span>
                <span>Tap Chant +1</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: 3 Color-Blocked Practice Cards */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          <div
            className="rounded-[22px] p-4 flex items-start gap-3.5"
            style={{
              backgroundColor: 'var(--d2-tile-gold-bg)',
              border: '1px solid var(--d2-accent-border)',
            }}
          >
            <span
              className="w-10 h-10 rounded-xl bg-white/75 flex items-center justify-center shrink-0"
              style={{ color: 'var(--d2-tile-gold-icon)' }}
            >
              <span className="material-symbols-outlined text-[20px]">diamond</span>
            </span>
            <div>
              <div
                className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--d2-tile-gold-sub)' }}
              >
                Gemstone &amp; Metal
              </div>
              <div className="text-base font-bold mt-0.5" style={{ color: 'var(--d2-text-main)' }}>
                {selectedPlanet.gemstone}
              </div>
              <div className="text-xs font-medium mt-0.5" style={{ color: 'var(--d2-tile-gold-sub)' }}>
                Alt: {selectedPlanet.altGemstone} · {selectedPlanet.metal} ({selectedPlanet.finger})
              </div>
            </div>
          </div>

          <div
            className="rounded-[22px] p-4 flex items-start gap-3.5"
            style={{
              backgroundColor: 'var(--d2-tile-mint-bg)',
              border: '1px solid var(--d2-success-border)',
            }}
          >
            <span
              className="w-10 h-10 rounded-xl bg-white/85 flex items-center justify-center shrink-0"
              style={{ color: 'var(--d2-success)' }}
            >
              <span className="material-symbols-outlined text-[20px]">volunteer_activism</span>
            </span>
            <div>
              <div
                className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--d2-success)' }}
              >
                Charity (Daana)
              </div>
              <div className="text-sm font-bold mt-0.5" style={{ color: 'var(--d2-text-main)' }}>
                {selectedPlanet.charityItems}
              </div>
              <div className="text-xs font-medium mt-0.5" style={{ color: 'var(--d2-success)' }}>
                Best Day: {selectedPlanet.charityDay}
              </div>
            </div>
          </div>

          <div
            className="rounded-[22px] p-4 flex items-start gap-3.5 flex-1"
            style={{
              backgroundColor: 'var(--d2-tile-lavender-bg)',
              border: '1px solid var(--d2-primary-soft)',
            }}
          >
            <span
              className="w-10 h-10 rounded-xl bg-white/85 flex items-center justify-center shrink-0"
              style={{ color: 'var(--d2-primary)' }}
            >
              <span className="material-symbols-outlined text-[20px]">temple_hindu</span>
            </span>
            <div>
              <div
                className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--d2-primary)' }}
              >
                Deity Worship &amp; Vrata
              </div>
              <div className="text-sm font-bold mt-0.5" style={{ color: 'var(--d2-text-main)' }}>
                {selectedPlanet.deity} — {selectedPlanet.practice}
              </div>
              <div className="text-xs font-medium mt-0.5" style={{ color: 'var(--d2-text-secondary)' }}>
                Fasting: {selectedPlanet.fastingDay}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ROW 4: Personalized Remedies Synthesis */}
      <section className="d2-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--d2-primary-soft)',
                color: 'var(--d2-primary)',
              }}
            >
              <span className="material-symbols-outlined text-[20px]">auto_fix_high</span>
            </span>
            <div>
              <h3 className="d2-display text-lg font-bold" style={{ color: 'var(--d2-text-main)' }}>
                Personalized Remedies Synthesis
              </h3>
              <p className="text-xs" style={{ color: 'var(--d2-text-secondary)' }}>
                Tailored for {activeDashaData.name} Mahadasha &amp; {weakInfo.primaryLabel} balance
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {loadingInitial || (!initialReading && !historyLoaded) ? (
              <span className="text-xs font-medium inline-flex items-center gap-2" style={{ color: 'var(--d2-text-secondary)' }}>
                <span
                  className="w-4 h-4 rounded-full border-2 border-t-transparent animate-spin"
                  style={{ borderColor: 'var(--d2-primary)', borderTopColor: 'transparent' }}
                />
                <span>{loadingInitial ? 'Synthesizing remedies…' : 'Restoring plan…'}</span>
              </span>
            ) : !initialReading ? (
              isFreemiumGated && freeQueriesUsed >= 3 ? (
                <button
                  type="button"
                  onClick={() => onOpenPricing?.()}
                  className="px-5 py-2.5 rounded-full text-xs font-bold cursor-pointer"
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
                  className="px-5 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95"
                  style={{
                    backgroundColor: 'var(--d2-primary)',
                    color: 'var(--d2-text-on-primary)',
                  }}
                >
                  <span className="material-symbols-outlined text-sm">bolt</span>
                  <span>Generate Remedies Plan</span>
                </button>
              )
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setShowFullModal(true)}
                  className="px-3.5 py-2 rounded-full text-xs font-bold border cursor-pointer"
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
                  className="px-3.5 py-2 rounded-full text-xs font-semibold border cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--d2-bg-page)',
                    borderColor: 'var(--d2-border)',
                    color: 'var(--d2-text-secondary)',
                  }}
                >
                  <span className="material-symbols-outlined text-sm">refresh</span>
                  <span>Refresh</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={openChatbotSafely}
              className="px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border"
              style={{
                backgroundColor: 'var(--d2-tile-mint-bg)',
                borderColor: 'var(--d2-success-border)',
                color: 'var(--d2-success)',
              }}
            >
              <span>🙏 Ask AI</span>
            </button>
          </div>
        </div>

        {/* 3-Pillar Personalized Remedies Output */}
        {initialReading && !loadingInitial && (
          <>
            <div
              className="pt-4 border-t grid grid-cols-1 md:grid-cols-3 gap-3"
              style={{ borderColor: 'var(--d2-border-subtle)' }}
            >
              <div
                className="rounded-2xl p-4 space-y-1"
                style={{
                  backgroundColor: 'var(--d2-tile-gold-bg)',
                  border: '1px solid var(--d2-accent-border)',
                }}
              >
                <div
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--d2-tile-gold-sub)' }}
                >
                  {parsedSynthesis.mantra.title}
                </div>
                <div className="text-xs font-bold" style={{ color: 'var(--d2-text-main)' }}>
                  {parsedSynthesis.mantra.action || 'Morning Beej Mantra Sadhana'}
                </div>
                <p className="text-[11px] leading-snug" style={{ color: 'var(--d2-tile-gold-sub)' }}>
                  <ExpandableAiText
                    text={parsedSynthesis.mantra.details}
                    max={140}
                    title={parsedSynthesis.mantra.action || 'Morning Beej Mantra Sadhana'}
                    eyebrow={parsedSynthesis.mantra.title}
                    reason={parsedSynthesis.mantra.reason}
                    placements={parsedSynthesis.meta.placements}
                  />
                </p>
              </div>

              <div
                className="rounded-2xl p-4 space-y-1"
                style={{
                  backgroundColor: 'var(--d2-tile-blush-bg)',
                  border: '1px solid var(--d2-coral-border)',
                }}
              >
                <div
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--d2-coral-deep)' }}
                >
                  {parsedSynthesis.lifestyle.title}
                </div>
                <div className="text-xs font-bold" style={{ color: 'var(--d2-text-main)' }}>
                  {parsedSynthesis.lifestyle.action || 'Daily Sattvic Routine'}
                </div>
                <p className="text-[11px] leading-snug" style={{ color: 'var(--d2-coral-deep)' }}>
                  <ExpandableAiText
                    text={parsedSynthesis.lifestyle.details}
                    max={140}
                    title={parsedSynthesis.lifestyle.action || 'Daily Sattvic Routine'}
                    eyebrow={parsedSynthesis.lifestyle.title}
                    reason={parsedSynthesis.lifestyle.reason}
                    tone="crimson"
                    placements={parsedSynthesis.meta.placements}
                  />
                </p>
              </div>

              <div
                className="rounded-2xl p-4 space-y-1"
                style={{
                  backgroundColor: 'var(--d2-tile-mint-bg)',
                  border: '1px solid var(--d2-success-border)',
                }}
              >
                <div
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--d2-success)' }}
                >
                  {parsedSynthesis.charity.title}
                </div>
                <div className="text-xs font-bold" style={{ color: 'var(--d2-text-main)' }}>
                  {parsedSynthesis.charity.action || 'Weekly Mindful Charity'}
                </div>
                <p className="text-[11px] leading-snug" style={{ color: 'var(--d2-success)' }}>
                  <ExpandableAiText
                    text={parsedSynthesis.charity.details}
                    max={140}
                    title={parsedSynthesis.charity.action || 'Weekly Mindful Charity'}
                    eyebrow={parsedSynthesis.charity.title}
                    reason={parsedSynthesis.charity.reason}
                    tone="mint"
                    placements={parsedSynthesis.meta.placements}
                  />
                </p>
              </div>
            </div>

            <div
              className="pt-2 border-t flex flex-wrap items-center justify-between gap-2"
              style={{ borderColor: 'var(--d2-border-subtle)' }}
            >
              <div className="flex items-center gap-2">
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
              <span className="text-[11px]" style={{ color: 'var(--d2-text-secondary)' }}>
                {parsedSynthesis.disclaimer}
              </span>
            </div>
          </>
        )}
      </section>

      {/* Modal 1: Chanting Guide & Instructions */}
      {showGuideModal && selectedInstructions && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Mantra Chanting Guide"
          onClick={() => setShowGuideModal(false)}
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
                  Simple Mantra Practice
                </div>
                <h3 className="d2-display text-xl font-bold text-white">
                  {selectedPlanet.name} Chanting Guide
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-3 py-1 rounded-full text-xs font-bold bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs max-h-[65vh] overflow-y-auto">
              <div className="rounded-2xl p-3.5" style={{ backgroundColor: 'var(--d2-tile-lavender-bg)' }}>
                <div className="font-bold mb-0.5" style={{ color: 'var(--d2-primary)' }}>
                  When &amp; Best Time
                </div>
                <p style={{ color: 'var(--d2-text-main)' }}>
                  {selectedInstructions.whenToChant} {selectedInstructions.bestTime}
                </p>
              </div>
              <div className="rounded-2xl p-3.5" style={{ backgroundColor: 'var(--d2-tile-mint-bg)' }}>
                <div className="font-bold mb-0.5" style={{ color: 'var(--d2-success)' }}>
                  Repetition &amp; Direction
                </div>
                <p style={{ color: 'var(--d2-text-main)' }}>
                  {selectedInstructions.howManyTimes} {selectedInstructions.directionPractice}
                </p>
              </div>
              <div className="rounded-2xl p-3.5" style={{ backgroundColor: 'var(--d2-tile-gold-bg)' }}>
                <div className="font-bold mb-0.5" style={{ color: 'var(--d2-tile-gold-sub)' }}>
                  Posture &amp; Consistency
                </div>
                <p style={{ color: 'var(--d2-text-main)' }}>
                  {selectedInstructions.howToSit} {selectedInstructions.durationFrequency}
                </p>
              </div>
              <div className="rounded-2xl p-3.5" style={{ backgroundColor: 'var(--d2-tile-blush-bg)' }}>
                <div className="font-bold mb-0.5" style={{ color: 'var(--d2-coral-deep)' }}>
                  Precautions
                </div>
                <p style={{ color: 'var(--d2-text-main)' }}>{selectedInstructions.precautions}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Full Personalized Remedies Report */}
      {showFullModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Full Remedies Report"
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
                  {parsedSynthesis.heroSub}
                </div>
                <h3 className="d2-display text-xl font-bold text-white">
                  Full Vedic Remedies Plan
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

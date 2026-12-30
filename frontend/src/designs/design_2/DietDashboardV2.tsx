import { useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { getPrakriti } from '../../components/dashboard/SummaryCards'
import { formatPlanetWithHindi, formatSignWithHindi } from '../../utils/hindiMapping'
import type { StructuredReport } from '../../types/structuredReport'
import {
  parseFoodReport,
  type AstroPlacement,
  type FoodCategory,
  type ParsedFoodReport,
} from './structuredReportParser'
import ExpandableAiText from './ExpandableAiText'

interface DietDashboardV2Props {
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

function buildFallbackParsedFood(
  chartData: any,
  dominantDosha: string,
  dashaLabel: string,
  initialReading: string
): ParsedFoodReport {
  const planets = chartData?.raw_positions || chartData?.planets || {}
  const placements: AstroPlacement[] = Object.entries(planets)
    .slice(0, 6)
    .map(([name, data]: [string, any]) => ({
      planet: shortPlanet(name),
      tag: `${shortSign(data?.sign)} · H${data?.house ?? '?'}`,
      detail: data?.dignity ? `Dignity: ${data.dignity}` : 'Constitutional nutrition factor',
    }))

  const doshaLower = dominantDosha.toLowerCase()
  const isPitta = doshaLower.includes('pitta')
  const isVata = doshaLower.includes('vata')

  const doshaGoal = isPitta
    ? 'Cool & Calm Inner Fire'
    : isVata
      ? 'Warm & Ground Nervous Rhythm'
      : 'Light & Energize Digestion'

  const heroTakeaway =
    initialReading
      .split(/\n+/)
      .map((l) => stripMd(l))
      .find((l) => l.length > 32 && !l.startsWith('Ascendant') && !l.startsWith('Moon Sign')) ||
    (isPitta
      ? 'Favor cool, slightly sweet, hydrating foods—cucumber, melons, light dairy, and moderate grains—to steady midday Agni.'
      : isVata
        ? 'Favor warm, grounding, cooked foods with gentle healthy fats, root vegetables, and soothing spices.'
        : 'Favor light, warm, lightly spiced foods with crisp greens, barley, and invigorating herbal teas.')

  return {
    meta: {
      reportType: 'Diet & Ayurvedic Nutrition',
      userName: '',
      birthLine: '',
      location: null,
      dashaBadge: dashaLabel,
      placements,
    },
    primaryDosha: `${dominantDosha}-Dominant`,
    doshaGoal,
    heroTakeaway,
    favorFoods: [
      { id: 'f-1', name: 'Cucumber', category: 'Produce', note: 'Hydrating balance' },
      { id: 'f-2', name: 'Melons', category: 'Produce', note: 'Cooling fruit' },
      { id: 'f-3', name: 'Leafy Greens', category: 'Produce', note: 'Daily greens' },
      { id: 'f-4', name: 'Barley', category: 'Grains', note: 'Steady energy' },
      { id: 'f-5', name: 'Quinoa', category: 'Grains', note: 'Light grain' },
      { id: 'f-6', name: 'Light Dairy', category: 'Dairy', note: 'Gentle nourishment' },
      { id: 'f-7', name: 'Turmeric', category: 'Spices', note: 'Digestive support' },
      { id: 'f-8', name: 'Coriander', category: 'Spices', note: 'Cooling spice' },
      { id: 'f-9', name: 'Fennel', category: 'Spices', note: 'Calms digestion' },
    ],
    categories: ['All', 'Produce', 'Grains', 'Dairy', 'Spices'],
    limitFoods: [
      { id: 'l-1', name: 'Chili', reason: 'Aggravates heat' },
      { id: 'l-2', name: 'Fried Snacks', reason: 'Heavy oils strain Agni' },
      { id: 'l-3', name: 'Strong Coffee', reason: 'Spikes stress & acidity' },
      { id: 'l-4', name: 'Hot & Oily', reason: 'Overheats digestion' },
    ],
    limitIntro: 'Minimize heating and heavy triggers.',
    whyLimitText: `${dashaLabel} intensifies metabolic heat—cut fried snacks, chilies & late coffee.`,
    eatingHeaderBadge: 'Agni Rhythm',
    eatingWindows: [
      {
        id: 'breakfast',
        label: 'Light Breakfast',
        time: '7:00 – 9:00 AM',
        agni: 'Gentle Start',
        tone: 'success',
        guidance: 'Ease digestion awake with hydrating, naturally sweet foods before midday heat rises.',
        sampleMeal: 'Fresh melon bowl with soaked almonds and warm fennel tea.',
      },
      {
        id: 'lunch',
        label: 'Peak Agni Lunch',
        time: '12:00 – 2:30 PM',
        agni: 'Peak Strength',
        tone: 'amber',
        guidance: 'Solar midday peak boosts digestive fire. Make lunch your most nourishing meal.',
        sampleMeal: 'Barley bowl with sautéed cucumber and mild turmeric seasoning.',
      },
      {
        id: 'dinner',
        label: 'Early Dinner',
        time: 'BEFORE 8:00 PM',
        agni: 'Light & Warm',
        tone: 'primary',
        guidance: 'Finish your last full meal before 8 PM so evening digestion cools cleanly.',
        sampleMeal: 'Warm moong dal khichdi with fresh coriander and steamed leafy greens.',
      },
      {
        id: 'late',
        label: 'Rest Window',
        time: 'AFTER 9:00 PM',
        agni: 'Digestive Rest',
        tone: 'coral',
        guidance: 'Late heavy eating disturbs overnight recovery and triggers reflux.',
        sampleMeal: 'Plain fennel infusion or warm cardamom-infused light milk if needed.',
      },
    ],
    disclaimer: 'Ayurvedic guidance only — not medical advice.',
  }
}

export default function DietDashboardV2({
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
}: DietDashboardV2Props) {
  const prakriti = useMemo(() => getPrakriti(computed, chartData), [computed, chartData])
  const pittaPct = Number(prakriti?.pitta ?? 34)
  const vataPct = Number(prakriti?.vata ?? 33)
  const kaphaPct = Number(prakriti?.kapha ?? 33)
  const dominantDoshaName = String(prakriti?.dominant_dosha || 'Pitta')
  const dominantPct =
    dominantDoshaName === 'Vata'
      ? vataPct
      : dominantDoshaName === 'Kapha'
        ? kaphaPct
        : pittaPct

  const currentMaha = chartData?.current_dasha ? shortPlanet(chartData.current_dasha) : 'Sun'
  const currentAntar = chartData?.current_antardasha?.planet
    ? shortPlanet(chartData.current_antardasha.planet)
    : null
  const dashaBadge = currentAntar ? `${currentMaha}–${currentAntar} Dasha` : `${currentMaha} Dasha`

  const parsed = useMemo<ParsedFoodReport>(() => {
    if (structuredData?.report) {
      return parseFoodReport(structuredData.report)
    }
    return buildFallbackParsedFood(chartData, dominantDoshaName, dashaBadge, initialReading)
  }, [structuredData, chartData, dominantDoshaName, dashaBadge, initialReading])

  const [activeCat, setActiveCat] = useState<'All' | FoodCategory>('All')
  const [pinnedMap, setPinnedMap] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {}
    parsed.favorFoods.slice(0, 3).forEach((item) => {
      init[item.id] = true
    })
    return init
  })
  const [activeWindowId, setActiveWindowId] = useState<'breakfast' | 'lunch' | 'dinner' | 'late'>('lunch')
  const [copiedPinned, setCopiedPinned] = useState(false)
  const [rating, setRating] = useState(0)
  const [hoverRating, setHoverRating] = useState(0)
  const [feedbackSaved, setFeedbackSaved] = useState(false)
  const [showBasisModal, setShowBasisModal] = useState(false)
  const [showFullModal, setShowFullModal] = useState(false)

  const planets = chartData?.raw_positions || chartData?.planets || {}
  const placements: AstroPlacement[] = useMemo(() => {
    if (parsed.meta.placements.length > 0) return parsed.meta.placements
    return Object.entries(planets)
      .slice(0, 6)
      .map(([name, data]: [string, any]) => ({
        planet: shortPlanet(name),
        tag: `${shortSign(data?.sign)} · H${data?.house ?? '?'}`,
        detail: data?.dignity ? `Dignity: ${data.dignity}` : 'Dietary constitution influence',
      }))
  }, [parsed.meta.placements, planets])

  const filteredFoods = useMemo(() => {
    if (activeCat === 'All') return parsed.favorFoods
    return parsed.favorFoods.filter((f) => f.category === activeCat)
  }, [activeCat, parsed.favorFoods])

  const pinnedItems = useMemo(
    () => parsed.favorFoods.filter((f) => pinnedMap[f.id]),
    [parsed.favorFoods, pinnedMap]
  )

  const activeWindow =
    parsed.eatingWindows.find((w) => w.id === activeWindowId) || parsed.eatingWindows[1] || parsed.eatingWindows[0]

  const doshaBars = [
    { key: 'Pitta', pct: pittaPct, elements: 'Fire & Water', color: 'var(--d2-accent)' },
    { key: 'Vata', pct: vataPct, elements: 'Air & Ether', color: 'var(--d2-primary-soft)' },
    { key: 'Kapha', pct: kaphaPct, elements: 'Earth & Water', color: 'var(--d2-success-border)' },
  ]

  const handleCopyPinned = async () => {
    const names = (pinnedItems.length > 0 ? pinnedItems : parsed.favorFoods.slice(0, 5)).map(
      (f) => f.name
    )
    const text = `${dominantDoshaName} Pantry List: ${names.join(', ')}`
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedPinned(true)
    setTimeout(() => setCopiedPinned(false), 2000)
  }

  const handleRate = async (stars: number) => {
    setRating(stars)
    try {
      await fetch(`${apiBaseUrl}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birth_details: birthData || null,
          tab: 'food',
          user_prompt: 'Initial Food & Ayurvedic Nutrition Analysis',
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

  const windowCardTone = (tone: 'success' | 'amber' | 'primary' | 'coral') => {
    switch (tone) {
      case 'success':
        return { bg: 'var(--d2-tile-mint-bg)', ink: 'var(--d2-success)' }
      case 'amber':
        return { bg: 'var(--d2-tile-gold-bg)', ink: 'var(--d2-tile-gold-sub)' }
      case 'coral':
        return { bg: 'var(--d2-tile-blush-bg)', ink: 'var(--d2-coral-deep)' }
      default:
        return { bg: 'var(--d2-tile-lavender-bg)', ink: 'var(--d2-primary)' }
    }
  }

  return (
    <div className="space-y-4">
      {/* ROW 1: Deep Sapphire Nutrition Hero + 2x2 Color-Blocked Element Tiles */}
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

          <div className="relative z-10">
            <div className="flex flex-wrap items-center gap-2 mb-2.5">
              <span
                className="px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: 'var(--d2-tile-gold-bg)',
                  color: 'var(--d2-text-main)',
                }}
              >
                {parsed.primaryDosha}
              </span>
              <span className="px-3 py-1 rounded-full bg-white/15 text-white/90 text-[11px] font-semibold">
                {parsed.meta.dashaBadge || dashaBadge}
              </span>
            </div>

            <h2 className="d2-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              {parsed.doshaGoal || 'Cool & Calm Inner Fire'}
            </h2>
            <p className="text-xs sm:text-sm text-white/85 mt-1.5 max-w-xl leading-relaxed">
              <ExpandableAiText
                text={parsed.heroTakeaway}
                max={155}
                title={parsed.doshaGoal || 'Ayurvedic Diet Theme'}
                eyebrow={parsed.primaryDosha}
                badge={parsed.meta.dashaBadge || dashaBadge}
                tone="on-dark"
                placements={parsed.meta.placements}
              />
            </p>
          </div>

          {/* Visual Stacked Tridosha Balance Bar */}
          <div className="relative z-10 space-y-2">
            <div className="h-3 rounded-full bg-white/15 overflow-hidden flex">
              {doshaBars.map((bar) => (
                <div
                  key={bar.key}
                  className="h-full"
                  style={{ width: `${bar.pct}%`, backgroundColor: bar.color }}
                  title={`${bar.key} ${bar.pct.toFixed(1)}%`}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-white/90">
              {doshaBars.map((bar) => (
                <span key={bar.key} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: bar.color }}
                  />
                  <span>
                    {bar.key} {bar.pct.toFixed(1)}% · {bar.elements}
                  </span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right 4 Cols: 2x2 Nutrition Tiles */}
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
              <span className="material-symbols-outlined text-[18px]">local_fire_department</span>
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-tile-gold-sub)' }}>
                Dominant
              </div>
              <div className="text-xl font-bold leading-tight tabular-nums" style={{ color: 'var(--d2-text-main)' }}>
                {dominantPct.toFixed(1)}%
              </div>
              <div className="text-[11px] font-medium" style={{ color: 'var(--d2-tile-gold-sub)' }}>
                {dominantDoshaName} Prakriti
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
              <span className="material-symbols-outlined text-[18px]">wb_sunny</span>
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-success)' }}>
                Peak Agni
              </div>
              <div className="text-xl font-bold leading-tight" style={{ color: 'var(--d2-text-main)' }}>
                12–2:30
              </div>
              <div className="text-[11px] font-medium" style={{ color: 'var(--d2-success)' }}>
                Main Meal Window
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
              <span className="material-symbols-outlined text-[18px]">schedule</span>
            </div>
            <div className="mt-3">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--d2-coral-deep)' }}>
                Dinner Cutoff
              </div>
              <div className="text-xl font-bold leading-tight" style={{ color: 'var(--d2-text-main)' }}>
                &lt; 8 PM
              </div>
              <div className="text-[11px] font-medium" style={{ color: 'var(--d2-coral-deep)' }}>
                Rest after 9 PM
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
              <span
                className="material-symbols-outlined text-[16px]"
                style={{ color: 'var(--d2-primary)' }}
              >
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
              ? 'Mapping Ayurvedic food affinities and Agni rhythm…'
              : 'Restoring your saved diet & nutrition plan…'}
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
              <span className="material-symbols-outlined text-xl">restaurant</span>
            </div>
            <div className="min-w-0">
              <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
                Unlock Your Personalized Diet &amp; Nutrition Plan
              </h3>
              <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--d2-text-secondary)' }}>
                {isFreemiumGated
                  ? `Free Queries Remaining: ${Math.max(0, 3 - freeQueriesUsed)} / 3`
                  : `Generate ${dominantDoshaName}-balancing pantry picks, avoid list, and Agni meal windows.`}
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
              <span>Generate Diet Plan</span>
            </button>
          )}
        </section>
      ) : (
        <>
          {/* ROW 2: Interactive Pantry Checklist (Favor) + Limit or Avoid */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left 8 Cols: Favor & Balance Pinnable Pantry */}
            <div className="lg:col-span-8 d2-card p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3.5">
                  <div className="flex items-center gap-2">
                    <h3
                      className="d2-display text-xl font-bold"
                      style={{ color: 'var(--d2-text-main)' }}
                    >
                      Favor &amp; Balance
                    </h3>
                    <span
                      className="px-2.5 py-0.5 rounded-full text-xs font-bold"
                      style={{
                        backgroundColor: 'var(--d2-success-bg)',
                        color: 'var(--d2-success)',
                      }}
                    >
                      {pinnedItems.length} pinned
                    </span>
                  </div>

                  {/* Category Filter Pills */}
                  <div
                    className="inline-flex flex-wrap items-center p-1 rounded-full border gap-0.5"
                    style={{
                      backgroundColor: 'var(--d2-bg-page)',
                      borderColor: 'var(--d2-border)',
                    }}
                  >
                    {parsed.categories.map((cat) => {
                      const active = cat === activeCat
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setActiveCat(cat)}
                          className="px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--d2-primary)' : 'transparent',
                            color: active ? 'var(--d2-text-on-primary)' : 'var(--d2-text-secondary)',
                          }}
                        >
                          {cat}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Interactive Pantry Chips */}
                <div className="flex flex-wrap gap-2">
                  {filteredFoods.map((item) => {
                    const pinned = Boolean(pinnedMap[item.id])
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          setPinnedMap((prev) => ({ ...prev, [item.id]: !pinned }))
                        }
                        title={item.note}
                        className="px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer border"
                        style={
                          pinned
                            ? {
                                backgroundColor: 'var(--d2-success)',
                                borderColor: 'var(--d2-success)',
                                color: 'var(--d2-text-on-primary)',
                              }
                            : {
                                backgroundColor: 'var(--d2-tile-mint-bg)',
                                borderColor: 'var(--d2-success-border)',
                                color: 'var(--d2-success)',
                              }
                        }
                      >
                        <span>{pinned ? '✓' : '+'}</span>
                        <span>{item.name}</span>
                        <span className="opacity-75 text-[10px]">· {item.category}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div
                className="pt-3.5 border-t flex flex-wrap items-center justify-between gap-2"
                style={{ borderColor: 'var(--d2-border-subtle)' }}
              >
                <span className="text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
                  Tap any food to pin to your daily pantry list
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPinnedMap({})}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
                    style={{ color: 'var(--d2-text-secondary)' }}
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyPinned}
                    className="px-4 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border transition-colors"
                    style={{
                      backgroundColor: 'var(--d2-tile-mint-bg)',
                      borderColor: 'var(--d2-success-border)',
                      color: 'var(--d2-success)',
                    }}
                  >
                    <span className="material-symbols-outlined text-sm">content_copy</span>
                    <span>
                      {copiedPinned
                        ? 'Copied!'
                        : `Copy Pinned (${pinnedItems.length})`}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right 4 Cols: Limit or Avoid (Blush Pink) */}
            <div
              className="lg:col-span-4 rounded-3xl p-5 flex flex-col justify-between gap-4"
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
                    Limit or Avoid
                  </span>
                  <span
                    className="w-8 h-8 rounded-xl bg-white/85 flex items-center justify-center shrink-0"
                    style={{ color: 'var(--d2-coral-deep)' }}
                  >
                    <span className="material-symbols-outlined text-[18px]">local_fire_department</span>
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 mt-2">
                  {parsed.limitFoods.slice(0, 6).map((item) => (
                    <span
                      key={item.id}
                      title={item.reason}
                      className="px-3 py-1.5 rounded-full text-xs font-bold"
                      style={{
                        backgroundColor: 'var(--d2-bg-card)',
                        color: 'var(--d2-coral-deep)',
                      }}
                    >
                      × {item.name}
                    </span>
                  ))}
                </div>
              </div>

              <div
                className="rounded-2xl px-3.5 py-3 text-[11px] font-semibold leading-snug"
                style={{
                  backgroundColor: 'var(--d2-bg-card)',
                  color: 'var(--d2-coral-deep)',
                }}
              >
                <ExpandableAiText
                  text={parsed.whyLimitText}
                  max={125}
                  title="Foods to Limit & Digestive Triggers"
                  eyebrow={parsed.primaryDosha}
                  tone="crimson"
                  placements={parsed.meta.placements}
                />
              </div>
            </div>
          </section>

          {/* ROW 3: Optimal Eating Windows (Agni Rhythm) */}
          <section className="d2-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3
                  className="d2-display text-xl font-bold"
                  style={{ color: 'var(--d2-text-main)' }}
                >
                  Optimal Eating Windows
                </h3>
                <span
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                  style={{
                    backgroundColor: 'var(--d2-primary-soft)',
                    color: 'var(--d2-primary)',
                  }}
                >
                  {parsed.eatingHeaderBadge || 'Agni Rhythm'}
                </span>
              </div>
              <span className="text-xs font-semibold" style={{ color: 'var(--d2-text-secondary)' }}>
                Tap a window for its matching meal idea
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {parsed.eatingWindows.map((win) => {
                const active = win.id === activeWindow?.id
                const tone = windowCardTone(win.tone)
                return (
                  <button
                    key={win.id}
                    type="button"
                    onClick={() => setActiveWindowId(win.id)}
                    className="rounded-2xl p-3.5 text-left transition-all cursor-pointer border-2"
                    style={{
                      backgroundColor: active ? 'var(--d2-tile-royal-bg)' : tone.bg,
                      borderColor: active ? 'var(--d2-tile-royal-bg)' : 'transparent',
                      color: active ? 'var(--d2-text-on-primary)' : 'var(--d2-text-main)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="text-[10px] font-bold uppercase tracking-wider"
                        style={{ color: active ? 'var(--d2-accent)' : tone.ink }}
                      >
                        {win.time}
                      </span>
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: active ? 'var(--d2-accent)' : tone.ink }}
                      />
                    </div>
                    <div className="text-sm font-bold mt-1.5">{win.label}</div>
                    <div
                      className="text-[11px] mt-0.5"
                      style={{ color: active ? 'rgba(255,255,255,0.8)' : 'var(--d2-text-secondary)' }}
                    >
                      {win.agni}
                    </div>
                  </button>
                )
              })}
            </div>

            {activeWindow && (
              <div
                className="rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border"
                style={{
                  backgroundColor: 'var(--d2-bg-page)',
                  borderColor: 'var(--d2-border-subtle)',
                }}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold" style={{ color: 'var(--d2-text-main)' }}>
                      {activeWindow.label} ({activeWindow.time})
                    </span>
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[10px] font-bold"
                      style={{
                        backgroundColor: 'var(--d2-tile-gold-bg)',
                        color: 'var(--d2-text-main)',
                      }}
                    >
                      {activeWindow.agni}
                    </span>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--d2-text-secondary)' }}>
                    {activeWindow.guidance}
                  </p>
                </div>

                <div
                  className="rounded-2xl px-4 py-2.5 sm:max-w-xs shrink-0"
                  style={{
                    backgroundColor: 'var(--d2-tile-mint-bg)',
                    border: '1px solid var(--d2-success-border)',
                  }}
                >
                  <div
                    className="text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--d2-success)' }}
                  >
                    Balanced Meal Idea
                  </div>
                  <div className="text-xs font-semibold mt-0.5" style={{ color: 'var(--d2-text-main)' }}>
                    {activeWindow.sampleMeal}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* ROW 4: Compact Diet Footer */}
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
                Ayurvedic guidance only · not medical advice
              </span>
              <button
                type="button"
                onClick={() => setShowFullModal(true)}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer border"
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
          </section>
        </>
      )}

      {/* Modal 1: Astrological & Dietary Basis */}
      {showBasisModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Ayurvedic and Planetary Diet Basis"
          onClick={() => setShowBasisModal(false)}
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
                  Ayurvedic &amp; Planetary Basis
                </div>
                <h3 className="d2-display text-xl font-bold text-white">
                  {placements.length || 6} Dietary Factors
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

      {/* Modal 2: Full Diet Report */}
      {showFullModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Full Diet and Nutrition Report"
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
                  {parsed.primaryDosha}
                </div>
                <h3 className="d2-display text-xl font-bold text-white">
                  Full Diet &amp; Ayurvedic Report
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

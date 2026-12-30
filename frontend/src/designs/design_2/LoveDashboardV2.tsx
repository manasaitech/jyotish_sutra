import { useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  RELATIONSHIP_TARGETS,
  type RelationshipTarget,
} from '../../components/dashboard/RelationshipTargetSelector'
import LockedTabOverlay from '../../components/dashboard/LockedTabOverlay'
import StructuredReportView from '../../components/dashboard/StructuredReportView'
import { formatPlanetWithHindi, formatSignWithHindi } from '../../utils/hindiMapping'
import { isRelationshipTargetAllowed } from '../../config/subscriptionConfig'
import { getCurrentTier } from '../../utils/subscriptionManager'
import type { StructuredReport } from '../../types/structuredReport'
import ExpandableAiText from './ExpandableAiText'

type RelGroup = 'all' | 'close' | 'family' | 'work'

interface LoveDashboardV2Props {
  selectedTarget: RelationshipTarget
  onSelectTarget: (target: RelationshipTarget) => void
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

interface MetricTile {
  label: string
  value: string
  sub: string
  icon: string
  bg: string
  ink: string
}

interface RibbonStep {
  label: string
  title: string
  note: string
  dotColor: string
}

interface InsightCardData {
  title: string
  headline: string
  reason?: string | null
  tags: string[]
  icon: string
  bg: string
  ink: string
}

const TARGET_GROUP_MAP: Record<RelationshipTarget, Exclude<RelGroup, 'all'>> = {
  spouse: 'close',
  children: 'close',
  inlaws: 'close',
  father: 'family',
  mother: 'family',
  siblings: 'family',
  friends: 'work',
  boss: 'work',
  mentors: 'work',
}

const GROUP_OPTIONS: Array<{ id: RelGroup; label: string }> = [
  { id: 'all', label: 'All (9)' },
  { id: 'close', label: 'Partner & Home' },
  { id: 'family', label: 'Family' },
  { id: 'work', label: 'Social & Work' },
]

function stripMd(text: string): string {
  return (text || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/^#+\s*/gm, '')
    .trim()
}

function shortenLabel(text: string, max = 56): string {
  const clean = stripMd(text).split(/(?<=[.!?])\s+/)[0] || stripMd(text)
  if (clean.length <= max) return clean
  return `${clean.slice(0, max - 1).trim()}…`
}

function shortSign(sign?: string): string {
  if (!sign) return '—'
  return formatSignWithHindi(sign).split(' (')[0]
}

function shortPlanet(planet?: string): string {
  if (!planet) return '—'
  return formatPlanetWithHindi(planet).split(' (')[0]
}

function extractTagsFromText(text: string, fallback: string[]): string[] {
  const clean = stripMd(text)
  const parts = clean
    .split(/,|;|\band\b|\bwith\b/i)
    .map((p) => p.trim())
    .filter((p) => p.length > 3 && p.length <= 24)
    .slice(0, 3)
  if (parts.length >= 2) {
    return parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1))
  }
  return fallback
}

function buildTargetChartMeta(target: RelationshipTarget, chartData: any) {
  const planets = chartData?.raw_positions || chartData?.planets || {}
  const houses = chartData?.houses || {}
  const doshas = chartData?.doshas || {}
  const dashaPlanet = chartData?.current_dasha ? shortPlanet(chartData.current_dasha) : 'Active Dasha'
  const antarPlanet = chartData?.current_antardasha?.planet
    ? shortPlanet(chartData.current_antardasha.planet)
    : null

  const sun = planets.sun || {}
  const moon = planets.moon || {}
  const mars = planets.mars || {}
  const merc = planets.mercury || {}
  const jup = planets.jupiter || {}
  const ven = planets.venus || {}

  const h3 = houses['3'] || {}
  const h4 = houses['4'] || {}
  const h5 = houses['5'] || {}
  const h7 = houses['7'] || {}
  const h8 = houses['8'] || {}
  const h9 = houses['9'] || {}
  const h10 = houses['10'] || {}
  const h11 = houses['11'] || {}

  const manglikPresent = Boolean(doshas?.manglik?.is_present)

  const defaultMetrics: MetricTile[] = (() => {
    switch (target) {
      case 'father':
        return [
          {
            label: 'Karaka',
            value: 'Sun',
            sub: sun.sign ? `${shortSign(sun.sign)}${sun.house ? ` (H${sun.house})` : ''}` : 'Authority',
            icon: 'wb_sunny',
            bg: 'var(--d2-tile-gold-bg)',
            ink: 'var(--d2-tile-gold-sub)',
          },
          {
            label: '9th House',
            value: shortSign(h9.sign || 'Cancer'),
            sub: h9.lord ? `Lord: ${shortPlanet(h9.lord)}` : 'Dharma Axis',
            icon: 'dark_mode',
            bg: 'var(--d2-tile-coral-bg)',
            ink: 'var(--d2-tile-coral-icon)',
          },
          {
            label: 'Sun Dignity',
            value: sun.dignity ? sun.dignity.charAt(0).toUpperCase() + sun.dignity.slice(1) : 'Balanced',
            sub: sun.house === 10 ? '10th Anchor' : 'Leadership',
            icon: 'workspace_premium',
            bg: 'var(--d2-tile-mint-bg)',
            ink: 'var(--d2-tile-mint-icon)',
          },
          {
            label: 'Focus',
            value: 'Legacy',
            sub: `${dashaPlanet} Phase`,
            icon: 'shield',
            bg: 'var(--d2-tile-blush-bg)',
            ink: 'var(--d2-tile-blush-icon)',
          },
        ]
      case 'mother':
        return [
          {
            label: 'Karaka',
            value: 'Moon',
            sub: moon.sign ? `${shortSign(moon.sign)}${moon.house ? ` (H${moon.house})` : ''}` : 'Nurturing',
            icon: 'dark_mode',
            bg: 'var(--d2-tile-coral-bg)',
            ink: 'var(--d2-tile-coral-icon)',
          },
          {
            label: '4th House',
            value: shortSign(h4.sign || 'Aquarius'),
            sub: h4.lord ? `Lord: ${shortPlanet(h4.lord)}` : 'Home Peace',
            icon: 'home',
            bg: 'var(--d2-tile-blush-bg)',
            ink: 'var(--d2-tile-blush-icon)',
          },
          {
            label: 'Home Mars',
            value: mars.house === 4 ? 'Mars in H4' : shortSign(mars.sign),
            sub: mars.house === 4 ? 'Keep Calm Tone' : 'Active Care',
            icon: 'favorite',
            bg: 'var(--d2-tile-mint-bg)',
            ink: 'var(--d2-tile-mint-icon)',
          },
          {
            label: 'Best Care',
            value: 'Presence',
            sub: 'Unrushed Time',
            icon: 'schedule',
            bg: 'var(--d2-tile-gold-bg)',
            ink: 'var(--d2-tile-gold-sub)',
          },
        ]
      case 'siblings':
        return [
          {
            label: 'Karaka',
            value: 'Mars',
            sub: mars.sign ? `${shortSign(mars.sign)}${mars.house ? ` (H${mars.house})` : ''}` : 'Drive',
            icon: 'local_fire_department',
            bg: 'var(--d2-tile-blush-bg)',
            ink: 'var(--d2-tile-blush-icon)',
          },
          {
            label: '3rd Sign',
            value: shortSign(h3.sign || 'Capricorn'),
            sub: h3.lord ? `Lord: ${shortPlanet(h3.lord)}` : 'Structured',
            icon: 'layers',
            bg: 'var(--d2-tile-coral-bg)',
            ink: 'var(--d2-tile-coral-icon)',
          },
          {
            label: '11th Spot',
            value: ven.house === 11 ? 'Venus H11' : shortSign(h11.sign),
            sub: 'Elder Bond',
            icon: 'groups',
            bg: 'var(--d2-tile-mint-bg)',
            ink: 'var(--d2-tile-mint-icon)',
          },
          {
            label: 'Style',
            value: 'Direct',
            sub: 'Problem Solvers',
            icon: 'bolt',
            bg: 'var(--d2-tile-gold-bg)',
            ink: 'var(--d2-tile-gold-sub)',
          },
        ]
      case 'children':
        return [
          {
            label: '5th House',
            value: shortSign(h5.sign || 'Pisces'),
            sub: 'Creativity',
            icon: 'auto_awesome',
            bg: 'var(--d2-tile-coral-bg)',
            ink: 'var(--d2-tile-coral-icon)',
          },
          {
            label: '5th Lord',
            value: shortPlanet(h5.lord || 'Jupiter'),
            sub: jup.sign ? `${shortSign(jup.sign)}${jup.house ? ` (H${jup.house})` : ''}` : 'Wisdom',
            icon: 'workspace_premium',
            bg: 'var(--d2-tile-gold-bg)',
            ink: 'var(--d2-tile-gold-sub)',
          },
          {
            label: 'Bond',
            value: 'Joyful',
            sub: 'Expressive',
            icon: 'sentiment_satisfied',
            bg: 'var(--d2-tile-mint-bg)',
            ink: 'var(--d2-tile-mint-icon)',
          },
          {
            label: 'Gift',
            value: 'Originality',
            sub: 'Arts & Tech',
            icon: 'palette',
            bg: 'var(--d2-tile-blush-bg)',
            ink: 'var(--d2-tile-blush-icon)',
          },
        ]
      case 'friends':
        return [
          {
            label: '11th House',
            value: shortSign(h11.sign || 'Virgo'),
            sub: ven.house === 11 ? 'Venus Placed' : 'Social Circle',
            icon: 'groups',
            bg: 'var(--d2-tile-mint-bg)',
            ink: 'var(--d2-tile-mint-icon)',
          },
          {
            label: '11th Lord',
            value: shortPlanet(h11.lord || 'Mercury'),
            sub: merc.sign ? `${shortSign(merc.sign)}${merc.house ? ` (H${merc.house})` : ''}` : 'Sharp Peers',
            icon: 'forum',
            bg: 'var(--d2-tile-coral-bg)',
            ink: 'var(--d2-tile-coral-icon)',
          },
          {
            label: 'Channel',
            value: 'Alliances',
            sub: 'Joint Projects',
            icon: 'trending_up',
            bg: 'var(--d2-tile-gold-bg)',
            ink: 'var(--d2-tile-gold-sub)',
          },
          {
            label: 'Watch',
            value: 'Boundaries',
            sub: 'Quality Peers',
            icon: 'shield',
            bg: 'var(--d2-tile-blush-bg)',
            ink: 'var(--d2-tile-blush-icon)',
          },
        ]
      case 'boss':
        return [
          {
            label: '10th House',
            value: shortSign(h10.sign || 'Leo'),
            sub: sun.house === 10 ? 'Sun Own Sign' : 'Karma House',
            icon: 'wb_sunny',
            bg: 'var(--d2-tile-gold-bg)',
            ink: 'var(--d2-tile-gold-sub)',
          },
          {
            label: 'Visibility',
            value: sun.dignity === 'own' || sun.dignity === 'exalted' ? 'High' : 'Steady',
            sub: 'Leadership',
            icon: 'visibility',
            bg: 'var(--d2-tile-mint-bg)',
            ink: 'var(--d2-tile-mint-icon)',
          },
          {
            label: 'Edge',
            value: 'Ownership',
            sub: `${shortPlanet(h10.lord || 'Sun')} Guided`,
            icon: 'work_outline',
            bg: 'var(--d2-tile-coral-bg)',
            ink: 'var(--d2-tile-coral-icon)',
          },
          {
            label: 'Watch',
            value: 'Diplomacy',
            sub: 'Calm Dialogue',
            icon: 'balance',
            bg: 'var(--d2-tile-blush-bg)',
            ink: 'var(--d2-tile-blush-icon)',
          },
        ]
      case 'mentors':
        return [
          {
            label: 'Karaka',
            value: 'Jupiter',
            sub: jup.sign ? `${shortSign(jup.sign)}${jup.house ? ` (H${jup.house})` : ''}` : 'Wisdom',
            icon: 'school',
            bg: 'var(--d2-tile-coral-bg)',
            ink: 'var(--d2-tile-coral-icon)',
          },
          {
            label: '9th Sign',
            value: shortSign(h9.sign || 'Cancer'),
            sub: h9.lord ? `Lord: ${shortPlanet(h9.lord)}` : 'Dharma Guides',
            icon: 'menu_book',
            bg: 'var(--d2-tile-mint-bg)',
            ink: 'var(--d2-tile-mint-icon)',
          },
          {
            label: 'Best Fit',
            value: 'Masters',
            sub: 'Real-World Pros',
            icon: 'explore',
            bg: 'var(--d2-tile-gold-bg)',
            ink: 'var(--d2-tile-gold-sub)',
          },
          {
            label: 'Habit',
            value: 'Curiosity',
            sub: 'Shipped Work',
            icon: 'bolt',
            bg: 'var(--d2-tile-blush-bg)',
            ink: 'var(--d2-tile-blush-icon)',
          },
        ]
      case 'inlaws':
        return [
          {
            label: '8th House',
            value: shortSign(h8.sign || 'Gemini'),
            sub: h8.lord ? `Lord: ${shortPlanet(h8.lord)}` : 'Extended Bond',
            icon: 'home',
            bg: 'var(--d2-tile-coral-bg)',
            ink: 'var(--d2-tile-coral-icon)',
          },
          {
            label: 'Axis',
            value: 'H7 / H8',
            sub: 'Shared Values',
            icon: 'diversity_2',
            bg: 'var(--d2-tile-gold-bg)',
            ink: 'var(--d2-tile-gold-sub)',
          },
          {
            label: 'Harmony',
            value: 'Diplomatic',
            sub: `Venus ${shortSign(ven.sign)}`,
            icon: 'handshake',
            bg: 'var(--d2-tile-mint-bg)',
            ink: 'var(--d2-tile-mint-icon)',
          },
          {
            label: 'Watch',
            value: 'Respect',
            sub: 'Clear Space',
            icon: 'shield',
            bg: 'var(--d2-tile-blush-bg)',
            ink: 'var(--d2-tile-blush-icon)',
          },
        ]
      case 'spouse':
      default:
        return [
          {
            label: '7th Lord',
            value: shortPlanet(h7.lord || 'Venus'),
            sub: `${shortSign(h7.sign || 'Taurus')} Sign`,
            icon: 'diamond',
            bg: 'var(--d2-tile-coral-bg)',
            ink: 'var(--d2-tile-coral-icon)',
          },
          {
            label: 'Venus Spot',
            value: `${shortSign(ven.sign || 'Virgo')}${ven.house ? ` (H${ven.house})` : ''}`,
            sub: ven.dignity ? ven.dignity.charAt(0).toUpperCase() + ven.dignity.slice(1) : 'Placed',
            icon: 'auto_awesome',
            bg: 'var(--d2-tile-gold-bg)',
            ink: 'var(--d2-tile-gold-sub)',
          },
          {
            label: 'Manglik',
            value: manglikPresent ? 'Active' : 'Clear',
            sub: mars.house ? `Mars in H${mars.house}` : 'Mars Balanced',
            icon: 'shield',
            bg: 'var(--d2-tile-blush-bg)',
            ink: 'var(--d2-tile-blush-icon)',
          },
          {
            label: '7th Sign',
            value: shortSign(h7.sign || 'Taurus'),
            sub: 'Steady Bond',
            icon: 'groups',
            bg: 'var(--d2-tile-mint-bg)',
            ink: 'var(--d2-tile-mint-icon)',
          },
        ]
    }
  })()

  const housesMap: Record<RelationshipTarget, { houses: string; badge: string; defaultSummary: string }> = {
    spouse: {
      houses: '7th, 2nd, 8th, 12th Houses',
      badge: `${dashaPlanet}${antarPlanet ? `–${antarPlanet}` : ''} Active`,
      defaultSummary: `Guided by ${shortPlanet(h7.lord || 'Venus')} across your 7th-house ${shortSign(h7.sign || 'Taurus')} axis and active ${dashaPlanet} cycle.`,
    },
    father: {
      houses: '9th & 10th Houses · Karaka: Sun',
      badge: sun.dignity === 'own' ? 'Strong Anchor' : 'Guided Bond',
      defaultSummary: `Anchored by Sun in ${shortSign(sun.sign)} and 9th-house ${shortSign(h9.sign)} alignment.`,
    },
    mother: {
      houses: '4th House · Karaka: Moon',
      badge: 'Protective Bond',
      defaultSummary: `Emotional warmth stems from Moon in ${shortSign(moon.sign)} balanced with 4th-house ${shortSign(h4.sign)}.`,
    },
    siblings: {
      houses: '3rd & 11th Houses · Karaka: Mars',
      badge: 'Action-Oriented',
      defaultSummary: `Shaped by Mars in ${shortSign(mars.sign)} and ${shortSign(h3.sign)} communication rhythm.`,
    },
    children: {
      houses: '5th House · Karaka: Jupiter',
      badge: 'Creative Grace',
      defaultSummary: `Reflects 5th-house ${shortSign(h5.sign)} imagination paired with Jupiter in ${shortSign(jup.sign)}.`,
    },
    friends: {
      houses: '11th House · Karaka: Mercury',
      badge: 'High Leverage',
      defaultSummary: `Highlights ${shortSign(h11.sign)} 11th-house alliances and Mercury-driven collaborations.`,
    },
    boss: {
      houses: '10th House · Karaka: Sun',
      badge: 'High Visibility',
      defaultSummary: `Powered by 10th-house ${shortSign(h10.sign)} authority and steady ownership.`,
    },
    mentors: {
      houses: '9th House · Karaka: Jupiter',
      badge: 'Growth Window',
      defaultSummary: `9th-house ${shortSign(h9.sign)} and Jupiter alignment draw principled strategic guides.`,
    },
    inlaws: {
      houses: '8th & 2nd Houses · Kutumba',
      badge: 'Shared Values',
      defaultSummary: `Balanced through 8th-house ${shortSign(h8.sign)} diplomacy and Venusian warmth.`,
    },
  }

  const defaultRibbon: RibbonStep[] = [
    {
      label: `${dashaPlanet} Dasha`,
      title: antarPlanet ? `${dashaPlanet}–${antarPlanet} Active` : 'Current Window',
      note: 'Active relationship lens',
      dotColor: 'var(--d2-accent)',
    },
    {
      label: manglikPresent ? 'Mars Caution' : 'Balanced Flow',
      title: manglikPresent ? 'Calm Dialogue' : 'Steady Harmony',
      note: mars.house ? `Mars in House ${mars.house}` : 'Measured pace',
      dotColor: 'var(--d2-coral-border)',
    },
    {
      label: 'Primary Lord',
      title: defaultMetrics[0]?.value || dashaPlanet,
      note: defaultMetrics[0]?.sub || 'Chart anchor',
      dotColor: 'var(--d2-success-border)',
    },
  ]

  return {
    ...housesMap[target],
    metrics: defaultMetrics,
    ribbon: defaultRibbon,
  }
}

export default function LoveDashboardV2({
  selectedTarget,
  onSelectTarget,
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
}: LoveDashboardV2Props) {
  const [groupFilter, setGroupFilter] = useState<RelGroup>('all')
  const [showFullNarrative, setShowFullNarrative] = useState(false)
  const [rating, setRating] = useState<number>(0)
  const [hoverRating, setHoverRating] = useState<number>(0)
  const [feedbackSaved, setFeedbackSaved] = useState(false)

  const currentTier = getCurrentTier()
  const isTargetAllowed = isRelationshipTargetAllowed(selectedTarget, currentTier)

  const targetObj =
    RELATIONSHIP_TARGETS.find((t) => t.id === selectedTarget) || RELATIONSHIP_TARGETS[0]

  const filteredTargets = useMemo(() => {
    if (groupFilter === 'all') return RELATIONSHIP_TARGETS
    return RELATIONSHIP_TARGETS.filter((t) => TARGET_GROUP_MAP[t.id] === groupFilter)
  }, [groupFilter])

  const handleGroupClick = (grp: RelGroup) => {
    setGroupFilter(grp)
    if (grp !== 'all' && TARGET_GROUP_MAP[selectedTarget] !== grp) {
      const firstInGroup = RELATIONSHIP_TARGETS.find((t) => TARGET_GROUP_MAP[t.id] === grp)
      if (firstInGroup) onSelectTarget(firstInGroup.id)
    }
  }

  const chartMeta = useMemo(
    () => buildTargetChartMeta(selectedTarget, chartData),
    [selectedTarget, chartData]
  )

  // Extract concise headline, ribbon, and 3 insight cards from structuredData or markdown reading
  const { heroSummary, ribbonSteps, insightCards, badgeText } = useMemo(() => {
    const report = structuredData?.report
    const section = report?.sections?.[0]
    const rows = section?.table || []

    let summary = chartMeta.defaultSummary
    if (report?.executiveSummary) {
      summary = stripMd(report.executiveSummary)
    } else if (section?.summary) {
      summary = stripMd(section.summary)
    } else if (rows[0]?.details) {
      summary = stripMd(rows[0].details)
    } else if (initialReading) {
      const firstParagraph = initialReading
        .split(/\n+/)
        .map((l) => stripMd(l))
        .find((l) => l.length > 35 && !l.startsWith('Ascendant') && !l.startsWith('Moon Sign'))
      if (firstParagraph) summary = firstParagraph
    }

    const upcoming = report?.upcomingPeriods || []
    const steps: RibbonStep[] =
      upcoming.length >= 2
        ? upcoming.slice(0, 3).map((u, idx) => ({
            label: shortenLabel(u.period || `Window ${idx + 1}`, 22),
            title: shortenLabel(u.effect || 'Planetary Shift', 24),
            note: stripMd(u.suggestion || 'Steady focus'),
            dotColor:
              idx === 0
                ? 'var(--d2-tile-rose-bg)'
                : idx === 1
                  ? 'var(--d2-coral-deep)'
                  : 'var(--d2-success)',
          }))
        : chartMeta.ribbon

    const palettes = [
      { bg: 'var(--d2-tile-blush-bg)', ink: 'var(--d2-tile-blush-icon)', icon: 'explore' },
      { bg: 'var(--d2-tile-mint-bg)', ink: 'var(--d2-success)', icon: 'favorite' },
      { bg: 'var(--d2-tile-coral-bg)', ink: 'var(--d2-coral-deep)', icon: 'error' },
    ]

    let cards: InsightCardData[] = []

    if (rows.length > 0) {
      cards = rows.slice(0, 3).map((row, idx) => {
        const pal = palettes[idx % palettes.length]
        return {
          title: row.primaryFinding || `Key Insight ${idx + 1}`,
          headline: stripMd(row.details || row.astrologicalReason || 'Vedic Alignment'),
          reason: row.astrologicalReason ? stripMd(row.astrologicalReason) : null,
          tags:
            row.recommendedActions && row.recommendedActions.length > 0
              ? row.recommendedActions.slice(0, 3).map((a) => shortenLabel(a, 24))
              : extractTagsFromText(
                  row.astrologicalReason || row.details || '',
                  ['Chart Aligned', 'Active Cycle']
                ),
          icon: pal.icon,
          bg: pal.bg,
          ink: pal.ink,
        }
      })
    } else if (initialReading) {
      const bullets = initialReading
        .split(/\n+/)
        .map((line) => line.trim())
        .filter((line) => line.startsWith('- ') || line.startsWith('* ') || /^#{2,3}\s/.test(line))
        .map((line) => stripMd(line.replace(/^[-*#]+\s*/, '')))
        .filter((line) => line.length > 8)

      cards = bullets.slice(0, 3).map((b, idx) => {
        const pal = palettes[idx % palettes.length]
        const [head, rest] = b.split(/:\s*/, 2)
        return {
          title: rest ? shortenLabel(head, 26) : ['Chart Pattern', 'Active Timing', 'Guidance'][idx],
          headline: rest || head,
          tags: extractTagsFromText(rest || head, ['Vedic Insight', targetObj.hindiLabel]),
          icon: pal.icon,
          bg: pal.bg,
          ink: pal.ink,
        }
      })
    }

    const badge =
      rows.length > 0
        ? `${rows.length} Key Signals`
        : chartMeta.badge

    return { heroSummary: summary, ribbonSteps: steps, insightCards: cards, badgeText: badge }
  }, [structuredData, initialReading, chartMeta, targetObj.hindiLabel])

  const handleRate = async (stars: number) => {
    setRating(stars)
    try {
      await fetch(`${apiBaseUrl}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birth_details: birthData || null,
          tab: 'marriage',
          user_prompt: `Initial ${targetObj.label} Horoscope Analysis`,
          ai_response: initialReading || '',
          rating: stars,
          user_id: userId || 'anonymous',
          session_id: sessionId || 'session',
        }),
      })
    } catch {
      // ignore network issue on optional rating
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

  const idleIconPalettes = [
    { bg: 'var(--d2-tile-blush-bg)', ink: 'var(--d2-tile-blush-icon)' },
    { bg: 'var(--d2-tile-coral-bg)', ink: 'var(--d2-coral-deep)' },
    { bg: 'var(--d2-tile-mint-bg)', ink: 'var(--d2-success)' },
    { bg: 'var(--d2-tile-gold-bg)', ink: 'var(--d2-tile-gold-sub)' },
  ]

  return (
    <div className="space-y-2.5">
      {/* TOP BAR: Relationship Focus Dock + Filter Pills (Zero Clipping) */}
      <section className="d2-card p-3 sm:p-3.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <h2 className="d2-display text-lg font-bold" style={{ color: 'var(--d2-text-main)' }}>
              Relationship Focus
            </h2>
            <span
              className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
              style={{
                backgroundColor: 'var(--d2-tile-blush-bg)',
                borderColor: 'var(--d2-coral-border)',
                color: 'var(--d2-tile-blush-icon)',
              }}
            >
              9 Engines
            </span>
          </div>

          <div
            className="inline-flex flex-wrap items-center p-1 rounded-full border gap-0.5"
            style={{
              backgroundColor: 'var(--d2-bg-page)',
              borderColor: 'var(--d2-coral-border)',
            }}
          >
            {GROUP_OPTIONS.map((grp) => {
              const active = groupFilter === grp.id
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => handleGroupClick(grp.id)}
                  className="px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer border"
                  style={{
                    backgroundColor: active ? 'var(--d2-tile-blush-bg)' : 'transparent',
                    borderColor: active ? 'var(--d2-tile-rose-bg)' : 'transparent',
                    color: active ? 'var(--d2-tile-blush-icon)' : 'var(--d2-text-secondary)',
                  }}
                >
                  {grp.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Wrapping Grid Dock — Zero Horizontal Scroll Clipping */}
        <div
          className={
            filteredTargets.length <= 3
              ? 'grid grid-cols-3 gap-2.5'
              : 'grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2'
          }
        >
          {filteredTargets.map((target, idx) => {
            const active = target.id === selectedTarget
            const allowed = isRelationshipTargetAllowed(target.id, currentTier)
            const pal = idleIconPalettes[idx % idleIconPalettes.length]
            const shortLabel =
              target.id === 'spouse'
                ? 'Partner'
                : target.id === 'boss'
                  ? 'Boss'
                  : target.id === 'mentors'
                    ? 'Mentors'
                    : target.label

            return (
              <button
                key={target.id}
                type="button"
                onClick={() => onSelectTarget(target.id)}
                className="relative px-2 py-1.5 rounded-[16px] flex flex-col items-center text-center gap-0.5 border-2 transition-all cursor-pointer hover:-translate-y-0.5"
                style={{
                  backgroundColor: active ? 'var(--d2-tile-blush-bg)' : 'var(--d2-bg-page)',
                  borderColor: active ? 'var(--d2-tile-rose-bg)' : 'var(--d2-coral-border)',
                  color: 'var(--d2-text-main)',
                  boxShadow: active ? 'var(--d2-shadow-card)' : 'none',
                }}
              >
                {!allowed && (
                  <span
                    className="material-symbols-outlined text-[12px] absolute top-1.5 right-1.5"
                    style={{
                      color: active ? 'var(--d2-tile-blush-icon)' : 'var(--d2-amber)',
                      fontVariationSettings: "'FILL' 1",
                    }}
                  >
                    lock
                  </span>
                )}
                <span
                  className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: active ? 'var(--d2-bg-card)' : pal.bg,
                    color: active ? 'var(--d2-tile-blush-icon)' : pal.ink,
                  }}
                >
                  <span className="material-symbols-outlined text-[17px]">{target.icon}</span>
                </span>
                <span className="text-xs font-bold leading-tight truncate max-w-full">
                  {shortLabel}
                </span>
                <span
                  className="text-[10px] font-semibold leading-tight"
                  style={{
                    color: active ? 'var(--d2-tile-blush-icon)' : 'var(--d2-text-secondary)',
                  }}
                >
                  {target.hindiLabel}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* If relationship target is locked on user's tier, preserve Pro Locked overlay cleanly */}
      {!isTargetAllowed ? (
        <LockedTabOverlay
          requiredTier="pro"
          tabLabel={`${targetObj.label} Relationship Engine`}
          onUpgrade={() => onOpenPricing?.()}
        />
      ) : (
        <>
          {/* ROW 1: Soft Blush Pink Hero Card + 2x2 Color-Blocked Astro Tiles */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            {/* Left 8 Cols: Soft Blush Pink Primary Hero */}
            <div
              className="lg:col-span-8 rounded-[22px] p-4 relative overflow-hidden flex flex-col justify-between border"
              style={{
                backgroundColor: 'var(--d2-tile-blush-bg)',
                borderColor: 'var(--d2-coral-border)',
                color: 'var(--d2-text-main)',
                boxShadow: 'var(--d2-shadow-card)',
              }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full opacity-35 blur-3xl"
                style={{ backgroundColor: 'var(--d2-bg-card)' }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-20 left-12 w-52 h-52 rounded-full opacity-30 blur-3xl"
                style={{ backgroundColor: 'var(--d2-tile-coral-bg)' }}
              />

              <div className="relative z-10">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <span
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border"
                    style={{
                      backgroundColor: 'var(--d2-bg-card)',
                      borderColor: 'var(--d2-coral-border)',
                      color: 'var(--d2-tile-blush-icon)',
                    }}
                  >
                    <span className="material-symbols-outlined text-[15px]">{targetObj.icon}</span>
                    <span>
                      {targetObj.hindiLabel} · {chartMeta.houses}
                    </span>
                  </span>

                  <span
                    className="px-3 py-1 rounded-full text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--d2-success-bg)',
                      color: 'var(--d2-success)',
                    }}
                  >
                    {badgeText}
                  </span>
                </div>

                <h2
                  className="d2-display text-3xl sm:text-4xl font-bold tracking-tight"
                  style={{ color: 'var(--d2-text-main)' }}
                >
                  {targetObj.label}
                </h2>
                <p
                  className="text-xs sm:text-sm mt-1.5 max-w-xl leading-relaxed"
                  style={{ color: 'var(--d2-text-secondary)' }}
                >
                  <ExpandableAiText
                    text={heroSummary}
                    max={145}
                    title={targetObj.label}
                    eyebrow={`${targetObj.hindiLabel} · ${chartMeta.houses}`}
                    tone="crimson"
                  />
                </p>
              </div>

              {/* 3 Visual Timing Ribbon Pills */}
              <div className="relative z-10 mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                {ribbonSteps.map((step) => (
                  <div
                    key={step.label + step.title}
                    className="rounded-2xl px-3 py-2.5 border"
                    style={{
                      backgroundColor: 'var(--d2-bg-card)',
                      borderColor: 'var(--d2-coral-border)',
                    }}
                  >
                    <div
                      className="flex items-center gap-1.5 text-[11px] font-semibold"
                      style={{ color: 'var(--d2-tile-blush-icon)' }}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: step.dotColor }}
                      />
                      <span className="truncate">{step.label}</span>
                    </div>
                    <div
                      className="text-xs sm:text-sm font-bold mt-0.5 truncate"
                      style={{ color: 'var(--d2-text-main)' }}
                    >
                      {step.title}
                    </div>
                    <div
                      className="text-[11px] mt-0.5 leading-snug"
                      style={{ color: 'var(--d2-text-secondary)' }}
                    >
                      <ExpandableAiText
                        text={step.note}
                        max={38}
                        title={step.title}
                        eyebrow={step.label}
                        tone="crimson"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right 4 Cols: 2x2 Color-Blocked Metric Tiles */}
            <div className="lg:col-span-4 grid grid-cols-2 gap-2.5">
              {chartMeta.metrics.map((m) => (
                <div
                  key={m.label}
                  className="rounded-[20px] p-3 flex flex-col justify-between"
                  style={{
                    backgroundColor: m.bg,
                    boxShadow: 'var(--d2-shadow-card)',
                  }}
                >
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.82)',
                      color: m.ink,
                    }}
                  >
                    <span className="material-symbols-outlined text-[18px]">{m.icon}</span>
                  </div>
                  <div className="mt-2.5">
                    <div className="text-[11px] font-semibold" style={{ color: m.ink }}>
                      {m.label}
                    </div>
                    <div
                      className="text-base sm:text-lg font-bold leading-tight mt-0.5 truncate"
                      style={{ color: 'var(--d2-text-main)' }}
                    >
                      {m.value}
                    </div>
                    <div
                      className="text-[11px] font-medium truncate"
                      style={{ color: 'var(--d2-text-secondary)' }}
                    >
                      {m.sub}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* ROW 2: 3 Scannable Visual Insight Cards OR Generate / Loading Prompt */}
          {loadingInitial || (!initialReading && !historyLoaded) ? (
            <section className="d2-card p-6 flex items-center justify-center gap-3">
              <div
                className="w-6 h-6 rounded-full border-2 border-t-transparent animate-spin"
                style={{ borderColor: 'var(--d2-tile-rose-bg)', borderTopColor: 'transparent' }}
              />
              <span className="text-sm font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
                {loadingInitial
                  ? `Reading Vedic planetary activations for ${targetObj.label}…`
                  : 'Restoring your saved relationship reading…'}
              </span>
            </section>
          ) : !initialReading ? (
            <section
              className="d2-card p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 border"
              style={{
                backgroundColor: 'var(--d2-tile-blush-bg)',
                borderColor: 'var(--d2-coral-border)',
              }}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--d2-bg-card)',
                    color: 'var(--d2-tile-blush-icon)',
                  }}
                >
                  <span className="material-symbols-outlined text-xl">{targetObj.icon}</span>
                </div>
                <div className="min-w-0">
                  <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
                    Unlock {targetObj.label} Analysis
                  </h3>
                  <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--d2-text-secondary)' }}>
                    {isFreemiumGated
                      ? `Free Queries Remaining: ${Math.max(0, 3 - freeQueriesUsed)} / 3`
                      : `Generate your personalized ${targetObj.hindiLabel} insights and timing cards.`}
                  </p>
                </div>
              </div>

              {isFreemiumGated && freeQueriesUsed >= 3 ? (
                <button
                  type="button"
                  onClick={() => onOpenPricing?.()}
                  className="px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold cursor-pointer shrink-0 transition-all hover:opacity-95"
                  style={{
                    backgroundColor: 'var(--d2-tile-rose-bg)',
                    color: 'var(--d2-tile-rose-ink)',
                    boxShadow: 'var(--d2-shadow-pill)',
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
                    backgroundColor: 'var(--d2-tile-rose-bg)',
                    color: 'var(--d2-tile-rose-ink)',
                    boxShadow: 'var(--d2-shadow-pill)',
                  }}
                >
                  <span className="material-symbols-outlined text-base">bolt</span>
                  <span>Generate {targetObj.label} Reading</span>
                </button>
              )}
            </section>
          ) : (
            <>
              {insightCards.length > 0 && (
                <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {insightCards.map((card) => (
                    <div
                      key={card.title + card.headline}
                      className="rounded-[20px] p-3.5 sm:p-4 flex flex-col justify-between"
                      style={{
                        backgroundColor: card.bg,
                        boxShadow: 'var(--d2-shadow-card)',
                      }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span
                            className="text-[11px] font-bold uppercase tracking-wider"
                            style={{ color: card.ink }}
                          >
                            {card.title}
                          </span>
                          <span
                            className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: 'rgba(255,255,255,0.85)',
                              color: card.ink,
                            }}
                          >
                            <span className="material-symbols-outlined text-[16px]">
                              {card.icon}
                            </span>
                          </span>
                        </div>
                        <h3
                          className="d2-display text-lg font-bold leading-snug"
                          style={{ color: 'var(--d2-text-main)' }}
                        >
                          <ExpandableAiText
                            text={card.headline}
                            max={62}
                            title={card.title}
                            eyebrow={targetObj.label}
                            reason={card.reason}
                            tone="crimson"
                            fullMarkdown={card.headline}
                          />
                        </h3>
                      </div>

                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        {card.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                            style={{
                              backgroundColor: 'rgba(255,255,255,0.9)',
                              color: 'var(--d2-text-main)',
                            }}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {/* ROW 3: Compact Action Footer Bar */}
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
                  <button
                    type="button"
                    onClick={() => setShowFullNarrative(true)}
                    className="px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border transition-all"
                    style={{
                      backgroundColor: 'var(--d2-tile-blush-bg)',
                      borderColor: 'var(--d2-coral-border)',
                      color: 'var(--d2-tile-blush-icon)',
                    }}
                  >
                    <span className="material-symbols-outlined text-sm">menu_book</span>
                    <span>Full Narrative</span>
                  </button>

                  <button
                    type="button"
                    onClick={onGenerate}
                    disabled={loadingInitial}
                    className="px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border transition-all disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--d2-bg-page)',
                      borderColor: 'var(--d2-coral-border)',
                      color: 'var(--d2-text-secondary)',
                    }}
                  >
                    <span className="material-symbols-outlined text-sm">refresh</span>
                    <span>Regenerate</span>
                  </button>

                  <button
                    type="button"
                    onClick={openChatbotSafely}
                    className="px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border transition-all"
                    style={{
                      backgroundColor: 'var(--d2-success-bg)',
                      borderColor: 'var(--d2-success-border)',
                      color: 'var(--d2-success)',
                    }}
                  >
                    <span>🙏 Ask AI</span>
                  </button>
                </div>
              </section>
            </>
          )}
        </>
      )}

      {/* Full Narrative Modal */}
      {showFullNarrative && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)', backdropFilter: 'blur(6px)' }}
          onClick={() => setShowFullNarrative(false)}
        >
          <div
            role="dialog"
            aria-label={`${targetObj.label} Full Narrative`}
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-[28px] overflow-hidden border shadow-2xl"
            style={{
              backgroundColor: 'var(--d2-bg-card)',
              borderColor: 'var(--d2-coral-border)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-6 py-4 flex items-center justify-between gap-3 shrink-0 border-b"
              style={{
                backgroundColor: 'var(--d2-tile-blush-bg)',
                borderColor: 'var(--d2-coral-border)',
                color: 'var(--d2-text-main)',
              }}
            >
              <div>
                <span
                  className="text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--d2-tile-blush-icon)' }}
                >
                  {targetObj.hindiLabel} · Full Vedic Reading
                </span>
                <h3 className="d2-display text-2xl font-bold mt-0.5" style={{ color: 'var(--d2-text-main)' }}>
                  {targetObj.label} Horoscope
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowFullNarrative(false)}
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer border"
                style={{
                  backgroundColor: 'var(--d2-bg-card)',
                  borderColor: 'var(--d2-coral-border)',
                  color: 'var(--d2-tile-blush-icon)',
                }}
                aria-label="Close narrative"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto d2-scroll-thin flex-1">
              {structuredData ? (
                <StructuredReportView report={structuredData} />
              ) : (
                <div className="markdown-container text-sm leading-relaxed">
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

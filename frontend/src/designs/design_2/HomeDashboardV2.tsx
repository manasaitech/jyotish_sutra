import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import type { UserProfile } from '../../types/profile'
import type { TabCacheItem } from '../../components/dashboard/TabPanel'
import { ALL_TABS, TAB_TO_ROUTE_MAP } from '../../components/dashboard/TabNavigation'
import { isTabEnabled } from '../../config/featureFlags'
import { isTabAllowedForTier } from '../../config/subscriptionConfig'
import { getCurrentTier } from '../../utils/subscriptionManager'
import { getCurrentDashaFromChart } from '../../utils/dashaCalculator'
import { useAuth } from '../../context/AuthContext'
import { useTabReading } from '../../hooks/useTabReading'
import Design2Layout, { capWord, shortSignName } from './Design2Layout'
import KundliCardV2 from './KundliCardV2'
import FloatingJyotishBotV2 from './FloatingJyotishBotV2'
import StructuredReportView from '../../components/dashboard/StructuredReportView'
import PredictionFeedbackCard from '../../components/chat/PredictionFeedbackCard'
import AstroLoader from '../../components/layout/AstroLoader'
import ExpandableAiText from './ExpandableAiText'

interface HomeDashboardV2Props {
  chartData: any
  computed?: any
  birthData: any
  sessionId: string
  userId: string
  apiBaseUrl: string
  profiles?: UserProfile[]
  activeProfileId?: string
  onOpenProfile?: () => void
  onOpenPricing?: () => void
  tabCache: Record<string, TabCacheItem>
  onUpdateCacheByKey: (key: string, item: TabCacheItem) => void
  historyLoaded: boolean
}

type TileMood = 'lavender' | 'gold' | 'mint' | 'blush' | 'rose' | 'coral' | 'royal'

const TILE_MOOD_STYLES: Record<
  TileMood,
  { bg: string; ink: string; sub: string; icon: string }
> = {
  lavender: {
    bg: 'var(--d2-tile-lavender-bg)',
    ink: 'var(--d2-tile-lavender-ink)',
    sub: 'var(--d2-tile-lavender-sub)',
    icon: 'var(--d2-tile-lavender-icon)',
  },
  gold: {
    bg: 'var(--d2-tile-gold-bg)',
    ink: 'var(--d2-tile-gold-ink)',
    sub: 'var(--d2-tile-gold-sub)',
    icon: 'var(--d2-tile-gold-icon)',
  },
  mint: {
    bg: 'var(--d2-tile-mint-bg)',
    ink: 'var(--d2-tile-mint-ink)',
    sub: 'var(--d2-tile-mint-sub)',
    icon: 'var(--d2-tile-mint-icon)',
  },
  blush: {
    bg: 'var(--d2-tile-blush-bg)',
    ink: 'var(--d2-tile-blush-ink)',
    sub: 'var(--d2-tile-blush-sub)',
    icon: 'var(--d2-tile-blush-icon)',
  },
  rose: {
    bg: 'var(--d2-tile-rose-bg)',
    ink: 'var(--d2-tile-rose-ink)',
    sub: 'var(--d2-tile-rose-sub)',
    icon: 'var(--d2-tile-rose-icon)',
  },
  coral: {
    bg: 'var(--d2-tile-coral-bg)',
    ink: 'var(--d2-tile-coral-ink)',
    sub: 'var(--d2-tile-coral-sub)',
    icon: 'var(--d2-tile-coral-icon)',
  },
  royal: {
    bg: 'var(--d2-tile-royal-bg)',
    ink: 'var(--d2-tile-royal-ink)',
    sub: 'var(--d2-tile-royal-sub)',
    icon: 'var(--d2-tile-royal-icon)',
  },
}

const FEATURE_META_MAP: Record<string, { title: string; sub: string; mood: TileMood }> = {
  career: { title: 'Career', sub: 'Work & growth', mood: 'royal' },
  dasha_timeline: { title: 'Dasha', sub: 'Time cycles', mood: 'lavender' },
  marriage: { title: 'Love', sub: 'Partner & bond', mood: 'rose' },
  matching: { title: 'Match', sub: '36-Guna fit', mood: 'blush' },
  health: { title: 'Health', sub: 'Body & vitality', mood: 'mint' },
  food: { title: 'Diet', sub: 'Prakriti meals', mood: 'coral' },
  remedies: { title: 'Remedies', sub: 'Mantras & peace', mood: 'lavender' },
  finance: { title: 'Finance', sub: 'Wealth & gains', mood: 'gold' },
  personality: { title: 'You', sub: 'Core traits', mood: 'royal' },
  spiritual: { title: 'Spiritual', sub: 'Dharma & calm', mood: 'gold' },
  doshas: { title: 'Doshas', sub: 'Karmic checks', mood: 'coral' },
  strategic_insights: { title: 'Decisions', sub: 'Life patterns', mood: 'royal' },
  past_events: { title: 'Events', sub: 'Past timeline', mood: 'lavender' },
  wounds_trauma: { title: 'Healing', sub: 'Inner roots', mood: 'blush' },
  gifts_talents: { title: 'Gifts', sub: 'Innate talents', mood: 'gold' },
  soul_growth: { title: 'Soul', sub: 'Life purpose', mood: 'mint' },
}

function buildDiscoveries(
  chartData: any,
  computed: any,
  birthData: any,
  structuredData: any
) {
  const yogas: any[] = Array.isArray(chartData?.yogas) ? chartData.yogas : []
  const planets = chartData?.raw_positions || chartData?.planets || {}
  const ascSign = chartData?.metadata?.ascendant_sign || chartData?.ascendant_sign || 'Aries'
  const currentDasha = capWord(getCurrentDashaFromChart(chartData, birthData))
  const dashaPlanetObj = planets[currentDasha.toLowerCase()]
  const report = structuredData?.report

  let insight1Title = `${shortSignName(ascSign)} Ascendant Strength`
  let insight1Body = `Your ${shortSignName(ascSign)} Lagna shapes your core direction and natural leadership style.`

  if (yogas.length > 0 && yogas[0]?.name) {
    insight1Title = yogas[0].name
    insight1Body =
      yogas[0].description ||
      yogas[0].effect ||
      `Active ${yogas[0].name} supports steady growth and recognition in your chart.`
  } else if (planets.sun?.sign) {
    insight1Title = `Solar Focus in House ${planets.sun.house || 1}`
    insight1Body = `Sun in ${shortSignName(planets.sun.sign)} channels vitality and visibility through your ${planets.sun.house || 1}th-house pursuits.`
  }

  let insight2Title = `Active ${currentDasha} Mahadasha`
  let insight2Body = dashaPlanetObj?.house
    ? `${currentDasha} in House ${dashaPlanetObj.house} (${shortSignName(dashaPlanetObj.sign)}) guides key decisions and timing right now.`
    : `Current ${currentDasha} chapter sets the overarching pace for your career and personal milestones.`

  if (report?.executiveSummary?.headline) {
    insight2Title = 'Chart Theme Overview'
    insight2Body = report.executiveSummary.headline
  }

  const guidanceList: string[] = []
  if (Array.isArray(report?.overallRecommendations) && report.overallRecommendations.length > 0) {
    report.overallRecommendations.slice(0, 2).forEach((rec: any) => {
      const txt = typeof rec === 'string' ? rec : rec?.action || rec?.title || rec?.description
      if (txt) guidanceList.push(txt)
    })
  }
  if (guidanceList.length === 0) {
    const weakPlanet = computed?.remedy_data?.weak_planets?.[0]
    guidanceList.push(
      `Align major initiatives with your active ${currentDasha} Mahadasha strengths.`
    )
    if (weakPlanet?.display_name) {
      guidanceList.push(
        `Maintain steady grounding routines to support ${weakPlanet.display_name}.`
      )
    } else if (planets.saturn?.house) {
      guidanceList.push(
        `Keep consistent discipline for House ${planets.saturn.house} Saturn responsibilities.`
      )
    } else {
      guidanceList.push('Balance focused work blocks with restorative daily habits.')
    }
  }

  return {
    insight1: { title: insight1Title, body: insight1Body },
    insight2: { title: insight2Title, body: insight2Body },
    guidance: guidanceList.slice(0, 2),
  }
}

export default function HomeDashboardV2({
  chartData,
  computed,
  birthData,
  sessionId,
  userId,
  apiBaseUrl,
  profiles = [],
  activeProfileId,
  onOpenProfile,
  onOpenPricing,
  tabCache,
  onUpdateCacheByKey,
  historyLoaded,
}: HomeDashboardV2Props) {
  const { user } = useAuth()

  const {
    messages,
    initialReading,
    loadingInitial,
    loadingChat,
    structuredData,
    fetchTabReading,
    handleSendMessage,
  } = useTabReading({
    tab: 'overview',
    chartData,
    birthData,
    sessionId,
    userId,
    apiBaseUrl,
    tabCacheMap: tabCache,
    onUpdateCacheByKey,
  })

  const [showReportModal, setShowReportModal] = useState(false)
  const [featureFilter, setFeatureFilter] = useState<'all' | 'core' | 'deep'>('all')

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || profiles[0]
  const displayName =
    birthData?.fullName ||
    (birthData as any)?.name ||
    activeProfile?.name ||
    chartData?.name ||
    'Seeker'

  const meta = {
    ascendant_sign: chartData?.metadata?.ascendant_sign || chartData?.ascendant_sign || 'Aries',
    moon_sign: chartData?.metadata?.moon_sign || chartData?.moon_sign || 'Cancer',
  }

  const currentTier = getCurrentTier()

  const discoveries = useMemo(
    () => buildDiscoveries(chartData, computed, birthData, structuredData),
    [chartData, computed, birthData, structuredData]
  )

  const featureCards = useMemo(
    () => ALL_TABS.filter((t) => t.id !== 'overview' && isTabEnabled(t.id)),
    []
  )

  const DEEP_MODULE_IDS = new Set([
    'strategic_insights',
    'past_events',
    'wounds_trauma',
    'gifts_talents',
    'soul_growth',
    'doshas',
    'spiritual',
  ])

  const visibleFeatureCards = useMemo(() => {
    if (featureFilter === 'core') {
      return featureCards.filter((t) => !DEEP_MODULE_IDS.has(t.id))
    }
    if (featureFilter === 'deep') {
      return featureCards.filter((t) => DEEP_MODULE_IDS.has(t.id))
    }
    return featureCards
  }, [featureCards, featureFilter])

  const filteredMessages = messages.filter(
    (m) => !(m.role === 'user' && (m.content || m.text || '').startsWith('Provide a detailed'))
  )

  const handleOpenFullReport = () => {
    setShowReportModal(true)
    if (!initialReading && !loadingInitial && historyLoaded) {
      const canGenerate =
        currentTier !== 'free' || (user?.predictionRequestsUsed || 0) < 3
      if (canGenerate) {
        fetchTabReading()
      }
    }
  }

  const dashaEndYear =
    chartData?.current_dasha_end_date ||
    chartData?.dasha?.current_mahadasha?.end_date ||
    chartData?.computed?.dasha?.current_mahadasha?.end_date

  return (
    <Design2Layout
      activeTab="overview"
      chartData={chartData}
      computed={computed}
      birthData={birthData}
      apiBaseUrl={apiBaseUrl}
      profiles={profiles}
      activeProfileId={activeProfileId}
      onOpenProfile={onOpenProfile}
      onOpenPricing={onOpenPricing}
      viewportLocked={true}
      showHeaderVitals={false}
    >
      {/* 3-Column Smooth Bento Grid */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-5">
        {/* Col 1: Lagna Chart + 9 Grahas Toggle + Chart Details */}
        <div className="lg:col-span-4 min-h-0 flex flex-col">
          <KundliCardV2 chartData={chartData} birthData={birthData} computed={computed} />
        </div>

        {/* Col 2: Key Discoveries */}
        <section
          className="lg:col-span-4 min-h-0 d2-card p-5 flex flex-col justify-between gap-3"
          aria-label="Key Discoveries"
        >
          <div className="flex items-center justify-between gap-2 shrink-0">
            <h2
              className="d2-display text-xl font-bold truncate"
              style={{ color: 'var(--d2-text-main)' }}
            >
              Key Discoveries
            </h2>
            {dashaEndYear && (
              <span
                className="text-xs font-semibold px-3 py-0.5 rounded-full shrink-0"
                style={{
                  backgroundColor: 'var(--d2-accent-soft)',
                  color: 'var(--d2-text-main)',
                }}
              >
                Until {String(dashaEndYear).slice(0, 7)}
              </span>
            )}
          </div>

          <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto d2-scroll-thin">
            <div
              className="p-4 rounded-3xl border transition-colors"
              style={{
                backgroundColor: 'var(--d2-bg-subtle)',
                borderColor: 'var(--d2-border-subtle)',
              }}
            >
              <div className="text-sm font-bold" style={{ color: 'var(--d2-text-main)' }}>
                {discoveries.insight1.title}
              </div>
              <p className="text-sm mt-1 leading-snug" style={{ color: 'var(--d2-text-secondary)' }}>
                <ExpandableAiText
                  text={discoveries.insight1.body}
                  max={125}
                  title={discoveries.insight1.title}
                  eyebrow="Key Discovery · Current Chart"
                />
              </p>
            </div>

            <div
              className="p-4 rounded-3xl border transition-colors"
              style={{
                backgroundColor: 'var(--d2-bg-subtle)',
                borderColor: 'var(--d2-border-subtle)',
              }}
            >
              <div className="text-sm font-bold" style={{ color: 'var(--d2-text-main)' }}>
                {discoveries.insight2.title}
              </div>
              <p className="text-sm mt-1 leading-snug" style={{ color: 'var(--d2-text-secondary)' }}>
                <ExpandableAiText
                  text={discoveries.insight2.body}
                  max={125}
                  title={discoveries.insight2.title}
                  eyebrow="Key Discovery · Active Pattern"
                />
              </p>
            </div>

            <div
              className="p-4 rounded-3xl border"
              style={{
                backgroundColor: 'var(--d2-success-bg)',
                borderColor: 'var(--d2-success-border)',
                color: 'var(--d2-success)',
              }}
            >
              <div className="text-xs font-bold uppercase tracking-wide mb-1">
                Top Guidance
              </div>
              <ul className="text-sm space-y-1 font-medium leading-snug">
                {discoveries.guidance.map((line, i) => (
                  <li key={i}>
                    •{' '}
                    <ExpandableAiText
                      text={line}
                      max={105}
                      title="Top Vedic Guidance"
                      eyebrow="Home Overview"
                      tone="mint"
                    />
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenFullReport}
            className="w-full py-2.5 px-4 rounded-full text-sm font-bold cursor-pointer transition-all hover:opacity-90 shrink-0 border"
            style={{
              backgroundColor: 'var(--d2-accent-soft)',
              borderColor: 'var(--d2-accent-border)',
              color: 'var(--d2-text-main)',
            }}
          >
            View full report
          </button>
        </section>

        {/* Col 3: Clean Color-Blocked Feature Tile Grid */}
        <section
          className="lg:col-span-4 min-h-0 d2-card p-5 flex flex-col justify-between gap-2.5"
          aria-label="Explore All Features"
        >
          <div className="flex items-center justify-between gap-2 shrink-0 flex-wrap">
            <h2
              className="d2-display text-xl font-bold truncate"
              style={{ color: 'var(--d2-text-main)' }}
            >
              Explore Features
            </h2>

            <div
              className="inline-flex p-0.5 rounded-full border gap-0.5"
              style={{ backgroundColor: 'var(--d2-bg-page)', borderColor: 'var(--d2-border)' }}
              role="group"
              aria-label="Filter modules"
            >
              {(
                [
                  { id: 'all', label: `All (${featureCards.length})` },
                  { id: 'core', label: 'Core' },
                  { id: 'deep', label: 'Karma & AI' },
                ] as const
              ).map((f) => {
                const active = featureFilter === f.id
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFeatureFilter(f.id)}
                    className="px-2.5 py-0.5 rounded-full text-xs font-semibold cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--d2-primary)' : 'transparent',
                      color: active ? 'var(--d2-text-on-primary)' : 'var(--d2-text-secondary)',
                    }}
                  >
                    {f.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto d2-scroll-thin pr-1">
            <div className="grid grid-cols-2 gap-3 pb-1">
              {visibleFeatureCards.map((tabItem) => {
                const route = TAB_TO_ROUTE_MAP[tabItem.id]
                const to = route ? `/dashboard/${route}` : '/dashboard'
                const allowed = isTabAllowedForTier(tabItem.id, currentTier)
                const meta = FEATURE_META_MAP[tabItem.id] || {
                  title: tabItem.label,
                  sub: tabItem.description,
                  mood: 'lavender' as TileMood,
                }
                const theme = TILE_MOOD_STYLES[meta.mood]

                return (
                  <Link
                    key={tabItem.id}
                    to={to}
                    className="p-4 rounded-[22px] no-underline flex flex-col justify-between gap-4 min-h-[122px] transition-all hover:-translate-y-0.5"
                    style={{
                      backgroundColor: theme.bg,
                      color: theme.ink,
                      boxShadow: 'var(--d2-shadow-card)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="material-symbols-outlined text-[26px] leading-none"
                        style={{ color: theme.icon }}
                      >
                        {tabItem.icon}
                      </span>
                      {!allowed && (
                        <span
                          className="material-symbols-outlined text-sm shrink-0 opacity-80"
                          style={{ color: theme.sub }}
                          title="Requires higher plan"
                        >
                          lock
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 pt-1">
                      <div
                        className="text-[17px] sm:text-[18px] font-bold tracking-tight leading-tight truncate"
                        style={{ color: theme.ink }}
                      >
                        {meta.title}
                      </div>
                      <p
                        className="text-xs font-medium leading-snug mt-1 truncate"
                        style={{ color: theme.sub }}
                      >
                        {meta.sub}
                      </p>
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Shared Floating Circular Bot ("Hare Krishna 🙏") */}
      <FloatingJyotishBotV2
        tab="overview"
        tabName="Overview"
        sessionId={sessionId}
        userId={userId}
        birthData={birthData}
        messages={filteredMessages}
        loading={loadingChat}
        onSendMessage={handleSendMessage}
        onOpenPricing={onOpenPricing}
      />

      {/* Full Horoscope Report Modal */}
      {showReportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(31, 27, 58, 0.5)' }}
          onClick={() => setShowReportModal(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[88vh] rounded-[28px] border flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--d2-bg-card)',
              borderColor: 'var(--d2-border)',
              boxShadow: 'var(--d2-shadow-elevated)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-6 py-4 border-b flex items-center justify-between shrink-0"
              style={{ borderColor: 'var(--d2-border)' }}
            >
              <div>
                <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
                  Full Horoscope Report
                </h3>
                <p className="text-xs" style={{ color: 'var(--d2-text-secondary)' }}>
                  {displayName} · {shortSignName(meta.ascendant_sign)} Lagna ·{' '}
                  {shortSignName(meta.moon_sign)} Moon
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="px-3.5 py-1.5 rounded-full border text-xs font-bold cursor-pointer"
                style={{
                  borderColor: 'var(--d2-border)',
                  color: 'var(--d2-text-main)',
                }}
              >
                Close
              </button>
            </div>

            <div className="p-6 overflow-y-auto d2-scroll-thin space-y-4">
              {loadingInitial ? (
                <AstroLoader
                  fullscreen={false}
                  size="md"
                  message="Preparing your complete Vedic Horoscope Report..."
                />
              ) : initialReading ? (
                <>
                  {structuredData ? (
                    <StructuredReportView report={structuredData} />
                  ) : (
                    <div className="text-sm d2-markdown" style={{ color: 'var(--d2-text-main)' }}>
                      <ReactMarkdown>{initialReading}</ReactMarkdown>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => fetchTabReading()}
                      className="px-4 py-2 rounded-full border text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: 'var(--d2-bg-subtle)',
                        borderColor: 'var(--d2-border)',
                        color: 'var(--d2-text-main)',
                      }}
                    >
                      Regenerate Report
                    </button>
                  </div>

                  <PredictionFeedbackCard
                    tab="overview"
                    userPrompt="Initial Overview Horoscope Analysis"
                    aiResponse={initialReading}
                    birthData={birthData}
                    userId={userId}
                    sessionId={sessionId}
                  />
                </>
              ) : (
                <div className="py-8 text-center space-y-4">
                  <p className="text-sm" style={{ color: 'var(--d2-text-secondary)' }}>
                    Generate your full personalized Vedic overview report powered by your live
                    planetary chart.
                  </p>
                  <button
                    type="button"
                    onClick={() => fetchTabReading()}
                    className="px-6 py-3 rounded-full text-sm font-bold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--d2-primary)',
                      color: 'var(--d2-text-on-primary)',
                    }}
                  >
                    Generate Full Report
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Design2Layout>
  )
}

import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import type { UserProfile } from '../../types/profile'
import type { TabCacheItem } from '../../components/dashboard/TabPanel'
import { ALL_TABS, TAB_TO_ROUTE_MAP } from '../../components/dashboard/TabNavigation'
import { isTabEnabled } from '../../config/featureFlags'
import { isTabAllowedForTier } from '../../config/subscriptionConfig'
import { getCurrentTier } from '../../utils/subscriptionManager'
import { useAuth } from '../../context/AuthContext'
import { useTabReading } from '../../hooks/useTabReading'
import Design2Layout, { shortSignName } from './Design2Layout'
import KundliCardV2 from './KundliCardV2'
import FloatingJyotishBotV2 from './FloatingJyotishBotV2'
import StructuredReportView from '../../components/dashboard/StructuredReportView'
import PredictionFeedbackCard from '../../components/chat/PredictionFeedbackCard'
import AstroLoader from '../../components/layout/AstroLoader'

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

type TileMood = 'lavender' | 'gold' | 'mint' | 'blush' | 'pink' | 'rose' | 'coral' | 'royal'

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
  pink: {
    bg: 'var(--d2-tile-pink-bg)',
    ink: 'var(--d2-tile-pink-ink)',
    sub: 'var(--d2-tile-pink-sub)',
    icon: 'var(--d2-tile-pink-icon)',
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
  year_2027: { title: 'Know Your 2027', sub: 'Aapka 2027 kaisa rahega · Golden month & roadmap', mood: 'gold' },
  career: { title: 'Career', sub: 'Work & growth', mood: 'blush' },
  dasha_timeline: { title: 'Dasha', sub: 'Time cycles', mood: 'lavender' },
  marriage: { title: 'Love', sub: 'Partner & bond', mood: 'pink' },
  matching: { title: 'Match', sub: '36-Guna fit', mood: 'royal' },
  health: { title: 'Health', sub: 'Body & vitality', mood: 'mint' },
  food: { title: 'Diet', sub: 'Prakriti meals', mood: 'blush' },
  remedies: { title: 'Remedies', sub: 'Mantras & care', mood: 'lavender' },
  finance: { title: 'Finance', sub: 'Wealth & gains', mood: 'gold' },
  personality: { title: 'You', sub: 'Core traits', mood: 'royal' },
  doshas: { title: 'Doshas', sub: 'Karmic checks', mood: 'mint' },
  strategic_insights: { title: 'Decisions', sub: 'Life patterns', mood: 'blush' },
  wounds_trauma: { title: 'Healing', sub: 'Inner roots', mood: 'lavender' },
  gifts_talents: { title: 'Gifts', sub: 'Innate talents', mood: 'gold' },
  soul_growth: { title: 'Soul', sub: 'Life purpose', mood: 'mint' },
  past_events: { title: 'Events', sub: 'Past timeline', mood: 'coral' },
  spiritual: { title: 'Spiritual', sub: 'Dharma & calm', mood: 'lavender' },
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
  const navigate = useNavigate()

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
  const [showGrahaTable, setShowGrahaTable] = useState(false)
  const [featureFilter, setFeatureFilter] = useState<'all' | 'core' | 'deep'>('all')
  const [upgradePrompt, setUpgradePrompt] = useState<{
    title: string
    routeTo: string
    requiresLogin?: boolean
  } | null>(null)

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
    if (!user) {
      setUpgradePrompt({
        title: 'Full Horoscope Report',
        routeTo: '/dashboard',
        requiresLogin: true,
      })
      return
    }
    setShowReportModal(true)
    if (!initialReading && !loadingInitial && historyLoaded) {
      const canGenerate =
        currentTier !== 'free' || (user?.predictionRequestsUsed || 0) < 3
      if (canGenerate) {
        fetchTabReading()
      }
    }
  }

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
      viewportLocked={false}
      showHeaderVitals={false}
      showGrahas={showGrahaTable}
      onToggleGrahas={() => setShowGrahaTable((p) => !p)}
    >
      {/* Clean 2-Column Home Layout: Left Lagna Chart + Right 3-Column Feature Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Col: Lagna Chart + Chart Details + Vitals */}
        <div className="lg:col-span-5 flex flex-col">
          <KundliCardV2
            chartData={chartData}
            birthData={birthData}
            computed={computed}
            showGrahaTable={showGrahaTable}
            onToggleGrahaTable={() => setShowGrahaTable((p) => !p)}
          />
        </div>

        {/* Right Col: Clean 3-Column Color-Blocked Explore Features Card */}
        <section
          className="lg:col-span-7 d2-card p-5 xl:p-6 flex flex-col justify-between gap-4"
          aria-label="Explore All Features"
        >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
              <h2
                className="d2-display text-2xl xl:text-[26px] font-bold leading-tight"
                style={{ color: 'var(--d2-text-main)' }}
              >
                Explore Features
              </h2>
              <button
                type="button"
                onClick={handleOpenFullReport}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full border text-xs font-semibold cursor-pointer transition-all hover:opacity-90"
                style={{
                  backgroundColor: 'var(--d2-accent-soft)',
                  borderColor: 'var(--d2-accent-border)',
                  color: 'var(--d2-text-main)',
                }}
              >
                <span className="material-symbols-outlined text-sm leading-none">auto_awesome</span>
                <span>Full Horoscope</span>
              </button>
            </div>

            <div
              className="inline-flex p-1 rounded-full border gap-0.5"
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
                    className="px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 flex-1 content-start">
            {visibleFeatureCards.map((tabItem) => {
              const route = TAB_TO_ROUTE_MAP[tabItem.id]
              const to = route ? `/dashboard/${route}` : '/dashboard'
              const isFeatured2027 = tabItem.id === 'year_2027'
              const hasPlanAccess = isFeatured2027 || isTabAllowedForTier(tabItem.id, currentTier)
              const hasAccess = Boolean(user) && hasPlanAccess
              const meta = FEATURE_META_MAP[tabItem.id] || {
                title: tabItem.label,
                sub: tabItem.description,
                mood: 'lavender' as TileMood,
              }
              const theme = TILE_MOOD_STYLES[meta.mood]
              const isSolidDark = meta.mood === 'royal' || meta.mood === 'rose'

              const cardInner = (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className="material-symbols-outlined text-[24px] leading-none"
                      style={{ color: theme.icon }}
                    >
                      {tabItem.icon}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isFeatured2027 && (
                        <span
                          className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider"
                          style={{
                            backgroundColor: 'var(--d2-coral)',
                            color: '#FFFFFF',
                          }}
                        >
                          NEW
                        </span>
                      )}

                      {!hasAccess && (
                        <span
                          className="w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: isSolidDark
                              ? 'rgba(255, 255, 255, 0.2)'
                              : 'rgba(255, 255, 255, 0.92)',
                            color: isSolidDark ? '#FFFFFF' : 'var(--d2-text-main)',
                          }}
                          title="Locked — Click to upgrade"
                          aria-label="Locked"
                        >
                          <span className="material-symbols-outlined text-[15px] leading-none">
                            lock
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="min-w-0 pt-1">
                    <div
                      className="text-[16px] sm:text-[17px] font-bold tracking-tight leading-tight truncate"
                      style={{ color: theme.ink }}
                    >
                      {meta.title}
                    </div>
                    <p
                      className="text-xs font-medium leading-snug mt-0.5 truncate"
                      style={{ color: theme.sub }}
                    >
                      {meta.sub}
                    </p>
                  </div>
                </>
              )

              const sharedClassName = `p-3.5 rounded-[20px] no-underline flex flex-col justify-between gap-2.5 min-h-[96px] transition-all hover:-translate-y-0.5 ${
                isFeatured2027 ? 'sm:col-span-2' : ''
              }`

              if (!hasAccess) {
                const needsLogin = !user
                return (
                  <button
                    key={tabItem.id}
                    type="button"
                    onClick={() =>
                      setUpgradePrompt({
                        title: meta.title,
                        routeTo: to,
                        requiresLogin: needsLogin,
                      })
                    }
                    className={`${sharedClassName} text-left cursor-pointer`}
                    style={{
                      backgroundColor: theme.bg,
                      color: theme.ink,
                      boxShadow: 'var(--d2-shadow-card)',
                    }}
                  >
                    {cardInner}
                  </button>
                )
              }

              return (
                <Link
                  key={tabItem.id}
                  to={to}
                  className={sharedClassName}
                  style={{
                    backgroundColor: theme.bg,
                    color: theme.ink,
                    boxShadow: 'var(--d2-shadow-card)',
                  }}
                >
                  {cardInner}
                </Link>
              )
            })}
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

      {/* Upgrade Prompt Modal when user clicks a locked feature card */}
      {upgradePrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.5)' }}
          onClick={() => setUpgradePrompt(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Upgrade to unlock ${upgradePrompt.title}`}
            className="w-full max-w-md rounded-[28px] border p-6 space-y-4 d2-pop-in"
            style={{
              backgroundColor: 'var(--d2-bg-card)',
              borderColor: 'var(--d2-border)',
              boxShadow: 'var(--d2-shadow-elevated)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="w-11 h-11 rounded-2xl inline-flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--d2-accent-soft)',
                    color: 'var(--d2-coral)',
                  }}
                >
                  <span className="material-symbols-outlined text-2xl">lock</span>
                </span>
                <div>
                  <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
                    {upgradePrompt.requiresLogin
                      ? `Sign in to Open ${upgradePrompt.title}`
                      : `Upgrade to Unlock ${upgradePrompt.title}`}
                  </h3>
                  <p className="text-xs font-medium mt-0.5" style={{ color: 'var(--d2-text-secondary)' }}>
                    {upgradePrompt.requiresLogin
                      ? 'Your Free Kundli chart & birth details will carry over automatically as soon as you sign in.'
                      : 'Upgrade your plan to unlock full insights and AI consultation for this module.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUpgradePrompt(null)}
                className="w-8 h-8 rounded-full border inline-flex items-center justify-center cursor-pointer"
                style={{ borderColor: 'var(--d2-border)', color: 'var(--d2-text-secondary)' }}
                aria-label="Close upgrade prompt"
              >
                <span className="material-symbols-outlined text-base">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              {upgradePrompt.requiresLogin ? (
                <button
                  type="button"
                  onClick={() => {
                    const target = upgradePrompt.routeTo || '/dashboard'
                    setUpgradePrompt(null)
                    navigate(`/login?redirect=${encodeURIComponent(target)}`)
                  }}
                  className="w-full py-2.5 px-4 rounded-full text-sm font-bold cursor-pointer transition-all hover:opacity-95 flex items-center justify-center gap-2"
                  style={{
                    backgroundColor: 'var(--d2-primary)',
                    color: 'var(--d2-text-on-primary)',
                    boxShadow: 'var(--d2-shadow-pill)',
                  }}
                >
                  <span className="material-symbols-outlined text-base">login</span>
                  <span>Sign In / Create Account</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setUpgradePrompt(null)
                    if (onOpenPricing) {
                      onOpenPricing()
                    } else {
                      navigate('/pricing')
                    }
                  }}
                  className="w-full py-2.5 px-4 rounded-full text-sm font-bold cursor-pointer transition-all hover:opacity-95"
                  style={{
                    backgroundColor: 'var(--d2-primary)',
                    color: 'var(--d2-text-on-primary)',
                    boxShadow: 'var(--d2-shadow-pill)',
                  }}
                >
                  Upgrade Plan
                </button>
              )}
            </div>
          </div>
        </div>
      )}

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

import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import KnowYour2027Experience from '../year2027/KnowYour2027Experience'
import { authenticatedFetch } from '../../utils/apiClient'
import type { TabType } from './TabNavigation'
import { ALL_TABS } from './TabNavigation'
import SummaryCards from './SummaryCards'
import TabChat, { type Message } from './TabChat'
import PredictionFeedbackCard from '../chat/PredictionFeedbackCard'
import AnimatedKundliChart from './AnimatedKundliChart'
import PlanetaryTable from './PlanetaryTable'
import RelationshipTargetSelector, { type RelationshipTarget, RELATIONSHIP_TARGETS } from './RelationshipTargetSelector'
import RelationshipScoreCard from './RelationshipScoreCard'
import CareerSubTabNavigation, { type CareerSubTab } from './CareerSubTabNavigation'
import KalaVidyaDashboard from './KalaVidyaDashboard'
import PrashnaDashboardView from './PrashnaDashboardView'
import AstroLoader from '../layout/AstroLoader'
import PersonalityDashboard from './PersonalityDashboard'
import RemediesDashboard from './RemediesDashboard'
import DoshaDashboard from './DoshaDashboard'
import LockedTabOverlay from './LockedTabOverlay'
import LifePatternDashboard from './LifePatternDashboard'
import PastEventsDashboard from './PastEventsDashboard'
import KundliMatchingView from '../matching/KundliMatchingView'
import DashaTimelineView from '../dasha/DashaTimelineView'
import StructuredReportView from './StructuredReportView'
import DoshasTimelineView from '../doshas/DoshasTimelineView'
import LoveDashboardV2 from '../../designs/design_2/LoveDashboardV2'
import CareerDashboardV2 from '../../designs/design_2/CareerDashboardV2'
import HealthDashboardV2 from '../../designs/design_2/HealthDashboardV2'
import DietDashboardV2 from '../../designs/design_2/DietDashboardV2'
import RemediesDashboardV2 from '../../designs/design_2/RemediesDashboardV2'
import FinanceDashboardV2 from '../../designs/design_2/FinanceDashboardV2'
import PersonalityDashboardV2 from '../../designs/design_2/PersonalityDashboardV2'
import DoshasDashboardV2 from '../../designs/design_2/DoshasDashboardV2'
import LifePatternDashboardV2 from '../../designs/design_2/LifePatternDashboardV2'
import SoulInsightsDashboardV2 from '../../designs/design_2/SoulInsightsDashboardV2'
import type { StructuredReport } from '../../types/structuredReport'
import type { UserProfile } from '../../types/profile'
import { SCIENTIFIC_REFERENCE_LINKS } from '../../config/scientificreference'
import {
  isTabAllowedForTier,
  getRequiredTierForTab,
  isRelationshipTargetAllowed,
  isCareerSubTabAllowed,
} from '../../config/subscriptionConfig'
import { getCurrentTier, hasYear2027Access } from '../../utils/subscriptionManager'
import { useAuth } from '../../context/AuthContext'
import { useDesign } from '../../context/DesignContext'
import { isBentoDesign } from '../../designs/registry'
import { FEATURE_FLAGS } from '../../config/featureFlags'

export interface TabCacheItem {
  initialReading: string
  messages: Message[]
  structuredData?: StructuredReport | null
}

interface TabPanelProps {
  tab: TabType
  chartData: any
  computed?: any
  birthData?: any
  sessionId: string
  userId?: string
  apiBaseUrl: string
  tabCacheMap?: Record<string, TabCacheItem>
  onUpdateCacheByKey?: (key: string, data: TabCacheItem) => void
  onOpenPricing?: () => void
  profiles?: UserProfile[]
  historyLoaded?: boolean
}

export default function TabPanel({
  tab,
  chartData,
  computed,
  birthData,
  sessionId,
  userId,
  apiBaseUrl,
  tabCacheMap = {},
  onUpdateCacheByKey,
  onOpenPricing,
  profiles = [],
  historyLoaded = true,
}: TabPanelProps) {
  const { user, updatePredictionCount } = useAuth()
  const { activeDesign } = useDesign()
  const isBento = isBentoDesign(activeDesign)
  const [relationshipTarget, setRelationshipTarget] = useState<RelationshipTarget>('spouse')
  const [careerSubTab, setCareerSubTab] = useState<CareerSubTab>('overview')
  const [showExtendedDashaAnalysis, setShowExtendedDashaAnalysis] = useState(false)

  const currentTier = getCurrentTier()
  const isTabAllowed = isTabAllowedForTier(tab, currentTier)
  const isTargetAllowed = tab !== 'marriage' || isRelationshipTargetAllowed(relationshipTarget, currentTier)
  const isSubTabAllowed = tab !== 'career' || isCareerSubTabAllowed(careerSubTab, currentTier)

  const isAllowed = isTabAllowed && isTargetAllowed && isSubTabAllowed

  // Freemium gating: non-overview tabs on free tier show curiosity prompts (except matching, doshas, and 2027 interactive roadmap)
  const isFreemiumGated = FEATURE_FLAGS.freePredictionLimitEnabled &&
    currentTier === 'free' &&
    tab !== 'matching' &&
    tab !== 'doshas' &&
    tab !== 'year_2027'

  // Auto-select first allowed relationship target if current choice is locked for user's tier
  useEffect(() => {
    if (tab === 'marriage' && !isRelationshipTargetAllowed(relationshipTarget, currentTier)) {
      const allowedTarget = RELATIONSHIP_TARGETS.find((t) => isRelationshipTargetAllowed(t.id, currentTier))
      if (allowedTarget) {
        setRelationshipTarget(allowedTarget.id)
      }
    }
  }, [tab, currentTier])

  const tabConfig = ALL_TABS.find((t) => t.id === tab) || { label: tab }

  // Compute unique key for granular per-profile caching (prevents profile data leaks)
  const getCacheKey = () => {
    const profilePrefix = userId ? `${userId}_` : ''
    if (tab === 'marriage') return `${profilePrefix}marriage_${relationshipTarget}`
    if (tab === 'career') return `${profilePrefix}career_${careerSubTab}`
    return `${profilePrefix}${tab}`
  }

  const cacheKey = getCacheKey()
  const fallbackKey = `${userId ? `${userId}_` : ''}${tab}`
  const cachedItem = tabCacheMap[cacheKey] || tabCacheMap[fallbackKey]

  const [messages, setMessages] = useState<Message[]>(cachedItem?.messages || [])
  const [initialReading, setInitialReading] = useState<string>(cachedItem?.initialReading || '')
  const [loadingInitial, setLoadingInitial] = useState<boolean>(false)
  const [loadingChat, setLoadingChat] = useState<boolean>(false)
  const [structuredData, setStructuredData] = useState<StructuredReport | null>(cachedItem?.structuredData || null)

  // Sync state if cached item exists, cache key changes, or tabCacheMap hydrates from backend
  useEffect(() => {
    if (!isAllowed || tab === 'matching' || tab === 'doshas' || tab === 'year_2027') return

    const currentKey = getCacheKey()
    const fbKey = `${userId ? `${userId}_` : ''}${tab}`
    const existing = tabCacheMap[currentKey] || tabCacheMap[fbKey]

    if (existing) {
      setInitialReading(existing.initialReading || '')
      setMessages(existing.messages || [])
      setStructuredData(existing.structuredData || null)
    } else {
      setInitialReading('')
      setMessages([])
      setStructuredData(null)
    }
    setLoadingInitial(false)
  }, [cacheKey, tab, relationshipTarget, careerSubTab, tabCacheMap, userId])

  const fetchTabReading = async (promptOverride?: string) => {
    setLoadingInitial(true)
    try {
      let queryMsg = promptOverride || `Provide a detailed ${tab} analysis for my horoscope.`
      if (!promptOverride) {
        if (tab === 'marriage') {
          queryMsg = `Provide a detailed ${relationshipTarget} relationship analysis for my horoscope.`
        } else if (tab === 'career' && careerSubTab === 'kala_vidya') {
          queryMsg = 'Provide a detailed 64 Kalas, Vidya & Academic Receptivity analysis for my horoscope.'
        } else if (tab === 'strategic_insights') {
          queryMsg = 'Provide a comprehensive strategic overview of my chart — highlight the most important decisions I should be making right now, key timing windows in the next 12 months, and the overall risk/opportunity balance for career, finance, and relationships.'
        } else if (tab === 'past_events') {
          queryMsg = 'Provide a comprehensive discovery of past life events from my chart — identify 5-7 concrete events across education, career, relationships, relocation, and property/wealth that are supported by dasha activations and yoga triggers.'
        }
      }

      const res = await authenticatedFetch(`${apiBaseUrl}/api/tab-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          user_id: userId,
          message: queryMsg,
          tab: tab,
          is_initial: true,
          relationship_type: relationshipTarget,
          sub_tab: careerSubTab,
          birth_details: birthData,
          chart_data: chartData,
        }),
      })

      if (!res.ok) {
        if (res.status === 403) {
          const errData = await res.json().catch(() => ({}))
          throw new Error(errData.detail || 'Access limit reached.')
        }
        throw new Error('Failed to fetch initial reading')
      }
      const data = await res.json()

      const text = data.response || getFallbackReading(tab, chartData)
      setInitialReading(text)
      setMessages([])

      // Update AuthContext if predictionRequestsUsed count was returned
      if (data.prediction_requests_used !== undefined && updatePredictionCount) {
        updatePredictionCount(data.prediction_requests_used)
      }

      // Extract structured JSON report if available
      let structDataObj: StructuredReport | null = null
      if (data.structured && data.structured.report) {
        structDataObj = data.structured as StructuredReport
      }
      setStructuredData(structDataObj)

      if (onUpdateCacheByKey) {
        onUpdateCacheByKey(cacheKey, {
          initialReading: text,
          messages: [],
          structuredData: structDataObj
        })
      }
    } catch (err: any) {
      console.error('Failed to load tab reading:', err)
      alert(err.message || 'An error occurred. Please try again.')
    } finally {
      setLoadingInitial(false)
    }
  }

  const handleSendMessage = async (text: string) => {
    const userMsg: Message = {
      id: Math.random().toString(),
      sender: 'user',
      role: 'user',
      content: text,
      text: text,
    }

    const updatedMessages = [...messages, userMsg]
    setMessages(updatedMessages)
    setLoadingChat(true)

    try {
      const res = await authenticatedFetch(`${apiBaseUrl}/api/tab-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          user_id: userId,
          message: text,
          tab: tab,
          is_initial: false,
          relationship_type: relationshipTarget,
          sub_tab: careerSubTab,
          birth_details: birthData,
          chart_data: chartData,
        }),
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || 'Failed to send message')
      }
      const data = await res.json()

      // Update AuthContext if predictionRequestsUsed count was returned
      if (data.prediction_requests_used !== undefined && updatePredictionCount) {
        updatePredictionCount(data.prediction_requests_used)
      }

      const assistantMsg: Message = {
        id: Math.random().toString(),
        sender: 'assistant',
        role: 'assistant',
        content: data.response,
        text: data.response,
      }

      const finalMessages = [...updatedMessages, assistantMsg]
      setMessages(finalMessages)

      if (onUpdateCacheByKey) {
        onUpdateCacheByKey(cacheKey, { initialReading, messages: finalMessages, structuredData })
      }
    } catch (err: any) {
      console.error('Chat error:', err)
      const errorMsg: Message = {
        id: Math.random().toString(),
        sender: 'assistant',
        role: 'assistant',
        content: err.message || '🙏 I encountered an error while analyzing your question. Please try again.',
        text: err.message || '🙏 I encountered an error while analyzing your question. Please try again.',
      }
      setMessages((prev) => [...prev, errorMsg])
    } finally {
      setLoadingChat(false)
    }
  }

  // Render Main Locked Tab Overlay only if user's subscription tier does not allow the entire top-level tab
  if (!isTabAllowed) {
    return (
      <LockedTabOverlay
        requiredTier={getRequiredTierForTab(tab)}
        tabLabel={tabConfig.label}
        onUpgrade={() => {
          if (onOpenPricing) onOpenPricing()
        }}
      />
    )
  }

  const getDisplayTitle = () => {
    if (tab === 'marriage') {
      const targetObj = RELATIONSHIP_TARGETS.find((t) => t.id === relationshipTarget)
      return targetObj ? targetObj.label : 'Relationships'
    }
    if (tab === 'career' && careerSubTab === 'kala_vidya') {
      return '64 Kalas & Receptivity'
    }
    if (tab === 'doshas') {
      return 'Vedic Doshas'
    }
    if (tab === 'strategic_insights') {
      return 'Life Pattern Intelligence'
    }
    if (tab === 'past_events') {
      return 'Past Events'
    }
    const config = ALL_TABS.find((t) => t.id === tab)
    if (config) {
      return config.label
    }
    return tab.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
  }

  const displayTitle = getDisplayTitle()
  const scientificLink = tab !== 'marriage' ? SCIENTIFIC_REFERENCE_LINKS[tab] : null

  if (tab === 'year_2027') {
    return (
      <div className="space-y-6">
        <KnowYour2027Experience
          apiBaseUrl={apiBaseUrl}
          dashboardBirthData={birthData}
          dashboardChartData={chartData}
          dashboardProfiles={profiles}
          embeddedInDashboard={true}
        />
        {isBento && (
          <TabChat
            tab={tab}
            tabName={displayTitle}
            sessionId={sessionId}
            userId={userId}
            birthData={birthData}
            messages={messages.filter(m => !(m.role === 'user' && (m.content || m.text || '').startsWith('Provide a detailed')))}
            loading={loadingChat}
            onSendMessage={handleSendMessage}
            onOpenPricing={onOpenPricing}
          />
        )}
      </div>
    )
  }

  const renderMainContent = () => {
    if (tab === 'matching' || tab === 'doshas') return null

    if (!isTargetAllowed || !isSubTabAllowed) {
      return (
        <LockedTabOverlay
          requiredTier="pro"
          tabLabel={
            !isSubTabAllowed
              ? '64 Kalas & Receptivity'
              : `${relationshipTarget.charAt(0).toUpperCase() + relationshipTarget.slice(1)} Relationship Engine`
          }
          onUpgrade={() => {
            if (onOpenPricing) onOpenPricing()
          }}
        />
      )
    }

    return (
      <>
        {/* SummaryCards (compact single-strip for Career under design_2) */}
        {!(isBento && tab === 'dasha_timeline') && (
          <SummaryCards
            tab={tab}
            chartData={chartData}
            computed={computed}
            birthData={birthData}
            structuredData={structuredData}
            compact={isBento && tab === 'career' && Boolean(structuredData)}
          />
        )}

        {/* Overview Tab Features */}
        {tab === 'overview' && (
          <>
            {!isBento && (
              <Link
                to="/dashboard/2027"
                className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl border-2 border-amber-300 bg-gradient-to-r from-[#FFF6D6] via-[#FFF9E6] to-[#FEF0C3] shadow-sm hover:shadow-md transition-all no-underline group"
              >
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold uppercase tracking-wider">
                    <span className="material-symbols-outlined text-xs">
                      {hasYear2027Access(currentTier) ? 'event_upcoming' : 'lock'}
                    </span>
                    <span>
                      {hasYear2027Access(currentTier)
                        ? 'Open · 2027 Annual Roadmap'
                        : '₹89 Unlock · Free for Paid Plans'}
                    </span>
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-amber-950 leading-tight">
                    Know Your Year: Aapka 2027 Kaisa Rahega
                  </h3>
                  <p className="text-xs sm:text-sm text-amber-900/80 font-medium">
                    Unlock your 2027 Vibe Score, Golden Month, Sade Sati check & month-by-month roadmap in English or Hinglish.
                  </p>
                </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
                    <Link
                      to="/dashboard/2027?sample=1"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-white border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-50 no-underline"
                    >
                      <span className="material-symbols-outlined text-sm">visibility</span>
                      <span>Free Sample</span>
                    </Link>
                    <span className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-primary text-white text-xs font-bold uppercase tracking-wider group-hover:scale-[1.02] transition-transform">
                      <span>Open 2027 Report</span>
                      <span className="material-symbols-outlined text-base">arrow_forward</span>
                    </span>
                  </div>
              </Link>
            )}
            {chartData?.mode === 'prashna' ? (
              <PrashnaDashboardView chartData={chartData} />
            ) : (
              <div className="space-y-6 mb-6">
                <AnimatedKundliChart chartData={chartData} />
                <PlanetaryTable chartData={chartData} />
              </div>
            )}
          </>
        )}

        {/* Marriage Tab Score Card */}
        {tab === 'marriage' && (
          <RelationshipScoreCard
            target={relationshipTarget}
            chartData={chartData}
          />
        )}

        {/* Career Sub-Tab Dashboards */}
        {tab === 'career' && careerSubTab === 'kala_vidya' && (
          <KalaVidyaDashboard chartData={chartData} />
        )}

        {/* Personality Tab Temperaments Dashboard */}
        {tab === 'personality' && (
          <PersonalityDashboard chartData={chartData} computed={computed} />
        )}

        {/* Remedies Tab Dashboard */}
        {tab === 'remedies' && (
          <RemediesDashboard chartData={chartData} computed={computed} birthData={birthData} />
        )}

        {/* Life Pattern Intelligence Tab Dashboard */}
        {tab === 'strategic_insights' && (
          <LifePatternDashboard
            chartData={chartData}
            userId={userId}
            apiBaseUrl={apiBaseUrl}
            onAskQuestion={(q) => handleSendMessage(q)}
          />
        )}

        {/* Past Events Tab Dashboard */}
        {tab === 'past_events' && (
          <PastEventsDashboard
            chartData={chartData}
            onAskQuestion={(q) => handleSendMessage(q)}
          />
        )}

        {/* Tab AI Initial Reading Card */}
        {(() => {
          const isDesign2Structured =
            isBento &&
            Boolean(initialReading) &&
            Boolean(structuredData) &&
            (tab as string) !== 'doshas'

          const containerClass = isDesign2Structured
            ? 'relative space-y-4'
            : isFreemiumGated && !initialReading && messages.length === 0 && !loadingInitial
              ? 'relative rounded-3xl p-6 sm:p-8 border border-primary/20 shadow-lg overflow-hidden glass min-h-[460px] flex flex-col justify-between'
              : 'relative rounded-3xl p-6 sm:p-8 border border-primary/20 shadow-lg overflow-hidden glass'

          const containerStyle = isDesign2Structured
            ? undefined
            : { backdropFilter: 'blur(20px)', boxShadow: '0px 15px 35px rgba(230, 126, 34, 0.08)' }

          return (!(isBento && tab === 'dasha_timeline') || showExtendedDashaAnalysis) && (
            <div id="dasha-full-horoscope-report" className={containerClass} style={containerStyle}>
              {/* Ambient orange glow for glassmorphism (design_1 & non-structured fallback) */}
              {!isDesign2Structured && (
                <div className="absolute -bottom-24 left-1/2 -translate-x-1/2 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none z-0" />
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 relative z-10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-primary-fixed rounded-2xl flex items-center justify-center text-primary font-bold shadow-xs shrink-0">
                    <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>
                      auto_awesome
                    </span>
                  </div>
                  <div>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-primary">
                      {displayTitle} Horoscope Analysis
                    </h3>
                    <p className="text-xs text-on-surface-variant">Personalized Vedic Insights & Guidance</p>
                  </div>
                </div>
                {scientificLink && (
                  <a
                    href={scientificLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary/10 hover:bg-primary/20 text-primary hover:text-primary-container rounded-xl text-xs font-semibold shadow-xs transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer self-start sm:self-auto border border-primary/25"
                  >
                    <span className="material-symbols-outlined text-base">science</span>
                    <span>Scientific explanation for these predictions</span>
                  </a>
                )}
              </div>

              {loadingInitial ? (
                <div className="py-8 relative z-10">
                  <AstroLoader
                    fullscreen={false}
                    size="md"
                    message="Consulting Vedic Ephemeris & Reading Planetary Alignments..."
                  />
                </div>
              ) : !initialReading ? (
                /* History still loading from backend — show loading spinner, NOT "Generate" */
                !historyLoaded ? (
                  <div className="py-8 relative z-10">
                    <AstroLoader
                      fullscreen={false}
                      size="md"
                      message="Restoring your saved predictions..."
                    />
                  </div>
                ) : isFreemiumGated && messages.length === 0 ? (
                  // Glassmorphic lock card body
                  <div className="relative w-full flex-1 flex flex-col justify-between min-h-[300px] z-10">
                    {/* 1. Blurred Mock Content */}
                    <div className="relative w-full flex-1 flex flex-col md:flex-row gap-6 py-4 select-none pointer-events-none filter blur-[8px] opacity-35">
                      <div className="flex-1 space-y-4">
                        <div className="space-y-2">
                          <div className="h-4 bg-on-background/80 rounded w-1/4" />
                          <div className="h-3 bg-on-background/60 rounded w-full" />
                          <div className="h-3 bg-on-background/60 rounded w-5/6" />
                          <div className="h-3 bg-on-background/60 rounded w-4/5" />
                        </div>
                        <div className="space-y-2 pt-2">
                          <div className="h-4 bg-on-background/80 rounded w-1/3" />
                          <div className="h-3 bg-on-background/60 rounded w-full" />
                          <div className="h-3 bg-on-background/60 rounded w-11/12" />
                        </div>
                      </div>
                      <div className="w-full md:w-1/3 space-y-4">
                        <div className="h-4 bg-on-background/80 rounded w-1/2" />
                        <div className="space-y-2">
                          <div className="h-3 bg-on-background/60 rounded w-full" />
                          <div className="h-3 bg-on-background/60 rounded w-full" />
                          <div className="h-3 bg-on-background/60 rounded w-full" />
                        </div>
                      </div>
                    </div>

                    {/* 2. Absolute Gated Overlay (centered) */}
                    <div className="absolute inset-0 flex items-center justify-center p-4">
                      <div className="text-center space-y-5 max-w-md mx-auto">
                        <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/25 mx-auto flex items-center justify-center text-primary shadow-xs" style={{ boxShadow: '0 0 15px rgba(230,126,34,0.15)' }}>
                          <span className="material-symbols-outlined text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>lock</span>
                        </div>
                        <div className="space-y-2.5">
                          <h4 className="text-lg sm:text-xl font-bold font-display text-on-background">Unlock Your {displayTitle} Analysis</h4>
                          <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed font-sans font-normal">
                            Your personalized {displayTitle.toLowerCase()} insights are ready. Use 1 free query to reveal your complete analysis.
                          </p>
                          <p className="text-xs font-semibold text-primary uppercase tracking-wider font-sans mt-3">
                            Free Queries Remaining: {Math.max(0, 3 - (user?.predictionRequestsUsed || 0))} / 3
                          </p>
                        </div>

                        {user?.predictionRequestsUsed && user.predictionRequestsUsed >= 3 ? (
                          <div className="bg-primary/10 border border-primary/25 rounded-2xl p-5 text-center space-y-3.5 max-w-md mx-auto pointer-events-auto">
                            <p className="text-xs sm:text-sm font-semibold text-primary leading-relaxed font-sans">
                              You've used your 3 free predictions. Upgrade to continue exploring Jyotisha Sutra.
                            </p>
                            <button
                              onClick={onOpenPricing}
                              className="w-full px-6 py-3 bg-primary hover:bg-primary/90 text-white rounded-xl font-bold text-xs transition-all cursor-pointer shadow-md tracking-wider uppercase"
                            >
                              Upgrade Plan
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => fetchTabReading()}
                            className="px-6 py-3.5 bg-primary hover:bg-primary/90 text-white rounded-xl font-bold text-xs sm:text-sm transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer shadow-md inline-flex items-center gap-2 tracking-wider uppercase pointer-events-auto"
                          >
                            <span className="material-symbols-outlined text-base">bolt</span>
                            <span>Generate {displayTitle} Prediction</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  // Standard card (free/overview/unrestricted)
                  <div className="py-8 text-center space-y-6 max-w-lg mx-auto animate-fade-in-up relative z-10">
                    <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/20 mx-auto flex items-center justify-center text-primary shadow-xs">
                      <span className="material-symbols-outlined text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>auto_awesome</span>
                    </div>
                    <div className="space-y-2">
                      <h4 className="text-lg sm:text-xl font-bold font-display text-on-background">Unlock Your {displayTitle} Analysis</h4>
                      <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed font-sans font-light">
                        Receive a detailed Vedic reading analyzing your planetary configurations, house activations, and customized guidance for this domain.
                      </p>
                    </div>
                    <button
                      onClick={() => fetchTabReading()}
                      className="px-6 py-3.5 bg-primary hover:bg-primary/90 text-white rounded-xl font-bold text-xs sm:text-sm transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer shadow-md inline-flex items-center gap-2 tracking-wider uppercase"
                    >
                      <span className="material-symbols-outlined text-base">bolt</span>
                      <span>Generate {displayTitle} Prediction</span>
                    </button>
                  </div>
                )
              ) : (
                <div className="relative z-10">
                  {/* Render structured report if available, otherwise fall back to markdown */}
                  {structuredData ? (
                    (tab as string) === 'doshas' ? (
                      <DoshaDashboard report={structuredData as any} />
                    ) : (
                      <StructuredReportView report={structuredData} />
                    )
                  ) : (
                    <div className="markdown-container text-sm leading-relaxed text-on-background">
                      <ReactMarkdown>{initialReading}</ReactMarkdown>
                    </div>
                  )}

                  {/* Regenerate Prediction Button */}
                  <div className="flex justify-end mt-4 mb-2">
                    <button
                      onClick={() => fetchTabReading()}
                      disabled={loadingInitial}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-variant/40 hover:bg-surface-variant/70 text-on-surface-variant text-xs font-semibold transition-all cursor-pointer border border-outline-variant/50 disabled:opacity-50"
                      title="Generate a fresh prediction (will call AI again)"
                    >
                      <span className="material-symbols-outlined text-sm">refresh</span>
                      <span>Regenerate</span>
                    </button>
                  </div>

                  <PredictionFeedbackCard
                    tab={tab}
                    userPrompt={`Initial ${displayTitle} Horoscope Analysis`}
                    aiResponse={initialReading}
                    birthData={birthData}
                    userId={userId}
                    sessionId={sessionId}
                  />
                </div>
              )}
            </div>
          )
        })()}

        {/* Tab Dedicated Chat Section (hidden behind login window for unauthenticated users) */}
        {user ? (
          <TabChat
            tab={tab}
            tabName={displayTitle}
            sessionId={sessionId}
            userId={userId}
            birthData={birthData}
            messages={messages.filter(m => !(m.role === 'user' && (m.content || m.text || '').startsWith('Provide a detailed')))}
            loading={loadingChat}
            onSendMessage={handleSendMessage}
            onOpenPricing={onOpenPricing}
          />
        ) : (
          <div className="bg-surface border border-outline-variant/60 rounded-3xl p-6 text-center space-y-3 shadow-xs">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-2xl">lock</span>
            </div>
            <h4 className="font-display text-lg font-bold text-on-surface">Sign in to unlock JyotishaSutra AI Chat</h4>
            <p className="text-xs text-on-surface-variant max-w-md mx-auto">
              Your Free Kundli chart details are saved on this browser and will sync automatically when you sign in.
            </p>
            <Link
              to="/login?redirect=%2Fdashboard"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-white text-xs font-bold no-underline hover:bg-primary/90 transition-all shadow-sm"
            >
              <span className="material-symbols-outlined text-sm">login</span>
              <span>Sign In / Sign Up</span>
            </Link>
          </div>
        )}
      </>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Dasha Timeline Dedicated Tab View */}
      {tab === 'dasha_timeline' && (
        <DashaTimelineView
          sessionId={sessionId}
          userId={userId}
          birthData={birthData}
          chartData={chartData}
          onOpenPricing={onOpenPricing}
          isFullReportOpen={showExtendedDashaAnalysis}
          onOpenFullReport={() => {
            setShowExtendedDashaAnalysis((prev) => {
              const next = !prev
              if (next) {
                setTimeout(() => {
                  document
                    .getElementById('dasha-full-horoscope-report')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }, 80)
              }
              return next
            })
          }}
        />
      )}

      {/* Doshas Dedicated Tab View (design_1) */}
      {!isBento && tab === 'doshas' && isTabAllowed && (
        <DoshasTimelineView
          sessionId={sessionId}
          userId={userId}
          birthData={birthData}
          chartData={chartData}
          apiBaseUrl={apiBaseUrl}
          onOpenPricing={onOpenPricing}
        />
      )}

      {/* Kundli Matching (Gun Milan) Dedicated Tab View */}
      {tab === 'matching' && (
        <KundliMatchingView
          profiles={profiles}
          apiBaseUrl={apiBaseUrl}
          sessionId={sessionId}
        />
      )}

      {/* Design 2 Love & Career Bento Dashboards */}
      {isBento && tab === 'marriage' && isTabAllowed ? (
        <>
          <LoveDashboardV2
            selectedTarget={relationshipTarget}
            onSelectTarget={setRelationshipTarget}
            chartData={chartData}
            birthData={birthData}
            sessionId={sessionId}
            userId={userId}
            apiBaseUrl={apiBaseUrl}
            initialReading={initialReading}
            structuredData={structuredData}
            loadingInitial={loadingInitial}
            historyLoaded={historyLoaded}
            isFreemiumGated={isFreemiumGated}
            freeQueriesUsed={user?.predictionRequestsUsed || 0}
            onGenerate={() => fetchTabReading()}
            onOpenPricing={onOpenPricing}
          />
          <TabChat
            tab={tab}
            tabName={displayTitle}
            sessionId={sessionId}
            userId={userId}
            birthData={birthData}
            messages={messages.filter(m => !(m.role === 'user' && (m.content || m.text || '').startsWith('Provide a detailed')))}
            loading={loadingChat}
            onSendMessage={handleSendMessage}
            onOpenPricing={onOpenPricing}
          />
        </>
      ) : isBento && tab === 'career' && isTabAllowed ? (
        <>
          <CareerDashboardV2
            activeSubTab={careerSubTab}
            onSubTabChange={setCareerSubTab}
            chartData={chartData}
            computed={computed}
            birthData={birthData}
            sessionId={sessionId}
            userId={userId}
            apiBaseUrl={apiBaseUrl}
            initialReading={initialReading}
            structuredData={structuredData}
            loadingInitial={loadingInitial}
            historyLoaded={historyLoaded}
            isFreemiumGated={isFreemiumGated}
            freeQueriesUsed={user?.predictionRequestsUsed || 0}
            onGenerate={() => fetchTabReading()}
            onOpenPricing={onOpenPricing}
          />
          <TabChat
            tab={tab}
            tabName={displayTitle}
            sessionId={sessionId}
            userId={userId}
            birthData={birthData}
            messages={messages.filter(m => !(m.role === 'user' && (m.content || m.text || '').startsWith('Provide a detailed')))}
            loading={loadingChat}
            onSendMessage={handleSendMessage}
            onOpenPricing={onOpenPricing}
          />
        </>
      ) : isBento && tab === 'health' && isTabAllowed ? (
        <>
          <HealthDashboardV2
            chartData={chartData}
            computed={computed}
            birthData={birthData}
            sessionId={sessionId}
            userId={userId}
            apiBaseUrl={apiBaseUrl}
            initialReading={initialReading}
            structuredData={structuredData}
            loadingInitial={loadingInitial}
            historyLoaded={historyLoaded}
            isFreemiumGated={isFreemiumGated}
            freeQueriesUsed={user?.predictionRequestsUsed || 0}
            onGenerate={() => fetchTabReading()}
            onOpenPricing={onOpenPricing}
          />
          <TabChat
            tab={tab}
            tabName={displayTitle}
            sessionId={sessionId}
            userId={userId}
            birthData={birthData}
            messages={messages.filter(m => !(m.role === 'user' && (m.content || m.text || '').startsWith('Provide a detailed')))}
            loading={loadingChat}
            onSendMessage={handleSendMessage}
            onOpenPricing={onOpenPricing}
          />
        </>
      ) : isBento && tab === 'food' && isTabAllowed ? (
        <>
          <DietDashboardV2
            chartData={chartData}
            computed={computed}
            birthData={birthData}
            sessionId={sessionId}
            userId={userId}
            apiBaseUrl={apiBaseUrl}
            initialReading={initialReading}
            structuredData={structuredData}
            loadingInitial={loadingInitial}
            historyLoaded={historyLoaded}
            isFreemiumGated={isFreemiumGated}
            freeQueriesUsed={user?.predictionRequestsUsed || 0}
            onGenerate={() => fetchTabReading()}
            onOpenPricing={onOpenPricing}
          />
          <TabChat
            tab={tab}
            tabName={displayTitle}
            sessionId={sessionId}
            userId={userId}
            birthData={birthData}
            messages={messages.filter(m => !(m.role === 'user' && (m.content || m.text || '').startsWith('Provide a detailed')))}
            loading={loadingChat}
            onSendMessage={handleSendMessage}
            onOpenPricing={onOpenPricing}
          />
        </>
      ) : isBento && tab === 'remedies' && isTabAllowed ? (
        <>
          <RemediesDashboardV2
            chartData={chartData}
            computed={computed}
            birthData={birthData}
            sessionId={sessionId}
            userId={userId}
            apiBaseUrl={apiBaseUrl}
            initialReading={initialReading}
            structuredData={structuredData}
            loadingInitial={loadingInitial}
            historyLoaded={historyLoaded}
            isFreemiumGated={isFreemiumGated}
            freeQueriesUsed={user?.predictionRequestsUsed || 0}
            onGenerate={() => fetchTabReading()}
            onOpenPricing={onOpenPricing}
          />
          <TabChat
            tab={tab}
            tabName={displayTitle}
            sessionId={sessionId}
            userId={userId}
            birthData={birthData}
            messages={messages.filter(m => !(m.role === 'user' && (m.content || m.text || '').startsWith('Provide a detailed')))}
            loading={loadingChat}
            onSendMessage={handleSendMessage}
            onOpenPricing={onOpenPricing}
          />
        </>
      ) : isBento && tab === 'finance' && isTabAllowed ? (
        <>
          <FinanceDashboardV2
            chartData={chartData}
            birthData={birthData}
            sessionId={sessionId}
            userId={userId}
            apiBaseUrl={apiBaseUrl}
            initialReading={initialReading}
            structuredData={structuredData}
            loadingInitial={loadingInitial}
            historyLoaded={historyLoaded}
            isFreemiumGated={isFreemiumGated}
            freeQueriesUsed={user?.predictionRequestsUsed || 0}
            onGenerate={() => fetchTabReading()}
            onOpenPricing={onOpenPricing}
          />
          <TabChat
            tab={tab}
            tabName={displayTitle}
            sessionId={sessionId}
            userId={userId}
            birthData={birthData}
            messages={messages.filter(m => !(m.role === 'user' && (m.content || m.text || '').startsWith('Provide a detailed')))}
            loading={loadingChat}
            onSendMessage={handleSendMessage}
            onOpenPricing={onOpenPricing}
          />
        </>
      ) : isBento && tab === 'personality' && isTabAllowed ? (
        <>
          <PersonalityDashboardV2
            chartData={chartData}
            computed={computed}
            birthData={birthData}
            sessionId={sessionId}
            userId={userId}
            apiBaseUrl={apiBaseUrl}
            initialReading={initialReading}
            structuredData={structuredData}
            loadingInitial={loadingInitial}
            historyLoaded={historyLoaded}
            isFreemiumGated={isFreemiumGated}
            freeQueriesUsed={user?.predictionRequestsUsed || 0}
            onGenerate={() => fetchTabReading()}
            onOpenPricing={onOpenPricing}
          />
          <TabChat
            tab={tab}
            tabName={displayTitle}
            sessionId={sessionId}
            userId={userId}
            birthData={birthData}
            messages={messages.filter(m => !(m.role === 'user' && (m.content || m.text || '').startsWith('Provide a detailed')))}
            loading={loadingChat}
            onSendMessage={handleSendMessage}
            onOpenPricing={onOpenPricing}
          />
        </>
      ) : isBento && tab === 'doshas' && isTabAllowed ? (
        <DoshasDashboardV2
          sessionId={sessionId}
          userId={userId}
          birthData={birthData}
          chartData={chartData}
          apiBaseUrl={apiBaseUrl}
        />
      ) : isBento && tab === 'strategic_insights' && isTabAllowed ? (
        <>
          <LifePatternDashboardV2
            chartData={chartData}
            userId={userId}
            apiBaseUrl={apiBaseUrl}
          />
          <TabChat
            tab={tab}
            tabName={displayTitle}
            sessionId={sessionId}
            userId={userId}
            birthData={birthData}
            messages={messages.filter(m => !(m.role === 'user' && (m.content || m.text || '').startsWith('Provide a detailed')))}
            loading={loadingChat}
            onSendMessage={handleSendMessage}
            onOpenPricing={onOpenPricing}
          />
        </>
      ) : isBento &&
        (tab === 'wounds_trauma' ||
          tab === 'gifts_talents' ||
          tab === 'soul_growth' ||
          tab === 'spiritual' ||
          tab === 'past_events') &&
        isTabAllowed ? (
        <>
          <SoulInsightsDashboardV2
            tab={tab}
            displayTitle={displayTitle}
            chartData={chartData}
            birthData={birthData}
            sessionId={sessionId}
            userId={userId}
            apiBaseUrl={apiBaseUrl}
            initialReading={initialReading}
            structuredData={structuredData}
            loadingInitial={loadingInitial}
            historyLoaded={historyLoaded}
            isFreemiumGated={isFreemiumGated}
            freeQueriesUsed={user?.predictionRequestsUsed || 0}
            onGenerate={() => fetchTabReading()}
            onOpenPricing={onOpenPricing}
          />
          <TabChat
            tab={tab}
            tabName={displayTitle}
            sessionId={sessionId}
            userId={userId}
            birthData={birthData}
            messages={messages.filter(m => !(m.role === 'user' && (m.content || m.text || '').startsWith('Provide a detailed')))}
            loading={loadingChat}
            onSendMessage={handleSendMessage}
            onOpenPricing={onOpenPricing}
          />
        </>
      ) : (
        <>
          {/* Marriage Tab Relationship Target Selector (design_1) */}
          {tab === 'marriage' && isTabAllowed && (
            <RelationshipTargetSelector
              selectedTarget={relationshipTarget}
              onSelectTarget={setRelationshipTarget}
            />
          )}

          {/* Career Sub-Tab Navigation */}
          {tab === 'career' && isTabAllowed && (
            <CareerSubTabNavigation
              activeSubTab={careerSubTab}
              onSubTabChange={setCareerSubTab}
            />
          )}

          {/* Standard Tab View Content for Non-Matching Tabs */}
          {renderMainContent()}
        </>
      )}
    </div>
  )
}

function getFallbackReading(tab: string, chartData: any): string {
  const asc = chartData?.metadata?.ascendant_sign || 'Aries'
  const moon = chartData?.metadata?.moon_sign || 'Cancer'

  return `### 🌟 Vedic ${tab.toUpperCase()} Reading Overview

**Ascendant Sign:** ${asc}
**Moon Sign (Rashi):** ${moon}

Based on your planetary alignments, your chart shows significant Vedic activations in key house lords governing your **${tab}** area.

- **Primary Driver:** Your Ascendant lord in ${asc} shapes your core vital approach.
- **Mind & Emotions:** Moon in ${moon} governs your psychological receptivity and inner satisfaction.

*You can ask any specific follow-up question below to explore deeper insights!*`
}

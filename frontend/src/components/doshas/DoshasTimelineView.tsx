import { useState, useEffect } from 'react'
import { authenticatedFetch } from '../../utils/apiClient'
import DoshaDashboard from '../dashboard/DoshaDashboard'
import TabChat, { type Message } from '../dashboard/TabChat'
import AstroLoader from '../layout/AstroLoader'
import { useAuth } from '../../context/AuthContext'
import { FEATURE_FLAGS } from '../../config/featureFlags'
import { getCurrentTier } from '../../utils/subscriptionManager'

interface Props {
  sessionId: string
  userId?: string
  birthData?: any
  chartData?: any
  apiBaseUrl: string
  onOpenPricing?: () => void
}

export default function DoshasTimelineView({
  sessionId,
  userId,
  birthData,
  chartData,
  apiBaseUrl,
  onOpenPricing,
}: Props) {
  const { user, updatePredictionCount } = useAuth()
  const currentTier = getCurrentTier()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<any>(null)

  // Chat State
  const [messages, setMessages] = useState<Message[]>([])
  const [loadingChat, setLoadingChat] = useState(false)

  const fetchDoshaTimeline = async () => {
    try {
      setLoading(true)
      setError(null)

      const res = await authenticatedFetch(`${apiBaseUrl}/api/dosha-timeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          user_id: userId,
          birth_details: birthData,
          chart_data: chartData,
        }),
      })

      if (!res.ok) {
        if (res.status === 403) {
          const errData = await res.json().catch(() => ({}))
          throw new Error(errData.detail || 'Access limit reached.')
        }
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || 'Failed to fetch Dosha timeline')
      }

      const result = await res.json()
      setReport(result.report)
      
      if (result.prediction_requests_used !== undefined && updatePredictionCount) {
        updatePredictionCount(result.prediction_requests_used)
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred while loading Dosha timeline')
    } finally {
      setLoading(false)
    }
  }

  // Clear state when sessionId changes
  useEffect(() => {
    setReport(null)
    setError(null)
    setMessages([])
    setLoading(false)
  }, [sessionId, userId])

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
          tab: 'doshas',
          is_initial: false,
          birth_details: birthData,
          chart_data: chartData,
        }),
      })

      if (!res.ok) throw new Error('Failed to send message')
      const data = await res.json()

      const assistantMsg: Message = {
        id: Math.random().toString(),
        sender: 'assistant',
        text: data.response,
      }

      setMessages([...updatedMessages, assistantMsg])
    } catch (err) {
      console.error('Chat error:', err)
      const errorMsg: Message = {
        id: Math.random().toString(),
        sender: 'assistant',
        text: '🙏 I apologize, but I encountered a network error while analyzing your question. Please try again.',
      }
      setMessages((prev) => [...prev, errorMsg])
    } finally {
      setLoadingChat(false)
    }
  }

  if (loading) {
    return (
      <div className="py-12">
        <AstroLoader
          fullscreen={false}
          size="md"
          message="Consulting Vedic Ephemeris & Reading Planetary Alignments..."
        />
      </div>
    )
  }

  if (error) {
    return (
      <div className="celestial-card p-8 rounded-3xl text-center space-y-3">
        <span className="material-symbols-outlined text-4xl text-rose-500">error</span>
        <h3 className="font-display text-xl font-bold text-rose-500">Analysis Error</h3>
        <p className="text-sm text-on-surface-variant max-w-[400px] mx-auto">{error}</p>
        <button
          onClick={fetchDoshaTimeline}
          className="mt-2 px-4 py-2 bg-primary text-white rounded-xl text-xs font-semibold cursor-pointer"
        >
          Try Again
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="celestial-card p-6 sm:p-8 rounded-3xl">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-primary-fixed rounded-2xl flex items-center justify-center text-primary font-bold shadow-xs shrink-0">
            <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>
              auto_awesome
            </span>
          </div>
          <div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-primary">
              Vedic Dosha Analysis
            </h3>
            <p className="text-xs text-on-surface-variant">Personalized Vedic Insights & Timeline</p>
          </div>
        </div>

        {!report ? (
          FEATURE_FLAGS.freePredictionLimitEnabled && currentTier === 'free' ? (
            // Glassmorphic lock card for freemium-gated free tier
            <div className="py-10 px-6 text-center space-y-6 max-w-lg mx-auto rounded-3xl glass border border-primary/20 shadow-md animate-fade-in-up">
              <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/25 mx-auto flex items-center justify-center text-primary shadow-xs">
                <span className="material-symbols-outlined text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>lock</span>
              </div>
              <div className="space-y-2.5">
                <h4 className="text-lg sm:text-xl font-bold font-display text-on-background">Analyze Your Vedic Doshas</h4>
                <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed font-sans font-normal">
                  Read this analysis by using 1 free query.
                </p>
                <p className="text-xs font-semibold text-primary uppercase tracking-wider font-sans mt-3">
                  Free Queries Remaining: {Math.max(0, 3 - (user?.predictionRequestsUsed || 0))} / 3
                </p>
              </div>
              
              {user?.predictionRequestsUsed && user.predictionRequestsUsed >= 3 ? (
                <div className="bg-primary/10 border border-primary/25 rounded-2xl p-5 text-center space-y-3.5 max-w-md mx-auto">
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
                  onClick={fetchDoshaTimeline}
                  className="px-6 py-3.5 bg-primary hover:bg-primary/90 text-white rounded-xl font-bold text-xs sm:text-sm transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer shadow-md inline-flex items-center gap-2 tracking-wider uppercase"
                >
                  <span className="material-symbols-outlined text-base">bolt</span>
                  <span>Generate Dosha Timeline</span>
                </button>
              )}
            </div>
          ) : (
            // Standard card (paid/unrestricted)
            <div className="py-8 text-center space-y-6 max-w-lg mx-auto animate-fade-in-up">
              <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/20 mx-auto flex items-center justify-center text-primary shadow-xs">
                <span className="material-symbols-outlined text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>shield</span>
              </div>
              <div className="space-y-2">
                <h4 className="text-lg sm:text-xl font-bold font-display text-on-background">Analyze Your Vedic Doshas</h4>
                <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed font-sans font-light">
                  Discover active planetary afflictions, Kaal Sarp Dosha, Sade Sati status, Manglik analysis, and tailored scriptural remedies.
                </p>
              </div>
              <button
                onClick={fetchDoshaTimeline}
                className="px-6 py-3.5 bg-primary hover:bg-primary/90 text-white rounded-xl font-bold text-xs sm:text-sm transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer shadow-md inline-flex items-center gap-2 tracking-wider uppercase"
              >
                <span className="material-symbols-outlined text-base">bolt</span>
                <span>Generate Dosha Timeline</span>
              </button>
            </div>
          )
        ) : (
          <DoshaDashboard report={report} />
        )}
      </div>

      {/* Tab Dedicated Chat Section */}
      {report && (
        <TabChat
          tab="doshas"
          tabName="Dosha"
          sessionId={sessionId}
          userId={userId}
          birthData={birthData}
          messages={messages}
          loading={loadingChat}
          onSendMessage={handleSendMessage}
          onOpenPricing={onOpenPricing}
        />
      )}
    </div>
  )
}

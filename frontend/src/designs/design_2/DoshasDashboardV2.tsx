import { useEffect, useState } from 'react'
import { authenticatedFetch } from '../../utils/apiClient'
import TabChat, { type Message } from '../../components/dashboard/TabChat'
import type { DoshaItem } from '../../components/dashboard/DoshaDashboard'

interface DoshasDashboardV2Props {
  sessionId: string
  userId?: string
  birthData?: any
  chartData?: any
  apiBaseUrl: string
}

type DoshaFilter = 'all' | 'ongoing' | 'upcoming' | 'completed'

export default function DoshasDashboardV2({
  sessionId,
  userId,
  birthData,
  chartData,
  apiBaseUrl,
}: DoshasDashboardV2Props) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<any>(null)
  const [filter, setFilter] = useState<DoshaFilter>('all')
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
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
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || 'Failed to fetch Dosha timeline')
      }
      const result = await res.json()
      setReport(result)
    } catch (err: any) {
      setError(err.message || 'An error occurred while loading Dosha timeline')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setReport(null)
    setError(null)
    setMessages([])
    if (sessionId && chartData) {
      fetchDoshaTimeline()
    } else {
      setLoading(false)
    }
  }, [sessionId, userId, birthData, chartData])

  const handleSendMessage = async (text: string) => {
    const userMsg: Message = {
      id: Math.random().toString(),
      sender: 'user',
      role: 'user',
      content: text,
      text,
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
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || 'Failed to send message')
      }
      const data = await res.json()
      const assistantMsg: Message = {
        id: Math.random().toString(),
        sender: 'assistant',
        role: 'assistant',
        content: data.response,
        text: data.response,
      }
      setMessages([...updatedMessages, assistantMsg])
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: Math.random().toString(),
          sender: 'assistant',
          role: 'assistant',
          content: err.message || '🙏 Encountered an error answering your Dosha question.',
          text: err.message || '🙏 Encountered an error answering your Dosha question.',
        },
      ])
    } finally {
      setLoadingChat(false)
    }
  }

  const openChatbotSafely = () => {
    const dlg = document.querySelector('[role="dialog"][aria-label="Ask Jyotish AI Chatbot"]')
    if (!dlg) {
      document
        .querySelector<HTMLButtonElement>('button[aria-label="Open Jyotish AI Chatbot"]')
        ?.click()
    }
  }

  const rootReport = report?.report || report || {}
  const summary = rootReport.summary || {
    total_detected: 0,
    ongoing: 0,
    completed: 0,
    upcoming: 0,
  }
  const ongoingList: DoshaItem[] = rootReport.ongoing || []
  const upcomingList: DoshaItem[] = rootReport.upcoming || []
  const completedList: DoshaItem[] = rootReport.completed || []

  const taggedDoshas = [
    ...ongoingList.map((d, i) => ({ item: d, bucket: 'ongoing' as const, uid: `ongoing-${i}-${d.name}` })),
    ...upcomingList.map((d, i) => ({ item: d, bucket: 'upcoming' as const, uid: `upcoming-${i}-${d.name}` })),
    ...completedList.map((d, i) => ({ item: d, bucket: 'completed' as const, uid: `completed-${i}-${d.name}` })),
  ]

  const visibleDoshas =
    filter === 'all' ? taggedDoshas : taggedDoshas.filter((x) => x.bucket === filter)

  const bucketTone = (bucket: 'ongoing' | 'upcoming' | 'completed') => {
    if (bucket === 'ongoing') {
      return {
        bg: 'var(--d2-tile-blush-bg)',
        border: 'var(--d2-coral-border)',
        ink: 'var(--d2-coral-deep)',
        label: 'Active Now',
      }
    }
    if (bucket === 'upcoming') {
      return {
        bg: 'var(--d2-tile-gold-bg)',
        border: 'var(--d2-accent-border)',
        ink: 'var(--d2-tile-gold-sub)',
        label: 'Upcoming',
      }
    }
    return {
      bg: 'var(--d2-tile-mint-bg)',
      border: 'var(--d2-success-border)',
      ink: 'var(--d2-success)',
      label: 'Resolved',
    }
  }

  return (
    <>
      <div className="space-y-4">
        {/* ROW 1: Deep Sapphire Dosha Overview Hero + 4 Stat Cards */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div
            className="lg:col-span-7 rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4"
            style={{
              backgroundColor: 'var(--d2-tile-royal-bg)',
              color: 'var(--d2-text-on-primary)',
              boxShadow: 'var(--d2-shadow-card)',
            }}
          >
            <div className="space-y-2">
              <span
                className="inline-flex px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: 'var(--d2-tile-gold-bg)',
                  color: 'var(--d2-text-main)',
                }}
              >
                Vedic Afflictions &amp; Timelines
              </span>
              <h2 className="d2-display text-3xl sm:text-4xl font-bold text-white">
                Dosha Intelligence
              </h2>
              <p className="text-xs sm:text-sm text-white/85 leading-relaxed max-w-xl">
                Deterministic natal checks across Manglik, Kaal Sarp, Pitra, Shrapit &amp; Eclipse alignments mapped across active and upcoming Dashas.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openChatbotSafely}
                className="px-4 py-2 rounded-full text-xs font-extrabold cursor-pointer"
                style={{
                  backgroundColor: 'var(--d2-tile-gold-bg)',
                  color: 'var(--d2-text-main)',
                }}
              >
                🙏 Ask AI about Doshas
              </button>
              <button
                type="button"
                onClick={fetchDoshaTimeline}
                disabled={loading}
                className="px-3.5 py-2 rounded-full text-xs font-semibold bg-white/15 hover:bg-white/25 text-white cursor-pointer disabled:opacity-50"
              >
                Refresh Scan
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div
              className="rounded-[22px] p-4 flex flex-col justify-between"
              style={{ backgroundColor: 'var(--d2-tile-lavender-bg)', border: '1px solid var(--d2-primary-soft)' }}
            >
              <div className="text-xs font-bold" style={{ color: 'var(--d2-primary)' }}>
                Total Detected
              </div>
              <div className="text-2xl font-extrabold tabular-nums mt-2" style={{ color: 'var(--d2-text-main)' }}>
                {summary.total_detected ?? taggedDoshas.length}
              </div>
            </div>

            <div
              className="rounded-[22px] p-4 flex flex-col justify-between"
              style={{ backgroundColor: 'var(--d2-tile-blush-bg)', border: '1px solid var(--d2-coral-border)' }}
            >
              <div className="text-xs font-bold" style={{ color: 'var(--d2-coral-deep)' }}>
                Ongoing
              </div>
              <div className="text-2xl font-extrabold tabular-nums mt-2" style={{ color: 'var(--d2-text-main)' }}>
                {summary.ongoing ?? ongoingList.length}
              </div>
            </div>

            <div
              className="rounded-[22px] p-4 flex flex-col justify-between"
              style={{ backgroundColor: 'var(--d2-tile-gold-bg)', border: '1px solid var(--d2-accent-border)' }}
            >
              <div className="text-xs font-bold" style={{ color: 'var(--d2-tile-gold-sub)' }}>
                Upcoming
              </div>
              <div className="text-2xl font-extrabold tabular-nums mt-2" style={{ color: 'var(--d2-text-main)' }}>
                {summary.upcoming ?? upcomingList.length}
              </div>
            </div>

            <div
              className="rounded-[22px] p-4 flex flex-col justify-between"
              style={{ backgroundColor: 'var(--d2-tile-mint-bg)', border: '1px solid var(--d2-success-border)' }}
            >
              <div className="text-xs font-bold" style={{ color: 'var(--d2-success)' }}>
                Completed
              </div>
              <div className="text-2xl font-extrabold tabular-nums mt-2" style={{ color: 'var(--d2-text-main)' }}>
                {summary.completed ?? completedList.length}
              </div>
            </div>
          </div>
        </section>

        {/* Loading / Error / Dosha List */}
        {loading ? (
          <section className="d2-card p-8 flex items-center justify-center gap-3">
            <div
              className="w-6 h-6 rounded-full border-2 border-t-transparent animate-spin"
              style={{ borderColor: 'var(--d2-primary)', borderTopColor: 'transparent' }}
            />
            <span className="text-sm font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
              Analyzing Dosha timelines across planetary transits…
            </span>
          </section>
        ) : error ? (
          <section
            className="rounded-3xl p-6 text-center space-y-3"
            style={{ backgroundColor: 'var(--d2-tile-blush-bg)', border: '1px solid var(--d2-coral-border)' }}
          >
            <div className="text-base font-bold" style={{ color: 'var(--d2-coral-deep)' }}>
              Analysis Error
            </div>
            <p className="text-xs" style={{ color: 'var(--d2-text-secondary)' }}>{error}</p>
            <button
              type="button"
              onClick={fetchDoshaTimeline}
              className="px-4 py-2 rounded-full text-xs font-bold cursor-pointer"
              style={{ backgroundColor: 'var(--d2-tile-rose-bg)', color: 'var(--d2-text-on-primary)' }}
            >
              Try Again
            </button>
          </section>
        ) : (
          <section className="d2-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
                Detected Configurations
              </h3>
              <div
                className="inline-flex flex-wrap p-1 rounded-full border gap-1"
                style={{ backgroundColor: 'var(--d2-bg-page)', borderColor: 'var(--d2-border)' }}
              >
                {(['all', 'ongoing', 'upcoming', 'completed'] as const).map((key) => {
                  const active = filter === key
                  const label =
                    key === 'all'
                      ? `All (${taggedDoshas.length})`
                      : key === 'ongoing'
                        ? `Ongoing (${ongoingList.length})`
                        : key === 'upcoming'
                          ? `Upcoming (${upcomingList.length})`
                          : `Completed (${completedList.length})`
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className="px-3 py-1 rounded-full text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--d2-primary)' : 'transparent',
                        color: active ? 'var(--d2-text-on-primary)' : 'var(--d2-text-secondary)',
                      }}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
            </div>

            {visibleDoshas.length === 0 ? (
              <div
                className="rounded-2xl p-6 text-center space-y-1"
                style={{ backgroundColor: 'var(--d2-tile-mint-bg)', border: '1px solid var(--d2-success-border)' }}
              >
                <div className="text-sm font-bold" style={{ color: 'var(--d2-success)' }}>
                  Balanced Chart Alignment
                </div>
                <p className="text-xs" style={{ color: 'var(--d2-text-secondary)' }}>
                  No major active afflictions in this category.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleDoshas.map(({ item, bucket, uid }) => {
                  const tone = bucketTone(bucket)
                  const isOpen = expandedKey === uid
                  return (
                    <div
                      key={uid}
                      className="rounded-2xl border overflow-hidden transition-all"
                      style={{ backgroundColor: tone.bg, borderColor: tone.border }}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedKey(isOpen ? null : uid)}
                        className="w-full p-4 flex flex-wrap items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase"
                              style={{ backgroundColor: 'var(--d2-bg-card)', color: tone.ink }}
                            >
                              {tone.label}
                            </span>
                            <span className="text-xs font-semibold" style={{ color: 'var(--d2-text-secondary)' }}>
                              Impact: {item.practical_impact || item.severity || 'Moderate'}
                            </span>
                          </div>
                          <div className="text-base font-bold" style={{ color: 'var(--d2-text-main)' }}>
                            {item.name}
                          </div>
                          {item.timeline?.current && (
                            <p className="text-xs" style={{ color: 'var(--d2-text-secondary)' }}>
                              {item.timeline.current}
                            </p>
                          )}
                        </div>

                        <span
                          className="px-3 py-1 rounded-full text-xs font-bold"
                          style={{ backgroundColor: 'var(--d2-bg-card)', color: 'var(--d2-text-main)' }}
                        >
                          {isOpen ? 'Hide Details' : 'View Remedies & Details'}
                        </span>
                      </button>

                      {isOpen && (
                        <div
                          className="p-4 border-t grid grid-cols-1 md:grid-cols-2 gap-3 text-xs"
                          style={{ backgroundColor: 'var(--d2-bg-card)', borderColor: tone.border }}
                        >
                          <div className="space-y-2">
                            {item.why_exists?.length > 0 && (
                              <div>
                                <div className="font-bold mb-1" style={{ color: 'var(--d2-text-main)' }}>
                                  Planetary Formation
                                </div>
                                <ul className="list-disc pl-4 space-y-0.5" style={{ color: 'var(--d2-text-secondary)' }}>
                                  {item.why_exists.map((w, idx) => (
                                    <li key={idx}>{w}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {item.protective_factors?.length > 0 && (
                              <div>
                                <div className="font-bold mb-1" style={{ color: 'var(--d2-success)' }}>
                                  Protective Cancelling Factors
                                </div>
                                <ul className="list-disc pl-4 space-y-0.5" style={{ color: 'var(--d2-text-secondary)' }}>
                                  {item.protective_factors.map((pf, idx) => (
                                    <li key={idx}>{pf}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>

                          <div className="space-y-2">
                            <div className="font-bold" style={{ color: 'var(--d2-primary)' }}>
                              Recommended Mitigations
                            </div>
                            {[
                              ...(item.remedies?.spiritual || []),
                              ...(item.remedies?.lifestyle || []),
                              ...(item.remedies?.practical || []),
                            ]
                              .slice(0, 4)
                              .map((rem, idx) => (
                                <div
                                  key={idx}
                                  className="rounded-xl px-3 py-2 font-medium"
                                  style={{ backgroundColor: 'var(--d2-bg-page)', color: 'var(--d2-text-main)' }}
                                >
                                  • {rem}
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        )}
      </div>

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
        />
      )}
    </>
  )
}

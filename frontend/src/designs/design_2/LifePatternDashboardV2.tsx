import { useEffect, useState } from 'react'
import { authenticatedFetch } from '../../utils/apiClient'

interface PlanetarySignature {
  dasha: string
  antardasha: string
  houses: number[]
  transits: string[]
  yogas: string[]
  score: number
  mapped_date?: string
}

interface PastEvent {
  id: string
  title: string
  category: string
  date: string
  age?: number
  importance: number
  outcome: 'Positive' | 'Negative' | 'Neutral'
  description?: string
  planetary_signature?: PlanetarySignature
}

interface Recurrence {
  past_event_id: string
  past_event_title: string
  category: string
  similarity_score: number
  matching_factors: string[]
  start_date: string
  end_date: string
  recommendations: string[]
  confidence: string
  time_range_desc?: string
  is_this_year?: boolean
  planetary_signature: {
    dasha: string
    antardasha: string
    transits: string[]
  }
}

interface LifePatternDashboardV2Props {
  chartData: any
  userId?: string
  apiBaseUrl: string
}

const CATEGORIES = [
  'Career',
  'Education',
  'Marriage',
  'Relationship',
  'Health',
  'Business',
  'Investment',
  'Accident',
  'Travel',
  'Property',
  'Finance',
  'Custom',
]

export default function LifePatternDashboardV2({
  userId,
  apiBaseUrl,
}: LifePatternDashboardV2Props) {
  const [events, setEvents] = useState<PastEvent[]>([])
  const [recurrences, setRecurrences] = useState<Recurrence[]>([])
  const [loading, setLoading] = useState(false)
  const [addingEvent, setAddingEvent] = useState(false)
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null)

  const [tempTitle, setTempTitle] = useState('')
  const [tempCategory, setTempCategory] = useState('Career')
  const [tempDate, setTempDate] = useState('')
  const [tempAge, setTempAge] = useState<number | undefined>(undefined)
  const [tempImportance, setTempImportance] = useState(4)
  const [tempOutcome, setTempOutcome] = useState<'Positive' | 'Negative' | 'Neutral'>('Positive')
  const [tempDescription, setTempDescription] = useState('')

  useEffect(() => {
    if (!userId) return
    async function loadData() {
      setLoading(true)
      try {
        const res = await authenticatedFetch(`${apiBaseUrl}/api/profile/${userId}/events`)
        const data = await res.json()
        if (data.past_events) setEvents(data.past_events)
        if (data.recurrences) setRecurrences(data.recurrences)
      } catch (err) {
        console.error('Failed to load past events:', err)
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [userId, apiBaseUrl])

  const resetForm = () => {
    setTempTitle('')
    setTempCategory('Career')
    setTempDate('')
    setTempAge(undefined)
    setTempImportance(4)
    setTempOutcome('Positive')
    setTempDescription('')
  }

  const saveEventsToBackend = async (updatedList: PastEvent[]) => {
    if (!userId) return
    setLoading(true)
    try {
      const res = await authenticatedFetch(`${apiBaseUrl}/api/profile/${userId}/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events: updatedList }),
      })
      const data = await res.json()
      if (data.past_events) setEvents(data.past_events)
      if (data.recurrences) setRecurrences(data.recurrences)
    } catch (err) {
      console.error('Failed to sync events:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleAddEventSubmit = async () => {
    if (!tempTitle.trim()) return
    const newEvent: PastEvent = {
      id: crypto.randomUUID(),
      title: tempTitle,
      category: tempCategory,
      date: tempDate,
      age: tempAge,
      importance: tempImportance,
      outcome: tempOutcome,
      description: tempDescription,
    }
    const updated = [...events, newEvent]
    setEvents(updated)
    setAddingEvent(false)
    resetForm()
    await saveEventsToBackend(updated)
  }

  const handleDeleteEvent = async (id: string) => {
    const updated = events.filter((e) => e.id !== id)
    setEvents(updated)
    await saveEventsToBackend(updated)
  }

  const handleFeedback = async (eventId: string, feedback: 'yes' | 'no') => {
    if (!userId) return
    try {
      const res = await authenticatedFetch(`${apiBaseUrl}/api/profile/${userId}/events/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_id: eventId, feedback }),
      })
      const data = await res.json()
      if (data.success) {
        setFeedbackSuccess(eventId)
        setTimeout(() => setFeedbackSuccess(null), 3000)
        const rel = await authenticatedFetch(`${apiBaseUrl}/api/profile/${userId}/events`)
        const relData = await rel.json()
        if (relData.recurrences) setRecurrences(relData.recurrences)
      }
    } catch (err) {
      console.error('Feedback failed:', err)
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

  return (
    <div className="space-y-4">
      {/* ROW 1: Deep Sapphire Life Pattern Hero */}
      <section
        className="rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
        style={{
          backgroundColor: 'var(--d2-tile-royal-bg)',
          color: 'var(--d2-text-on-primary)',
          boxShadow: 'var(--d2-shadow-card)',
        }}
      >
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider"
              style={{
                backgroundColor: 'var(--d2-tile-gold-bg)',
                color: 'var(--d2-text-main)',
              }}
            >
              Signature Matcher · Recurrence Scan
            </span>
            <span className="px-3 py-1 rounded-full bg-white/15 text-white text-[11px] font-semibold">
              {events.length} Milestones · {recurrences.length} Matches
            </span>
          </div>
          <h2 className="d2-display text-3xl sm:text-4xl font-bold text-white">
            Life Pattern Intelligence
          </h2>
          <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
            Log major past milestones so JyotishaSutra extracts your exact Dasha + transit fingerprint and scans the next 50 years for recurring alignments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setAddingEvent((p) => !p)}
            className="px-4 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: 'var(--d2-tile-gold-bg)',
              color: 'var(--d2-text-main)',
            }}
          >
            <span className="material-symbols-outlined text-base">add</span>
            <span>{addingEvent ? 'Close Form' : 'Add Milestone'}</span>
          </button>
          <button
            type="button"
            onClick={openChatbotSafely}
            className="px-4 py-2.5 rounded-full text-xs font-bold bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            🙏 Ask AI
          </button>
        </div>
      </section>

      {/* Add Milestone Form */}
      {addingEvent && (
        <section className="d2-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="d2-display text-lg font-bold" style={{ color: 'var(--d2-text-main)' }}>
              Add Life Milestone
            </h3>
            <button
              type="button"
              onClick={() => setAddingEvent(false)}
              className="text-xs font-bold cursor-pointer"
              style={{ color: 'var(--d2-text-secondary)' }}
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input
              type="text"
              value={tempTitle}
              onChange={(e) => setTempTitle(e.target.value)}
              placeholder="Milestone title (e.g. First Job / Relocation)"
              className="rounded-xl px-3.5 py-2 text-xs font-medium border focus:outline-none"
              style={{
                backgroundColor: 'var(--d2-bg-page)',
                borderColor: 'var(--d2-border)',
                color: 'var(--d2-text-main)',
              }}
            />
            <select
              value={tempCategory}
              onChange={(e) => setTempCategory(e.target.value)}
              className="rounded-xl px-3.5 py-2 text-xs font-semibold border focus:outline-none"
              style={{
                backgroundColor: 'var(--d2-bg-page)',
                borderColor: 'var(--d2-border)',
                color: 'var(--d2-text-main)',
              }}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={tempDate}
              onChange={(e) => setTempDate(e.target.value)}
              placeholder="Date (YYYY-MM-DD or Month Year)"
              className="rounded-xl px-3.5 py-2 text-xs font-medium border focus:outline-none"
              style={{
                backgroundColor: 'var(--d2-bg-page)',
                borderColor: 'var(--d2-border)',
                color: 'var(--d2-text-main)',
              }}
            />
            <input
              type="number"
              value={tempAge || ''}
              onChange={(e) => setTempAge(e.target.value ? Number(e.target.value) : undefined)}
              placeholder="Age (optional)"
              className="rounded-xl px-3.5 py-2 text-xs font-medium border focus:outline-none"
              style={{
                backgroundColor: 'var(--d2-bg-page)',
                borderColor: 'var(--d2-border)',
                color: 'var(--d2-text-main)',
              }}
            />
            <div className="flex gap-1.5">
              {(['Positive', 'Negative', 'Neutral'] as const).map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => setTempOutcome(o)}
                  className="flex-1 py-2 rounded-xl text-xs font-bold border cursor-pointer"
                  style={{
                    backgroundColor: tempOutcome === o ? 'var(--d2-primary)' : 'var(--d2-bg-page)',
                    borderColor: tempOutcome === o ? 'var(--d2-primary)' : 'var(--d2-border)',
                    color: tempOutcome === o ? 'var(--d2-text-on-primary)' : 'var(--d2-text-secondary)',
                  }}
                >
                  {o}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 px-2">
              <span className="text-xs font-semibold mr-1" style={{ color: 'var(--d2-text-secondary)' }}>
                Impact:
              </span>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setTempImportance(star)}
                  className="cursor-pointer"
                  aria-label={`Impact ${star}`}
                >
                  <span
                    className="material-symbols-outlined text-lg"
                    style={{
                      color: star <= tempImportance ? 'var(--d2-accent)' : 'var(--d2-border)',
                      fontVariationSettings: star <= tempImportance ? "'FILL' 1" : "'FILL' 0",
                    }}
                  >
                    star
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={tempDescription}
              onChange={(e) => setTempDescription(e.target.value)}
              placeholder="Optional short note…"
              className="flex-1 min-w-[220px] rounded-xl px-3.5 py-2 text-xs font-medium border focus:outline-none"
              style={{
                backgroundColor: 'var(--d2-bg-page)',
                borderColor: 'var(--d2-border)',
                color: 'var(--d2-text-main)',
              }}
            />
            <button
              type="button"
              onClick={handleAddEventSubmit}
              disabled={!tempTitle.trim() || loading}
              className="px-5 py-2 rounded-full text-xs font-bold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--d2-primary)',
                color: 'var(--d2-text-on-primary)',
              }}
            >
              Save &amp; Scan Recurrences
            </button>
          </div>
        </section>
      )}

      {/* Empty State OR Milestones + Recurrences Bento Grid */}
      {events.length === 0 && !addingEvent ? (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div
            className="rounded-3xl p-5"
            style={{ backgroundColor: 'var(--d2-tile-lavender-bg)', border: '1px solid var(--d2-primary-soft)' }}
          >
            <div className="text-xs font-extrabold uppercase tracking-wider mb-1" style={{ color: 'var(--d2-primary)' }}>
              1 · Log Milestones
            </div>
            <p className="text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
              Add 2–4 turning points like degrees, job leaps, moves, or relationships with approximate dates.
            </p>
          </div>
          <div
            className="rounded-3xl p-5"
            style={{ backgroundColor: 'var(--d2-tile-mint-bg)', border: '1px solid var(--d2-success-border)' }}
          >
            <div className="text-xs font-extrabold uppercase tracking-wider mb-1" style={{ color: 'var(--d2-success)' }}>
              2 · Match Signatures
            </div>
            <p className="text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
              Each event locks onto its exact Dasha, transit, and house-activation fingerprint.
            </p>
          </div>
          <div
            className="rounded-3xl p-5"
            style={{ backgroundColor: 'var(--d2-tile-gold-bg)', border: '1px solid var(--d2-accent-border)' }}
          >
            <div className="text-xs font-extrabold uppercase tracking-wider mb-1" style={{ color: 'var(--d2-text-main)' }}>
              3 · Predict Windows
            </div>
            <p className="text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
              Discover upcoming windows when matching planetary configurations repeat.
            </p>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left 5 Cols: Recorded Milestones */}
          <div className="lg:col-span-5 d2-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="d2-display text-lg font-bold" style={{ color: 'var(--d2-text-main)' }}>
                Recorded Milestones ({events.length})
              </h3>
            </div>
            <div className="space-y-2.5">
              {events.map((ev) => {
                const bg =
                  ev.outcome === 'Positive'
                    ? 'var(--d2-tile-mint-bg)'
                    : ev.outcome === 'Negative'
                      ? 'var(--d2-tile-blush-bg)'
                      : 'var(--d2-tile-lavender-bg)'
                return (
                  <div
                    key={ev.id}
                    className="rounded-2xl p-3.5 space-y-1.5 relative"
                    style={{ backgroundColor: bg }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase"
                        style={{ backgroundColor: 'var(--d2-bg-card)', color: 'var(--d2-primary)' }}
                      >
                        {ev.category}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold" style={{ color: 'var(--d2-text-secondary)' }}>
                          {ev.date || `Age ${ev.age}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(ev.id)}
                          aria-label={`Delete ${ev.title}`}
                          className="text-xs font-bold cursor-pointer"
                          style={{ color: 'var(--d2-coral-deep)' }}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                    <div className="text-xs font-bold" style={{ color: 'var(--d2-text-main)' }}>
                      {ev.title}
                    </div>
                    {ev.planetary_signature && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                          style={{ backgroundColor: 'var(--d2-bg-card)', color: 'var(--d2-text-main)' }}
                        >
                          {ev.planetary_signature.dasha}–{ev.planetary_signature.antardasha}
                        </span>
                        {ev.planetary_signature.transits?.slice(0, 2).map((tr) => (
                          <span
                            key={tr}
                            className="px-2 py-0.5 rounded-full text-[10px] font-medium"
                            style={{ backgroundColor: 'var(--d2-bg-card)', color: 'var(--d2-text-secondary)' }}
                          >
                            {tr}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Right 7 Cols: Future Recurrence Matches */}
          <div className="lg:col-span-7 d2-card p-5 space-y-3">
            <h3 className="d2-display text-lg font-bold" style={{ color: 'var(--d2-text-main)' }}>
              Recurrence Windows ({recurrences.length})
            </h3>
            {loading ? (
              <div className="py-6 flex justify-center">
                <div
                  className="w-6 h-6 rounded-full border-2 border-t-transparent animate-spin"
                  style={{ borderColor: 'var(--d2-primary)', borderTopColor: 'transparent' }}
                />
              </div>
            ) : recurrences.length === 0 ? (
              <div
                className="rounded-2xl p-4 text-xs"
                style={{ backgroundColor: 'var(--d2-bg-page)', color: 'var(--d2-text-secondary)' }}
              >
                No strong matching windows surfaced in the 50-year horizon yet — add more milestones to sharpen signature detection.
              </div>
            ) : (
              <div className="space-y-3">
                {recurrences.map((rec, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl p-4 border space-y-2.5"
                    style={{
                      backgroundColor: 'var(--d2-bg-page)',
                      borderColor: 'var(--d2-border)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span
                          className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase mr-2"
                          style={{ backgroundColor: 'var(--d2-tile-gold-bg)', color: 'var(--d2-text-main)' }}
                        >
                          {rec.similarity_score}% Match
                        </span>
                        <span className="text-xs font-bold" style={{ color: 'var(--d2-text-main)' }}>
                          {rec.past_event_title}
                        </span>
                      </div>
                      <span className="text-xs font-bold" style={{ color: 'var(--d2-primary)' }}>
                        {rec.start_date} – {rec.end_date}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {rec.matching_factors?.slice(0, 4).map((f, i) => (
                        <span
                          key={i}
                          className="px-2.5 py-0.5 rounded-full text-[11px] font-medium"
                          style={{ backgroundColor: 'var(--d2-tile-mint-bg)', color: 'var(--d2-success)' }}
                        >
                          ✓ {f}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px]" style={{ color: 'var(--d2-text-secondary)' }}>
                        Confidence: <strong>{rec.confidence}</strong>
                      </span>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        {feedbackSuccess === rec.past_event_id ? (
                          <span className="font-bold" style={{ color: 'var(--d2-success)' }}>
                            Adjusted ✓
                          </span>
                        ) : (
                          <>
                            <span style={{ color: 'var(--d2-text-secondary)' }}>Resonates?</span>
                            <button
                              type="button"
                              onClick={() => handleFeedback(rec.past_event_id, 'yes')}
                              className="px-2.5 py-0.5 rounded-full font-bold cursor-pointer"
                              style={{ backgroundColor: 'var(--d2-tile-mint-bg)', color: 'var(--d2-success)' }}
                            >
                              Yes
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFeedback(rec.past_event_id, 'no')}
                              className="px-2.5 py-0.5 rounded-full font-bold cursor-pointer"
                              style={{ backgroundColor: 'var(--d2-tile-blush-bg)', color: 'var(--d2-coral-deep)' }}
                            >
                              No
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  )
}

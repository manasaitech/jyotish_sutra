import { useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  TEMPERAMENTS,
  computeTemperamentScores,
  type TemperamentDefinition,
} from '../../components/dashboard/PersonalityDashboard'
import type { StructuredReport } from '../../types/structuredReport'
import { parseGeneralReport, type ParsedGeneralReport } from './structuredReportParser'
import ExpandableAiText from './ExpandableAiText'

interface PersonalityDashboardV2Props {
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

const TEMP_PALETTES: Record<string, { bg: string; border: string; ink: string; bar: string }> = {
  choleric: {
    bg: 'var(--d2-tile-blush-bg)',
    border: 'var(--d2-coral-border)',
    ink: 'var(--d2-coral-deep)',
    bar: 'var(--d2-tile-rose-bg)',
  },
  sanguine: {
    bg: 'var(--d2-tile-gold-bg)',
    border: 'var(--d2-accent-border)',
    ink: 'var(--d2-tile-gold-sub)',
    bar: 'var(--d2-coral-deep)',
  },
  melancholic: {
    bg: 'var(--d2-tile-mint-bg)',
    border: 'var(--d2-success-border)',
    ink: 'var(--d2-success)',
    bar: 'var(--d2-success)',
  },
  phlegmatic: {
    bg: 'var(--d2-tile-lavender-bg)',
    border: 'var(--d2-primary-soft)',
    ink: 'var(--d2-primary)',
    bar: 'var(--d2-primary)',
  },
}

export default function PersonalityDashboardV2({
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
}: PersonalityDashboardV2Props) {
  const scoresMap = useMemo(() => computeTemperamentScores(chartData, computed), [chartData, computed])
  const sortedTemps = useMemo(
    () => [...TEMPERAMENTS].sort((a, b) => (scoresMap[b.id] || 0) - (scoresMap[a.id] || 0)),
    [scoresMap]
  )
  const dominantTemp = sortedTemps[0]
  const secondaryTemp = sortedTemps[1]

  const [selectedTempId, setSelectedTempId] = useState<string>(dominantTemp.id)
  const activeTemp: TemperamentDefinition =
    TEMPERAMENTS.find((t) => t.id === selectedTempId) || dominantTemp

  const parsedGeneral = useMemo<ParsedGeneralReport | null>(() => {
    if (structuredData?.report) {
      return parseGeneralReport(structuredData.report)
    }
    return null
  }, [structuredData])

  const [selectedFindingIdx, setSelectedFindingIdx] = useState(0)
  const [checkedActions, setCheckedActions] = useState<Record<number, boolean>>({})
  const [rating, setRating] = useState(0)
  const [hoverRating, setHoverRating] = useState(0)
  const [feedbackSaved, setFeedbackSaved] = useState(false)
  const [showFullModal, setShowFullModal] = useState(false)

  const handleRate = async (stars: number) => {
    setRating(stars)
    try {
      await fetch(`${apiBaseUrl}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birth_details: birthData || null,
          tab: 'personality',
          user_prompt: 'Initial Personality & Archetype Analysis',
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

  const selectedFinding =
    parsedGeneral?.findings[selectedFindingIdx] || parsedGeneral?.findings[0] || null

  return (
    <div className="space-y-4">
      {/* ROW 1: Deep Sapphire Temperament Hero + 4 Interactive Element Tiles */}
      <section
        className="rounded-3xl p-5 sm:p-6 space-y-4"
        style={{
          backgroundColor: 'var(--d2-tile-royal-bg)',
          color: 'var(--d2-text-on-primary)',
          boxShadow: 'var(--d2-shadow-card)',
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: 'var(--d2-tile-gold-bg)',
                  color: 'var(--d2-text-main)',
                }}
              >
                Vedic Psychology · 4 Temperaments
              </span>
              <span
                className="px-3 py-1 rounded-full text-[11px] font-bold"
                style={{
                  backgroundColor: 'var(--d2-success-bg)',
                  color: 'var(--d2-success)',
                }}
              >
                Primary: {dominantTemp.name} ({scoresMap[dominantTemp.id]}%)
              </span>
              <span className="px-3 py-1 rounded-full bg-white/15 text-white text-[11px] font-semibold">
                Secondary: {secondaryTemp.name} ({scoresMap[secondaryTemp.id]}%)
              </span>
            </div>

            <h2 className="d2-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              {activeTemp.name} · {activeTemp.devanagari}
            </h2>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
              {activeTemp.astrologicalBasis}
            </p>
          </div>

          <button
            type="button"
            onClick={openChatbotSafely}
            className="px-4 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 self-start lg:self-center cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--d2-tile-gold-bg)',
              color: 'var(--d2-text-main)',
            }}
          >
            <span>🙏 Ask AI about Traits</span>
          </button>
        </div>

        {/* 4 Color-Blocked Interactive Temperament Selector Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {TEMPERAMENTS.map((t) => {
            const pal = TEMP_PALETTES[t.id] || TEMP_PALETTES.phlegmatic
            const active = t.id === activeTemp.id
            const score = scoresMap[t.id] || 0
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTempId(t.id)}
                className="text-left rounded-2xl p-3.5 transition-all cursor-pointer space-y-2"
                style={{
                  backgroundColor: pal.bg,
                  border: active ? '2px solid var(--d2-accent)' : `1px solid ${pal.border}`,
                  color: 'var(--d2-text-main)',
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                    <span className="material-symbols-outlined text-[18px]" style={{ color: pal.ink }}>
                      {t.icon}
                    </span>
                    <span>{t.name}</span>
                  </span>
                  <span className="text-xs font-extrabold tabular-nums" style={{ color: pal.ink }}>
                    {score}%
                  </span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-white/80 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${score}%`, backgroundColor: pal.bar }}
                  />
                </div>

                <p className="text-[11px] font-medium truncate" style={{ color: 'var(--d2-text-secondary)' }}>
                  {t.coreTraits}
                </p>
              </button>
            )
          })}
        </div>
      </section>

      {/* ROW 2: Selected Temperament Strengths / Watchouts / Growth Split */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
        <div
          className="rounded-3xl p-4 space-y-1.5"
          style={{
            backgroundColor: 'var(--d2-tile-mint-bg)',
            border: '1px solid var(--d2-success-border)',
          }}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--d2-success)' }}>
            Core Strengths
          </div>
          <p className="text-sm font-bold" style={{ color: 'var(--d2-text-main)' }}>
            {activeTemp.strengths}
          </p>
          <p className="text-xs" style={{ color: 'var(--d2-text-secondary)' }}>
            {activeTemp.element} expression: {activeTemp.coreTraits}
          </p>
        </div>

        <div
          className="rounded-3xl p-4 space-y-1.5"
          style={{
            backgroundColor: 'var(--d2-tile-blush-bg)',
            border: '1px solid var(--d2-coral-border)',
          }}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--d2-coral-deep)' }}>
            Pitfalls to Balance
          </div>
          <p className="text-sm font-bold" style={{ color: 'var(--d2-text-main)' }}>
            {activeTemp.challenges}
          </p>
          <p className="text-xs" style={{ color: 'var(--d2-text-secondary)' }}>
            Watch excess pressure or impulsive pacing under transit peaks.
          </p>
        </div>

        <div
          className="rounded-3xl p-4 space-y-1.5"
          style={{
            backgroundColor: 'var(--d2-tile-lavender-bg)',
            border: '1px solid var(--d2-primary-soft)',
          }}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--d2-primary)' }}>
            Vedic Growth Guidance
          </div>
          <p className="text-xs sm:text-sm font-semibold leading-relaxed" style={{ color: 'var(--d2-text-main)' }}>
            {activeTemp.recommendations}
          </p>
        </div>
      </section>

      {/* ROW 3: Personalized AI Reading OR Generate Gate */}
      {loadingInitial || (!initialReading && !historyLoaded) ? (
        <section className="d2-card p-6 flex items-center justify-center gap-3">
          <div
            className="w-6 h-6 rounded-full border-2 border-t-transparent animate-spin"
            style={{ borderColor: 'var(--d2-primary)', borderTopColor: 'transparent' }}
          />
          <span className="text-sm font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
            {loadingInitial ? 'Synthesizing your psychological profile…' : 'Restoring saved personality reading…'}
          </span>
        </section>
      ) : !initialReading ? (
        <section
          className="d2-card p-5 flex flex-col sm:flex-row items-center justify-between gap-4 border"
          style={{ backgroundColor: 'var(--d2-bg-ai)', borderColor: 'var(--d2-border)' }}
        >
          <div>
            <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
              Unlock Deep Personality &amp; Mind Reading
            </h3>
            <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--d2-text-secondary)' }}>
              {isFreemiumGated
                ? `Free Queries Remaining: ${Math.max(0, 3 - freeQueriesUsed)} / 3`
                : 'Generate personalized insights covering Lagna, Moon Nakshatra, and hidden mental strengths.'}
            </p>
          </div>
          {isFreemiumGated && freeQueriesUsed >= 3 ? (
            <button
              type="button"
              onClick={() => onOpenPricing?.()}
              className="px-5 py-2.5 rounded-full text-xs font-bold cursor-pointer shrink-0"
              style={{ backgroundColor: 'var(--d2-primary)', color: 'var(--d2-text-on-primary)' }}
            >
              Upgrade Plan
            </button>
          ) : (
            <button
              type="button"
              onClick={onGenerate}
              className="px-5 py-2.5 rounded-full text-xs font-bold cursor-pointer shrink-0 inline-flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--d2-primary)', color: 'var(--d2-text-on-primary)' }}
            >
              <span className="material-symbols-outlined text-base">bolt</span>
              <span>Generate Personality Reading</span>
            </button>
          )}
        </section>
      ) : (
        <>
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-7 d2-card p-5 flex flex-col justify-between gap-3">
              {parsedGeneral && parsedGeneral.findings.length > 0 ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
                      Key Chart Discoveries
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {parsedGeneral.findings.map((f, idx) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSelectedFindingIdx(idx)}
                          className="px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer transition-colors"
                          style={{
                            backgroundColor: idx === selectedFindingIdx ? 'var(--d2-primary)' : 'var(--d2-bg-page)',
                            borderColor: idx === selectedFindingIdx ? 'var(--d2-primary)' : 'var(--d2-border)',
                            color: idx === selectedFindingIdx ? 'var(--d2-text-on-primary)' : 'var(--d2-text-main)',
                          }}
                        >
                          {f.title}
                        </button>
                      ))}
                    </div>
                  </div>
                  {selectedFinding && (
                    <div
                      className="rounded-2xl p-4 space-y-2 border"
                      style={{ backgroundColor: 'var(--d2-bg-page)', borderColor: 'var(--d2-border-subtle)' }}
                    >
                      <div className="text-sm font-bold" style={{ color: 'var(--d2-text-main)' }}>
                        {selectedFinding.title}
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
                        <ExpandableAiText
                          text={selectedFinding.details}
                          max={220}
                          title={selectedFinding.title}
                          eyebrow="Personality & Mindset"
                          reason={selectedFinding.reason}
                          placements={parsedGeneral.meta.placements}
                        />
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <div className="markdown-container text-xs sm:text-sm leading-relaxed">
                  <ReactMarkdown>{initialReading}</ReactMarkdown>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 d2-card p-5 flex flex-col justify-between gap-3">
              <h3 className="d2-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
                Mindset Habits
              </h3>
              <div className="space-y-2 flex-1">
                {(parsedGeneral?.actions.length
                  ? parsedGeneral.actions
                  : [activeTemp.recommendations]
                )
                  .slice(0, 3)
                  .map((act, idx) => {
                    const checked = Boolean(checkedActions[idx])
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setCheckedActions((p) => ({ ...p, [idx]: !checked }))}
                        className="w-full text-left rounded-2xl p-3 flex items-start gap-2.5 border transition-all cursor-pointer"
                        style={{
                          backgroundColor: checked ? 'var(--d2-tile-mint-bg)' : 'var(--d2-bg-page)',
                          borderColor: checked ? 'var(--d2-success-border)' : 'var(--d2-border-subtle)',
                        }}
                      >
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold"
                          style={{
                            backgroundColor: checked ? 'var(--d2-success)' : 'var(--d2-bg-card)',
                            border: checked ? 'none' : '1.5px solid var(--d2-border)',
                            color: 'var(--d2-text-on-primary)',
                          }}
                        >
                          {checked ? '✓' : ''}
                        </span>
                        <span className="text-xs font-medium" style={{ color: 'var(--d2-text-main)' }}>
                          {stripMd(act)}
                        </span>
                      </button>
                    )
                  })}
              </div>
            </div>
          </section>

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
                        className="p-0.5 cursor-pointer"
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
                onClick={() => setShowFullModal(true)}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer"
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
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--d2-bg-page)',
                  borderColor: 'var(--d2-border)',
                  color: 'var(--d2-text-secondary)',
                }}
              >
                <span className="material-symbols-outlined text-sm">refresh</span>
                <span>Refresh</span>
              </button>
            </div>
          </section>
        </>
      )}

      {showFullModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Full Personality Report"
          onClick={() => setShowFullModal(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col border"
            style={{ backgroundColor: 'var(--d2-bg-card)', borderColor: 'var(--d2-border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-6 py-4 flex items-center justify-between gap-3 shrink-0"
              style={{ backgroundColor: 'var(--d2-tile-royal-bg)', color: 'var(--d2-text-on-primary)' }}
            >
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--d2-accent)' }}>
                  {dominantTemp.name} Primary Archetype
                </div>
                <h3 className="d2-display text-xl font-bold text-white">Full Personality Analysis</h3>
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
                      style={{ backgroundColor: 'var(--d2-bg-page)', borderColor: 'var(--d2-border-subtle)' }}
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

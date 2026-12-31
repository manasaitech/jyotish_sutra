/**
 * StructuredReportView — Enterprise React renderer for structured JSON reports.
 *
 * Maps the structured report JSON to premium, visually rich React components:
 *   header → Report Header Card
 *   executiveSummary → Summary Card
 *   sections[].summary → Section Summary Panel
 *   sections[].table → Data Table
 *   sections[].planetaryFactors → Planet Impact Cards
 *   sections[].keyObservations → Observation Badge List
 *   importantYogas → Yoga Cards
 *   doshas → Dosha Severity Table
 *   overallRecommendations → Checklist
 *   upcomingPeriods → Timeline
 *   disclaimer → Disclaimer Callout
 */

import { useState } from 'react'
import { useDesign } from '../../context/DesignContext'
import { isBentoDesign } from '../../designs/registry'
import StructuredReportV2 from '../../designs/design_2/StructuredReportV2'
import type {
  StructuredReport,
  ReportHeader,
  ReportSection,
} from '../../types/structuredReport'

// ═══════════════════════════════════════════════════════════════
// TEXT HIGHLIGHTING HELPER
// ═══════════════════════════════════════════════════════════════

function renderHighlightedText(text: string | null | undefined) {
  if (!text) return null
  const parts = text.split('**')
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <strong key={i} className="text-primary font-extrabold bg-primary/5 px-1 rounded-xs">
            {part}
          </strong>
        ) : (
          part
        )
      )}
    </>
  )
}

// ═══════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════

interface StructuredReportViewProps {
  report: StructuredReport
}

export default function StructuredReportView({ report }: StructuredReportViewProps) {
  const { activeDesign } = useDesign()
  const r = report?.report
  if (!r) return null

  if (isBentoDesign(activeDesign)) {
    return <StructuredReportV2 report={report} />
  }

  return (
    <div className="space-y-5 animate-fade-in-up">
      {/* Header Card */}
      {r.header && <HeaderCard header={r.header} />}

      {/* Sections */}
      {r.sections?.map((section, i) => (
        <SectionPanel key={section.sectionId || i} section={section} />
      ))}

      {/* Disclaimer */}
      {r.disclaimer && <DisclaimerCard text={r.disclaimer} />}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════
// HEADER CARD
// ═══════════════════════════════════════════════════════════════

function HeaderCard({ header }: { header: ReportHeader }) {
  return (
    <div className="celestial-card rounded-2xl p-5 sm:p-6 border border-primary/20 bg-gradient-to-br from-primary-fixed/40 via-surface to-surface">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center text-white shrink-0 shadow-md">
          <span className="material-symbols-outlined text-xl" style={{ fontVariationSettings: "'FILL' 1" }}>
            auto_awesome
          </span>
        </div>
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-xl font-bold text-primary leading-tight">
            {header.title || 'Vedic Analysis Report'}
          </h2>
          {header.reportType && (
            <span className="inline-block mt-1 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary rounded-full">
              {header.reportType}
            </span>
          )}
          {header.birthSummary && (
            <p className="mt-2 text-xs text-on-surface-variant leading-relaxed">
              {header.birthSummary}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════
// SECTION PANEL (Summary + Table)
// ═══════════════════════════════════════════════════════════════

function SectionPanel({ section }: { section: ReportSection }) {
  const [isExpanded, setIsExpanded] = useState(true)
  
  const getHeaderIcon = (id: string) => {
    switch (id) {
      case 'food': return 'restaurant'
      case 'remedies': return 'spa'
      case 'career': return 'work'
      case 'finance': return 'payments'
      case 'personality': return 'psychology'
      case 'spiritual': return 'self_improvement'
      case 'overview': return 'visibility'
      case 'wounds_trauma': return 'healing'
      case 'gifts_talents': return 'diamond'
      case 'soul_growth': return 'route'
      default: return 'medical_information'
    }
  }

  const headerIcon = getHeaderIcon(section.sectionId)
  const rows = section.table || []

  // Extract all recommended actions from the rows
  const allActions = rows.flatMap(row => row.recommendedActions || []).filter(Boolean)

  // Extract timeline details from the astrologicalReason brackets e.g. [Oct 2024 to May 2031]
  const timelines = rows
    .map(row => {
      const reason = row.astrologicalReason || ''
      const match = reason.match(/\[(.*?)\]/)
      return match ? match[1] : null
    })
    .filter(Boolean)

  return (
    <div className="celestial-card rounded-2xl border border-outline-variant/50 overflow-hidden">
      {/* Section Header */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between p-5 sm:p-6 cursor-pointer hover:bg-primary-fixed/10 transition-colors bg-transparent border-none text-left"
      >
        <div className="flex items-center gap-2.5">
          <span className="material-symbols-outlined text-primary text-xl" style={{ fontVariationSettings: "'FILL' 1" }}>
            {headerIcon}
          </span>
          <h3 className="font-display text-base sm:text-lg font-bold text-primary">
            {section.title}
          </h3>
        </div>
        <span className={`material-symbols-outlined text-on-surface-variant transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}>
          expand_more
        </span>
      </button>

      {/* Section Content */}
      <div className={`transition-all duration-300 overflow-hidden ${isExpanded ? 'max-h-[3000px] opacity-100' : 'max-h-0 opacity-0'}`}>
        <div className="px-5 sm:px-6 pb-5 sm:pb-6 space-y-5 border-t border-outline-variant/15 pt-5">
          
          {/* 1. KEY DISCOVERIES */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base">wb_sunny</span>
              KEY DISCOVERIES
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rows.map((row, i) => (
                <div key={i} className="celestial-card p-4 rounded-xl border border-outline-variant/40 bg-surface/50 space-y-2.5 transition-all hover:scale-[1.01] hover:border-primary/30 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px] font-bold tracking-wide bg-primary/10 text-primary rounded-full border border-primary/20">
                        {row.primaryFinding}
                      </span>
                    </div>
                    <p className="text-xs text-on-background leading-relaxed font-medium">
                      {renderHighlightedText(row.details)}
                    </p>
                  </div>
                  {row.astrologicalReason && (
                    <div className="pt-2 border-t border-outline-variant/10 text-[10px] text-on-surface-variant italic leading-relaxed">
                      {renderHighlightedText(row.astrologicalReason)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 2. WHY THIS MATTERS */}
          {section.summary && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base">help_outline</span>
                Why
              </h4>
              <p className="text-xs leading-relaxed text-on-surface-variant bg-surface/40 rounded-xl p-3.5 border border-outline-variant/20">
                {renderHighlightedText(section.summary)}
              </p>
            </div>
          )}

          {/* 3. CURRENT PHASE & TIMELINE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base">hourglass_empty</span>
                Current Phase
              </h4>
              <div className="bg-surface/30 rounded-xl p-3 border border-outline-variant/20 text-xs text-on-surface-variant flex items-center gap-2">
                <span className="w-2 h-2 bg-primary rounded-full animate-pulse" />
                <span>Active influence shaping current life patterns</span>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base">calendar_today</span>
                Timeline
              </h4>
              <div className="bg-surface/30 rounded-xl p-3 border border-outline-variant/20 text-xs text-on-surface-variant space-y-1.5">
                {timelines.length > 0 ? (
                  timelines.map((time, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-xs text-primary">schedule</span>
                      <span>{time}</span>
                    </div>
                  ))
                ) : (
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-xs text-primary">schedule</span>
                    <span>Vimshottari Dasha cycles active</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4. GUIDANCE */}
          {allActions.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base">check_circle</span>
                Guidance
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {allActions.map((action, j) => (
                  <div
                    key={j}
                    className="flex items-start gap-2 p-3 rounded-xl text-xs leading-relaxed guidance-box"
                  >
                    <span className="material-symbols-outlined text-sm mt-0.5 guidance-icon">
                      done_outline
                    </span>
                    <span>{renderHighlightedText(action)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  )
}



// ═══════════════════════════════════════════════════════════════
// DISCLAIMER CALLOUT
// ═══════════════════════════════════════════════════════════════

function DisclaimerCard({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl px-4 py-3 disclaimer-card">
      <span className="material-symbols-outlined text-base mt-0.5 shrink-0 disclaimer-icon">
        info
      </span>
      <p className="text-[11px] leading-relaxed italic disclaimer-text">
        {text}
      </p>
    </div>
  )
}

import { useState, type RefObject } from 'react'
import type {
  ParsedCareerReport,
  ParsedFinanceReport,
  ParsedGeneralReport,
  ParsedHealthReport,
  ParsedPastEventsReport,
  ParsedRemediesReport,
  ParsedStrategicReport,
} from '../structuredReportParser'
import {
  ActionChecklistCard,
  AstrologicalBasisDrawer,
  DisclaimerBar,
  HeroStripV2,
} from './ReportSharedV2'

interface SharedDrawerProps {
  basisExpanded: boolean
  onToggleBasis: () => void
  onOpenBasis: () => void
  basisRef: RefObject<HTMLDivElement | null>
}

export function HealthReportViewV2({
  health,
  basisExpanded,
  onToggleBasis,
  onOpenBasis,
  basisRef,
}: { health: ParsedHealthReport } & SharedDrawerProps) {
  return (
    <div className="space-y-4">
      <HeroStripV2
        meta={health.meta}
        categoryIcon="medical_services"
        highlightIcon="favorite"
        highlightTone="success"
        highlightLabel="Constitution"
        highlightTitle={health.constitutionTitle}
        highlightSub={health.constitutionSub}
        takeaway={health.heroTakeaway}
        onOpenBasis={onOpenBasis}
      />

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Protective Factors & Strengths */}
        <div className="lg:col-span-7 d2-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--d2-success)' }}
            >
              <span className="material-symbols-outlined text-base">shield</span>
              <span>Protective Strengths &amp; Resilience</span>
            </div>

            {health.strengthTags.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {health.strengthTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border"
                    style={{
                      backgroundColor: 'var(--d2-success-bg)',
                      borderColor: 'var(--d2-success-border)',
                      color: 'var(--d2-success)',
                    }}
                  >
                    <span>✓</span>
                    <span>{tag}</span>
                  </span>
                ))}
              </div>
            )}

            <p className="text-sm leading-relaxed" style={{ color: 'var(--d2-text-main)' }}>
              {health.strengthsText || health.heroTakeaway}
            </p>
          </div>

          {health.dashaWindowDetails && (
            <div
              className="rounded-2xl border p-3.5 space-y-1"
              style={{
                backgroundColor: 'var(--d2-primary-soft)',
                borderColor: 'var(--d2-border)',
              }}
            >
              <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--d2-primary)' }}>
                <span className="material-symbols-outlined text-sm">schedule</span>
                <span>{health.dashaWindowTitle}</span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--d2-text-main)' }}>
                {health.dashaWindowDetails}
              </p>
            </div>
          )}
        </div>

        {/* Right: Physiological Sensitivities */}
        <div className="lg:col-span-5 d2-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--d2-coral-deep)' }}
            >
              <span className="material-symbols-outlined text-base">monitor_heart</span>
              <span>Body Sensitivities to Watch</span>
            </div>

            {health.vulnerabilityTags.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {health.vulnerabilityTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border"
                    style={{
                      backgroundColor: 'var(--d2-coral-bg)',
                      borderColor: 'var(--d2-coral-border)',
                      color: 'var(--d2-coral-deep)',
                    }}
                  >
                    <span>•</span>
                    <span>{tag}</span>
                  </span>
                ))}
              </div>
            )}

            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
              {health.vulnerabilityText}
            </p>
          </div>

          {health.vulnerabilityTrigger && (
            <div
              className="rounded-2xl border p-3.5 text-xs leading-relaxed flex items-start gap-2.5"
              style={{
                backgroundColor: 'var(--d2-coral-bg)',
                borderColor: 'var(--d2-coral-border)',
                color: 'var(--d2-coral-deep)',
              }}
            >
              <span className="material-symbols-outlined text-base shrink-0 mt-0.5">info</span>
              <span>{health.vulnerabilityTrigger}</span>
            </div>
          )}
        </div>
      </section>

      <ActionChecklistCard
        title="Daily Wellness Routine"
        subtitle="Check off restorative practices to build steady vitality."
        actions={health.actions}
        copyTitle="Wellness Routine"
      />

      <AstrologicalBasisDrawer
        meta={health.meta}
        expanded={basisExpanded}
        onToggle={onToggleBasis}
        drawerRef={basisRef}
      />

      <DisclaimerBar text={health.disclaimer} />
    </div>
  )
}

export function CareerReportViewV2({
  career,
  basisExpanded,
  onToggleBasis,
  basisRef,
}: { career: ParsedCareerReport } & SharedDrawerProps) {
  const [expandedTrackId, setExpandedTrackId] = useState<string | null>(null)

  // Avoid duplicating track actions inside the checklist if non-track actions already exist
  const trackActionSet = new Set(
    career.tracks.map((t) => (t.action || '').toLowerCase()).filter(Boolean)
  )
  const uniqueChecklistActions = career.actions.filter(
    (act) => !trackActionSet.has(act.toLowerCase())
  )
  const checklistActions =
    uniqueChecklistActions.length > 0 ? uniqueChecklistActions : career.actions

  return (
    <div className="space-y-3.5">
      {/* Row 1: Visual Color-Coordinated Career Path Tiles immediately under Career Horoscope Analysis */}
      {career.tracks.length > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-stretch">
          {career.tracks.map((track, idx) => {
            const isPrimary = idx === 0
            const isExpanded = expandedTrackId === track.id
            const tileBg = isPrimary ? 'var(--d2-tile-royal-bg)' : 'var(--d2-tile-lavender-bg)'
            const tileInk = isPrimary ? 'var(--d2-tile-royal-ink)' : 'var(--d2-tile-lavender-ink)'
            const tileSub = isPrimary ? 'var(--d2-tile-royal-sub)' : 'var(--d2-tile-lavender-sub)'
            const tileIcon = isPrimary ? 'var(--d2-tile-royal-icon)' : 'var(--d2-tile-lavender-icon)'

            return (
              <div
                key={track.id}
                className="rounded-[24px] p-5 flex flex-col justify-between gap-3.5 border transition-all"
                style={{
                  backgroundColor: tileBg,
                  borderColor: isPrimary ? 'transparent' : 'var(--d2-border)',
                  boxShadow: 'var(--d2-shadow-card)',
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider shrink-0"
                      style={{ color: tileIcon }}
                    >
                      <span className="material-symbols-outlined text-lg leading-none">
                        {isPrimary ? 'work' : 'hub'}
                      </span>
                      <span>{track.label}</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => setExpandedTrackId(isExpanded ? null : track.id)}
                      className="text-xs font-semibold px-2.5 py-1 rounded-full cursor-pointer inline-flex items-center gap-1"
                      style={{
                        backgroundColor: isPrimary ? 'rgba(255,255,255,0.14)' : 'var(--d2-bg-card)',
                        color: tileInk,
                      }}
                    >
                      <span>{isExpanded ? 'Less' : 'Details'}</span>
                      <span className="material-symbols-outlined text-sm leading-none">
                        {isExpanded ? 'expand_less' : 'expand_more'}
                      </span>
                    </button>
                  </div>

                  <h4
                    className="d2-display text-2xl font-bold leading-tight"
                    style={{ color: tileInk }}
                  >
                    {track.title}
                  </h4>

                  {track.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {track.tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-3 py-1 rounded-full text-xs font-semibold"
                          style={{
                            backgroundColor: isPrimary ? 'rgba(255,255,255,0.16)' : 'var(--d2-bg-card)',
                            color: tileInk,
                          }}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {isExpanded && (
                    <p className="text-xs sm:text-sm leading-relaxed pt-1" style={{ color: tileSub }}>
                      {track.details}
                    </p>
                  )}
                </div>

                {track.action && (
                  <div
                    className="rounded-2xl px-3.5 py-2.5 text-xs font-medium flex items-center gap-2"
                    style={{
                      backgroundColor: isPrimary ? 'rgba(255,255,255,0.12)' : 'var(--d2-bg-card)',
                      color: tileInk,
                    }}
                  >
                    <span
                      className="material-symbols-outlined text-base shrink-0"
                      style={{ color: tileIcon }}
                    >
                      arrow_forward
                    </span>
                    <span className="line-clamp-2">{track.action}</span>
                  </div>
                )}
              </div>
            )
          })}
        </section>
      )}

      {/* Row 2: Visual Strengths Badges + Timing Meter & Concise Next Steps */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        <div className="lg:col-span-6 d2-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--d2-primary)' }}
            >
              <span className="material-symbols-outlined text-base">workspace_premium</span>
              <span>Core Edge</span>
            </div>

            {career.qualityTags.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {career.qualityTags.map((tag, i) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border"
                    style={{
                      backgroundColor: i % 2 === 0 ? 'var(--d2-success-bg)' : 'var(--d2-primary-soft)',
                      borderColor: i % 2 === 0 ? 'var(--d2-success-border)' : 'var(--d2-border)',
                      color: i % 2 === 0 ? 'var(--d2-success)' : 'var(--d2-primary)',
                    }}
                  >
                    <span>✓</span>
                    <span>{tag}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm font-medium leading-relaxed" style={{ color: 'var(--d2-text-main)' }}>
                {career.qualitiesText}
              </p>
            )}
          </div>

          {career.timingText && (
            <div
              className="rounded-2xl border p-3.5 space-y-2"
              style={{
                backgroundColor: 'var(--d2-tile-gold-bg)',
                borderColor: 'var(--d2-amber-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-bold" style={{ color: 'var(--d2-tile-gold-icon)' }}>
                <span className="inline-flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-sm">schedule</span>
                  <span>{career.timingTitle}</span>
                </span>
                {career.meta.dashaBadge && (
                  <span className="px-2 py-0.5 rounded-full text-[11px]" style={{ backgroundColor: 'rgba(255,255,255,0.55)', color: 'var(--d2-text-main)' }}>
                    {career.meta.dashaBadge}
                  </span>
                )}
              </div>
              <p className="text-xs font-medium leading-snug" style={{ color: 'var(--d2-text-main)' }}>
                {career.timingText}
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-6">
          <ActionChecklistCard
            title="Next Career Moves"
            actions={checklistActions}
            copyTitle="Career Plan"
          />
        </div>
      </section>

      <AstrologicalBasisDrawer
        meta={career.meta}
        expanded={basisExpanded}
        onToggle={onToggleBasis}
        drawerRef={basisRef}
        extras={{ yogas: career.yogas }}
      />

      <DisclaimerBar text={career.disclaimer} />
    </div>
  )
}

export function FinanceReportViewV2({
  finance,
  basisExpanded,
  onToggleBasis,
  onOpenBasis,
  basisRef,
}: { finance: ParsedFinanceReport } & SharedDrawerProps) {
  return (
    <div className="space-y-4">
      <HeroStripV2
        meta={finance.meta}
        categoryIcon="payments"
        highlightIcon="account_balance_wallet"
        highlightTone="success"
        highlightLabel="Wealth Profile"
        highlightTitle={finance.wealthStyleTitle}
        highlightSub={finance.wealthStyleSub}
        takeaway={finance.heroTakeaway}
        onOpenBasis={onOpenBasis}
      />

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 d2-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--d2-success)' }}
            >
              <span className="material-symbols-outlined text-base">trending_up</span>
              <span>{finance.earningTitle}</span>
            </div>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--d2-text-main)' }}>
              {finance.earningText}
            </p>
            {finance.earningTags.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {finance.earningTags.map((tag) => (
                  <span
                    key={tag}
                    className="px-3 py-1 rounded-full text-xs font-semibold border"
                    style={{
                      backgroundColor: 'var(--d2-success-bg)',
                      borderColor: 'var(--d2-success-border)',
                      color: 'var(--d2-success)',
                    }}
                  >
                    + {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          {finance.timingText && (
            <div
              className="rounded-2xl border p-3.5 space-y-1"
              style={{
                backgroundColor: 'var(--d2-primary-soft)',
                borderColor: 'var(--d2-border)',
              }}
            >
              <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--d2-primary)' }}>
                <span className="material-symbols-outlined text-sm">calendar_clock</span>
                <span>{finance.timingTitle}</span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--d2-text-main)' }}>
                {finance.timingText}
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 d2-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--d2-coral-deep)' }}
            >
              <span className="material-symbols-outlined text-base">warning</span>
              <span>{finance.cautionTitle}</span>
            </div>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
              {finance.cautionText}
            </p>
          </div>

          {finance.cautionReason && (
            <div
              className="rounded-2xl border p-3.5 text-xs leading-relaxed flex items-start gap-2.5"
              style={{
                backgroundColor: 'var(--d2-coral-bg)',
                borderColor: 'var(--d2-coral-border)',
                color: 'var(--d2-coral-deep)',
              }}
            >
              <span className="material-symbols-outlined text-base shrink-0 mt-0.5">shield</span>
              <span>{finance.cautionReason}</span>
            </div>
          )}
        </div>
      </section>

      <ActionChecklistCard
        title="Wealth & Allocation Checklist"
        subtitle="Practical steps calibrated to your 2nd/11th-house cycle."
        actions={finance.actions}
        copyTitle="Finance Checklist"
      />

      <AstrologicalBasisDrawer
        meta={finance.meta}
        expanded={basisExpanded}
        onToggle={onToggleBasis}
        drawerRef={basisRef}
      />

      <DisclaimerBar text={finance.disclaimer} />
    </div>
  )
}

export function RemediesReportViewV2({
  remedies,
  basisExpanded,
  onToggleBasis,
  onOpenBasis,
  basisRef,
}: { remedies: ParsedRemediesReport } & SharedDrawerProps) {
  const [copiedMantra, setCopiedMantra] = useState(false)
  const [donePillars, setDonePillars] = useState<Set<string>>(() => new Set())

  const togglePillar = (key: string) => {
    setDonePillars((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const handleCopyMantra = () => {
    const text = `${remedies.mantra.title}: ${remedies.mantra.action || remedies.mantra.details}`
    navigator.clipboard?.writeText(text).catch(() => {})
    setCopiedMantra(true)
    setTimeout(() => setCopiedMantra(false), 2000)
  }

  const pillars = [
    {
      key: 'mantra',
      badge: 'Mantra & Sacred Sound',
      icon: 'record_voice_over',
      bg: 'var(--d2-primary-soft)',
      border: 'var(--d2-border)',
      accent: 'var(--d2-primary)',
      data: remedies.mantra,
      extraBtn: (
        <button
          type="button"
          onClick={handleCopyMantra}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
          style={{
            backgroundColor: 'var(--d2-bg-card)',
            borderColor: 'var(--d2-border)',
            color: 'var(--d2-primary)',
          }}
        >
          <span className="material-symbols-outlined text-sm">content_copy</span>
          <span>{copiedMantra ? 'Copied!' : 'Copy Mantra'}</span>
        </button>
      ),
    },
    {
      key: 'lifestyle',
      badge: 'Daily Lifestyle Sadhana',
      icon: 'wb_twilight',
      bg: 'var(--d2-success-bg)',
      border: 'var(--d2-success-border)',
      accent: 'var(--d2-success)',
      data: remedies.lifestyle,
      extraBtn: null,
    },
    {
      key: 'charity',
      badge: 'Practical Charity (Daana)',
      icon: 'volunteer_activism',
      bg: 'var(--d2-amber-bg)',
      border: 'var(--d2-amber-border)',
      accent: 'var(--d2-amber)',
      data: remedies.charity,
      extraBtn: null,
    },
  ]

  return (
    <div className="space-y-4">
      <HeroStripV2
        meta={remedies.meta}
        categoryIcon="self_improvement"
        highlightIcon="spa"
        highlightTone="primary"
        highlightLabel="Vedic Harmonization"
        highlightTitle={remedies.heroTitle}
        highlightSub={remedies.heroSub}
        takeaway={remedies.heroTakeaway}
        onOpenBasis={onOpenBasis}
      />

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        {pillars.map((pillar) => {
          const completed = donePillars.has(pillar.key)
          return (
            <div key={pillar.key} className="d2-card p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border"
                    style={{
                      backgroundColor: pillar.bg,
                      borderColor: pillar.border,
                      color: pillar.accent,
                    }}
                  >
                    <span className="material-symbols-outlined text-sm">{pillar.icon}</span>
                    <span>{pillar.badge}</span>
                  </span>
                </div>

                <h4 className="d2-display text-lg font-bold" style={{ color: 'var(--d2-text-main)' }}>
                  {pillar.data.title}
                </h4>

                <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
                  {pillar.data.details}
                </p>

                {pillar.data.action && (
                  <div
                    className="rounded-2xl border p-3 text-xs font-medium"
                    style={{
                      backgroundColor: pillar.bg,
                      borderColor: pillar.border,
                      color: 'var(--d2-text-main)',
                    }}
                  >
                    {pillar.data.action}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--d2-border-subtle)' }}>
                {pillar.extraBtn || <span />}
                <button
                  type="button"
                  onClick={() => togglePillar(pillar.key)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
                  style={{
                    backgroundColor: completed ? 'var(--d2-success)' : 'var(--d2-bg-page)',
                    borderColor: completed ? 'var(--d2-success)' : 'var(--d2-border)',
                    color: completed ? 'var(--d2-text-on-primary)' : 'var(--d2-text-main)',
                  }}
                >
                  <span className="material-symbols-outlined text-sm">
                    {completed ? 'check_circle' : 'radio_button_unchecked'}
                  </span>
                  <span>{completed ? 'Practiced Today' : 'Mark Done'}</span>
                </button>
              </div>
            </div>
          )
        })}
      </section>

      {remedies.extraActions.length > 0 && (
        <ActionChecklistCard
          title="Additional Remedy Steps"
          actions={remedies.extraActions}
          copyTitle="Remedy Schedule"
        />
      )}

      <AstrologicalBasisDrawer
        meta={remedies.meta}
        expanded={basisExpanded}
        onToggle={onToggleBasis}
        drawerRef={basisRef}
      />

      <DisclaimerBar text={remedies.disclaimer} />
    </div>
  )
}

export function StrategicReportViewV2({
  strategic,
  basisExpanded,
  onToggleBasis,
  onOpenBasis,
  basisRef,
}: { strategic: ParsedStrategicReport } & SharedDrawerProps) {
  const [selectedWindow, setSelectedWindow] = useState(0)
  const activeWin = strategic.windows[selectedWindow] || strategic.windows[0]

  return (
    <div className="space-y-4">
      <HeroStripV2
        meta={strategic.meta}
        categoryIcon="insights"
        highlightIcon="gavel"
        highlightTone={strategic.verdictTone}
        highlightLabel="Decision Verdict"
        highlightTitle={strategic.verdict}
        takeaway={strategic.heroTakeaway}
        onOpenBasis={onOpenBasis}
      />

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-6 d2-card p-5 space-y-3">
          <div
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
            style={{ color: 'var(--d2-success)' }}
          >
            <span className="material-symbols-outlined text-base">thumb_up</span>
            <span>Supporting Factors</span>
          </div>
          {strategic.supportingPoints.length > 1 ? (
            <ul className="space-y-2 text-sm" style={{ color: 'var(--d2-text-main)' }}>
              {strategic.supportingPoints.map((pt, i) => (
                <li
                  key={i}
                  className="px-3.5 py-2 rounded-2xl border text-xs sm:text-sm"
                  style={{ backgroundColor: 'var(--d2-success-bg)', borderColor: 'var(--d2-success-border)' }}
                >
                  {pt}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm leading-relaxed" style={{ color: 'var(--d2-text-main)' }}>
              {strategic.supportingText}
            </p>
          )}
        </div>

        <div className="lg:col-span-6 d2-card p-5 space-y-3">
          <div
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
            style={{ color: 'var(--d2-coral-deep)' }}
          >
            <span className="material-symbols-outlined text-base">warning</span>
            <span>Risk Factors &amp; Caution</span>
          </div>
          {strategic.riskPoints.length > 1 ? (
            <ul className="space-y-2 text-sm" style={{ color: 'var(--d2-coral-deep)' }}>
              {strategic.riskPoints.map((pt, i) => (
                <li
                  key={i}
                  className="px-3.5 py-2 rounded-2xl border text-xs sm:text-sm"
                  style={{ backgroundColor: 'var(--d2-coral-bg)', borderColor: 'var(--d2-coral-border)' }}
                >
                  {pt}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
              {strategic.riskText}
            </p>
          )}
        </div>
      </section>

      {strategic.windows.length > 0 && (
        <section className="d2-card p-5 space-y-3.5">
          <div
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
            style={{ color: 'var(--d2-primary)' }}
          >
            <span className="material-symbols-outlined text-base">calendar_month</span>
            <span>Decision Timing Windows</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {strategic.windows.map((win, idx) => {
              const selected = idx === selectedWindow
              return (
                <button
                  key={win.id}
                  type="button"
                  onClick={() => setSelectedWindow(idx)}
                  className="px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
                  style={{
                    backgroundColor: selected ? 'var(--d2-primary)' : 'var(--d2-bg-page)',
                    borderColor: selected ? 'var(--d2-primary)' : 'var(--d2-border)',
                    color: selected ? 'var(--d2-text-on-primary)' : 'var(--d2-text-main)',
                  }}
                >
                  {win.label}
                </button>
              )
            })}
          </div>

          {activeWin && (
            <div
              className="rounded-2xl border p-4 space-y-1.5"
              style={{ backgroundColor: 'var(--d2-bg-page)', borderColor: 'var(--d2-border)' }}
            >
              <div className="text-sm font-bold" style={{ color: 'var(--d2-text-main)' }}>
                {activeWin.label}
              </div>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
                {activeWin.details}
              </p>
              {activeWin.action && (
                <div className="text-xs font-semibold pt-1" style={{ color: 'var(--d2-success)' }}>
                  Suggested Move: {activeWin.action}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <ActionChecklistCard
        title="Strategic Action Plan"
        actions={strategic.actions}
        copyTitle="Strategic Plan"
      />

      <AstrologicalBasisDrawer
        meta={strategic.meta}
        expanded={basisExpanded}
        onToggle={onToggleBasis}
        drawerRef={basisRef}
      />

      <DisclaimerBar text={strategic.disclaimer} />
    </div>
  )
}

export function PastEventsReportViewV2({
  pastEvents,
  basisExpanded,
  onToggleBasis,
  onOpenBasis,
  basisRef,
}: { pastEvents: ParsedPastEventsReport } & SharedDrawerProps) {
  return (
    <div className="space-y-4">
      <HeroStripV2
        meta={pastEvents.meta}
        categoryIcon="history"
        highlightIcon="timeline"
        highlightTone="primary"
        highlightLabel="Discovered Milestones"
        highlightTitle={`${pastEvents.events.length} Chart Events`}
        takeaway={pastEvents.heroTakeaway}
        onOpenBasis={onOpenBasis}
      />

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {pastEvents.events.map((ev) => (
          <div key={ev.id} className="d2-card p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="d2-display text-lg font-bold" style={{ color: 'var(--d2-text-main)' }}>
                  {ev.category}
                </h4>
                {ev.window && (
                  <span className="text-xs font-medium" style={{ color: 'var(--d2-primary)' }}>
                    Window: {ev.window}
                  </span>
                )}
              </div>
              {ev.likelihood !== null && (
                <span
                  className="px-3 py-1 rounded-full text-xs font-bold border shrink-0"
                  style={{
                    backgroundColor: ev.likelihood >= 75 ? 'var(--d2-success-bg)' : 'var(--d2-amber-bg)',
                    borderColor: ev.likelihood >= 75 ? 'var(--d2-success-border)' : 'var(--d2-amber-border)',
                    color: ev.likelihood >= 75 ? 'var(--d2-success)' : 'var(--d2-amber)',
                  }}
                >
                  {ev.likelihood}% match
                </span>
              )}
            </div>

            {ev.likelihood !== null && (
              <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--d2-primary-soft)' }}>
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${ev.likelihood}%`,
                    backgroundColor: ev.likelihood >= 75 ? 'var(--d2-success)' : 'var(--d2-primary)',
                  }}
                />
              </div>
            )}

            <p className="text-sm leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
              {ev.details}
            </p>
          </div>
        ))}
      </section>

      <AstrologicalBasisDrawer
        meta={pastEvents.meta}
        expanded={basisExpanded}
        onToggle={onToggleBasis}
        drawerRef={basisRef}
      />

      <DisclaimerBar text={pastEvents.disclaimer} />
    </div>
  )
}

export function GeneralReportViewV2({
  general,
  basisExpanded,
  onToggleBasis,
  onOpenBasis,
  basisRef,
}: { general: ParsedGeneralReport } & SharedDrawerProps) {
  const [selectedIdx, setSelectedIdx] = useState(0)
  const selectedFinding = general.findings[selectedIdx] || general.findings[0]

  return (
    <div className="space-y-4">
      <HeroStripV2
        meta={general.meta}
        categoryIcon="auto_awesome"
        highlightIcon="stars"
        highlightTone="primary"
        highlightLabel={general.primaryHighlightLabel}
        highlightTitle={general.primaryHighlightTitle}
        takeaway={general.heroTakeaway}
        onOpenBasis={onOpenBasis}
      />

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 d2-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--d2-primary)' }}
              >
                <span className="material-symbols-outlined text-base">auto_awesome</span>
                <span>Key Discoveries ({general.findings.length})</span>
              </div>
              <span className="text-xs" style={{ color: 'var(--d2-text-secondary)' }}>
                Select a theme to inspect
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Report discoveries">
              {general.findings.map((finding, idx) => {
                const active = idx === selectedIdx
                return (
                  <button
                    key={finding.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedIdx(idx)}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--d2-primary)' : 'var(--d2-bg-page)',
                      borderColor: active ? 'var(--d2-primary)' : 'var(--d2-border)',
                      color: active ? 'var(--d2-text-on-primary)' : 'var(--d2-text-main)',
                    }}
                  >
                    {finding.title}
                  </button>
                )
              })}
            </div>

            {selectedFinding && (
              <div
                className="rounded-2xl border p-4 space-y-2.5"
                style={{
                  backgroundColor: 'var(--d2-bg-page)',
                  borderColor: 'var(--d2-border)',
                }}
              >
                <h4 className="d2-display text-lg font-bold" style={{ color: 'var(--d2-text-main)' }}>
                  {selectedFinding.title}
                </h4>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
                  {selectedFinding.details}
                </p>
                {selectedFinding.reason && (
                  <div
                    className="pt-2 border-t text-xs flex items-center gap-1.5"
                    style={{ borderColor: 'var(--d2-border-subtle)', color: 'var(--d2-primary)' }}
                  >
                    <span className="material-symbols-outlined text-sm">schedule</span>
                    <span>{selectedFinding.reason}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <ActionChecklistCard
            title="Practical Guidance"
            subtitle="Interactive action steps from your chart."
            actions={general.actions}
            copyTitle="Action Plan"
          />
        </div>
      </section>

      <AstrologicalBasisDrawer
        meta={general.meta}
        expanded={basisExpanded}
        onToggle={onToggleBasis}
        drawerRef={basisRef}
        extras={{ yogas: general.yogas, doshas: general.doshas }}
      />

      <DisclaimerBar text={general.disclaimer} />
    </div>
  )
}

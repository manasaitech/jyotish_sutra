import { useState, type RefObject } from 'react'
import type { ParsedMeta } from '../structuredReportParser'

export type BadgeTone = 'amber' | 'primary' | 'success' | 'coral'

function getTonePalette(tone: BadgeTone) {
  switch (tone) {
    case 'success':
      return {
        bg: 'var(--d2-success-bg)',
        border: 'var(--d2-success-border)',
        text: 'var(--d2-success)',
        iconBg: 'var(--d2-bg-card)',
      }
    case 'coral':
      return {
        bg: 'var(--d2-coral-bg)',
        border: 'var(--d2-coral-border)',
        text: 'var(--d2-coral-deep)',
        iconBg: 'var(--d2-bg-card)',
      }
    case 'primary':
      return {
        bg: 'var(--d2-primary-soft)',
        border: 'var(--d2-border)',
        text: 'var(--d2-primary)',
        iconBg: 'var(--d2-bg-card)',
      }
    default:
      return {
        bg: 'var(--d2-amber-bg)',
        border: 'var(--d2-amber-border)',
        text: 'var(--d2-amber)',
        iconBg: 'var(--d2-accent-soft)',
      }
  }
}

export function HeroStripV2({
  meta,
  categoryIcon = 'eco',
  highlightIcon = 'auto_awesome',
  highlightTone = 'amber',
  highlightLabel,
  highlightTitle,
  highlightSub,
  takeaway,
  onOpenBasis,
}: {
  meta: ParsedMeta
  categoryIcon?: string
  highlightIcon?: string
  highlightTone?: BadgeTone
  highlightLabel: string
  highlightTitle: string
  highlightSub?: string
  takeaway: string
  onOpenBasis: () => void
}) {
  const palette = getTonePalette(highlightTone)

  return (
    <section className="d2-card p-5 space-y-4">
      <div
        className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 pb-4 border-b"
        style={{ borderColor: 'var(--d2-border-subtle)' }}
      >
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wide border"
              style={{
                backgroundColor: 'var(--d2-primary-soft)',
                borderColor: 'var(--d2-border)',
                color: 'var(--d2-primary)',
              }}
            >
              <span className="material-symbols-outlined text-sm">{categoryIcon}</span>
              <span>{meta.reportType}</span>
            </span>

            {meta.dashaBadge && (
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border"
                style={{
                  backgroundColor: 'var(--d2-amber-bg)',
                  borderColor: 'var(--d2-amber-border)',
                  color: 'var(--d2-amber)',
                }}
              >
                <span className="material-symbols-outlined text-sm">calendar_clock</span>
                <span>{meta.dashaBadge}</span>
              </span>
            )}
          </div>

          {(meta.userName || meta.birthLine) && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" style={{ color: 'var(--d2-text-secondary)' }}>
              {meta.userName && (
                <span className="font-semibold" style={{ color: 'var(--d2-text-main)' }}>
                  {meta.userName}
                </span>
              )}
              {meta.userName && meta.birthLine && <span aria-hidden="true">•</span>}
              {meta.birthLine && <span>{meta.birthLine}</span>}
              {meta.location && (
                <>
                  <span aria-hidden="true">•</span>
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border"
                    style={{
                      backgroundColor: 'var(--d2-success-bg)',
                      borderColor: 'var(--d2-success-border)',
                      color: 'var(--d2-success)',
                    }}
                  >
                    <span className="material-symbols-outlined text-xs">location_on</span>
                    <span>{meta.location}</span>
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        <div
          className="flex items-center gap-3 px-4 py-3 rounded-2xl border shrink-0 max-w-full md:max-w-xs"
          style={{
            backgroundColor: palette.bg,
            borderColor: palette.border,
          }}
        >
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
            style={{
              backgroundColor: palette.iconBg,
              color: palette.text,
            }}
          >
            <span className="material-symbols-outlined text-xl">{highlightIcon}</span>
          </div>
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-wider font-semibold truncate" style={{ color: palette.text }}>
              {highlightLabel}
            </div>
            <div className="text-base font-bold leading-snug line-clamp-2" style={{ color: 'var(--d2-text-main)' }}>
              {highlightTitle}
            </div>
            {highlightSub && (
              <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--d2-text-secondary)' }}>
                {highlightSub}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <p className="text-sm sm:text-[15px] leading-relaxed max-w-2xl" style={{ color: 'var(--d2-text-main)' }}>
          {takeaway}
        </p>

        {meta.placements.length > 0 && (
          <button
            type="button"
            onClick={onOpenBasis}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer shrink-0 self-start md:self-auto"
            style={{
              backgroundColor: 'var(--d2-primary-soft)',
              borderColor: 'var(--d2-border)',
              color: 'var(--d2-primary)',
            }}
          >
            <span className="material-symbols-outlined text-sm">orbit</span>
            <span>Why this? ({meta.placements.length} placements)</span>
          </button>
        )}
      </div>
    </section>
  )
}

export function ActionChecklistCard({
  title = 'Actionable Guidance',
  subtitle,
  actions,
  copyTitle = 'Action Plan',
}: {
  title?: string
  subtitle?: string
  actions: string[]
  copyTitle?: string
}) {
  const [checked, setChecked] = useState<Set<number>>(() => new Set())
  const [copied, setCopied] = useState(false)

  if (!actions || actions.length === 0) return null

  const toggle = (idx: number) => {
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(idx)) next.delete(idx)
      else next.add(idx)
      return next
    })
  }

  const handleCopy = () => {
    const text = `${copyTitle}:\n- ${actions.join('\n- ')}`
    navigator.clipboard?.writeText(text).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="d2-card p-5 h-full flex flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--d2-success)' }}
            >
              <span className="material-symbols-outlined text-base">checklist</span>
              <span>{title}</span>
            </div>
            {subtitle && (
              <p className="text-xs mt-0.5" style={{ color: 'var(--d2-text-secondary)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <span className="text-xs font-semibold shrink-0" style={{ color: 'var(--d2-success)' }}>
            {checked.size}/{actions.length} done
          </span>
        </div>

        <div className="space-y-2">
          {actions.map((act, idx) => {
            const done = checked.has(idx)
            return (
              <button
                key={idx}
                type="button"
                onClick={() => toggle(idx)}
                className="w-full text-left px-3.5 py-2.5 rounded-2xl border flex items-start gap-2.5 text-xs leading-relaxed transition-colors cursor-pointer"
                style={{
                  backgroundColor: done ? 'var(--d2-success-bg)' : 'var(--d2-bg-page)',
                  borderColor: done ? 'var(--d2-success-border)' : 'var(--d2-border)',
                  color: done ? 'var(--d2-success)' : 'var(--d2-text-main)',
                }}
              >
                <span className="material-symbols-outlined text-base shrink-0 mt-0.5">
                  {done ? 'check_circle' : 'radio_button_unchecked'}
                </span>
                <span className={done ? 'line-through opacity-85' : ''}>{act}</span>
              </button>
            )
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={handleCopy}
        className="self-start inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer"
        style={{
          backgroundColor: 'var(--d2-success-bg)',
          borderColor: 'var(--d2-success-border)',
          color: 'var(--d2-success)',
        }}
      >
        <span className="material-symbols-outlined text-sm">content_copy</span>
        <span>{copied ? 'Copied!' : `Copy ${copyTitle}`}</span>
      </button>
    </div>
  )
}

export function AstrologicalBasisDrawer({
  meta,
  expanded,
  onToggle,
  drawerRef,
  extras,
}: {
  meta: ParsedMeta
  expanded: boolean
  onToggle: () => void
  drawerRef: RefObject<HTMLDivElement | null>
  extras?: {
    yogas?: Array<{ name: string; effect: string; reason: string }>
    doshas?: Array<{ name: string; severity: string; reason: string; remedy: string }>
  }
}) {
  if (meta.placements.length === 0 && !extras?.yogas?.length && !extras?.doshas?.length) {
    return null
  }

  return (
    <section ref={drawerRef} className="d2-card overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
        style={{ backgroundColor: 'transparent' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
            style={{
              backgroundColor: 'var(--d2-primary-soft)',
              borderColor: 'var(--d2-border)',
              color: 'var(--d2-primary)',
            }}
          >
            <span className="material-symbols-outlined text-lg">orbit</span>
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold" style={{ color: 'var(--d2-text-main)' }}>
              Astrological Basis &amp; Vimshottari Dasha
            </div>
            <div className="text-xs truncate" style={{ color: 'var(--d2-text-secondary)' }}>
              {meta.placements.length} planetary factors
              {meta.dashaBadge ? ` · ${meta.dashaBadge}` : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0" style={{ color: 'var(--d2-primary)' }}>
          <span className="text-xs font-semibold hidden sm:inline">
            {expanded ? 'Hide placements' : 'Show placements'}
          </span>
          <span
            className={`material-symbols-outlined text-lg transition-transform duration-200 ${
              expanded ? 'rotate-180' : ''
            }`}
          >
            expand_more
          </span>
        </div>
      </button>

      {expanded && (
        <div
          className="border-t px-5 py-4 space-y-3"
          style={{
            borderColor: 'var(--d2-border-subtle)',
            backgroundColor: 'var(--d2-bg-page)',
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {meta.placements.map((p, idx) => (
              <div
                key={idx}
                className="rounded-2xl border p-3.5 space-y-1.5"
                style={{
                  backgroundColor: 'var(--d2-bg-card)',
                  borderColor: 'var(--d2-border)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold" style={{ color: 'var(--d2-text-main)' }}>
                    {p.planet}
                  </span>
                  <span
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: 'var(--d2-primary-soft)',
                      color: 'var(--d2-primary)',
                    }}
                  >
                    {p.tag}
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
                  {p.detail}
                </p>
              </div>
            ))}
          </div>

          {extras?.yogas && extras.yogas.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              {extras.yogas.map((y, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border p-3 space-y-1"
                  style={{
                    backgroundColor: 'var(--d2-bg-card)',
                    borderColor: 'var(--d2-border)',
                  }}
                >
                  <div className="text-xs font-bold" style={{ color: 'var(--d2-primary)' }}>
                    {y.name}
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
                    {y.effect}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export function DisclaimerBar({ text }: { text: string }) {
  return (
    <div
      className="rounded-2xl border px-4 py-3 flex items-start gap-2.5 text-xs"
      style={{
        backgroundColor: 'var(--d2-amber-bg)',
        borderColor: 'var(--d2-amber-border)',
        color: 'var(--d2-amber)',
      }}
    >
      <span className="material-symbols-outlined text-base shrink-0 mt-0.5">info</span>
      <span>{text}</span>
    </div>
  )
}

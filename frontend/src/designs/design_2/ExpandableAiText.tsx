import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import ReactMarkdown from 'react-markdown'
import { useDesign } from '../../context/DesignContext'

export interface AiPlacementItem {
  planet: string
  tag: string
  detail: string
}

interface ExpandableAiTextProps {
  /** Full AI-generated text to preview and expand on click */
  text: string
  /** Optional richer AI markdown shown inside the modal when expanded (defaults to `text`) */
  fullMarkdown?: string
  /** Optional non-truncated prefix label (e.g. a dasha window title) */
  prefix?: ReactNode
  /** Character limit before appending "... Read more" */
  max?: number
  /** Modal heading */
  title?: string
  /** Modal category eyebrow */
  eyebrow?: string
  /** Optional secondary badge in the modal header */
  badge?: string | null
  /** Optional astrological reasoning block shown inside the modal */
  reason?: string | null
  /** Optional planetary placement pills shown inside the modal */
  placements?: AiPlacementItem[]
  /** Optional note shown if initialReading exists as broader report context */
  fullReportFallback?: string
  /** Link color tone for high contrast across light, blush, mint, and dark sapphire cards */
  tone?: 'default' | 'on-dark' | 'crimson' | 'mint'
  /** Optional callback if parent wants to override click (rare; modal opens by default) */
  onReadMoreClick?: () => void
  className?: string
  style?: CSSProperties
}

export function stripMarkdownForPreview(raw: string): string {
  return (raw || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/^#+\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function sliceCleanly(text: string, max: number): { preview: string; truncated: boolean } {
  const clean = stripMarkdownForPreview(text)
  if (!clean) return { preview: '', truncated: false }
  if (clean.length <= max) return { preview: clean, truncated: false }

  const cut = clean.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  const splitAt = lastSpace >= Math.floor(max * 0.65) ? lastSpace : max
  const trimmed = clean
    .slice(0, splitAt)
    .replace(/[,;:\-–—\s]+$/, '')
    .trim()

  return { preview: `${trimmed}...`, truncated: true }
}

export default function ExpandableAiText({
  text,
  fullMarkdown,
  prefix,
  max = 145,
  title = 'Full AI Insight',
  eyebrow = 'JyotishaSutra AI',
  badge,
  reason,
  placements,
  fullReportFallback,
  tone = 'default',
  onReadMoreClick,
  className = '',
  style,
}: ExpandableAiTextProps) {
  const { activeDesign } = useDesign()
  const [open, setOpen] = useState(false)
  const { preview, truncated } = sliceCleanly(text, max)
  const cleanFullMd = stripMarkdownForPreview(fullMarkdown || '')
  const cleanText = stripMarkdownForPreview(text || '')
  const bodyToShow = (
    (cleanFullMd.length >= cleanText.length && fullMarkdown) ||
    text ||
    fullReportFallback ||
    ''
  ).trim()

  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open])

  if (!preview) return null

  const linkColor =
    tone === 'on-dark'
      ? 'var(--d2-accent)'
      : tone === 'crimson'
        ? 'var(--d2-coral-deep)'
        : tone === 'mint'
          ? 'var(--d2-success)'
          : 'var(--d2-primary)'

  const handleOpen = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (onReadMoreClick) {
      onReadMoreClick()
      return
    }
    setOpen(true)
  }

  return (
    <>
      <span className={className} style={style}>
        {prefix}
        {preview}
        {truncated && (
          <>
            {' '}
            <button
              type="button"
              onClick={handleOpen}
              className="inline font-bold underline underline-offset-2 cursor-pointer hover:opacity-80 transition-opacity"
              style={{ color: linkColor }}
            >
              Read more
            </button>
          </>
        )}
      </span>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-design={activeDesign}
            className="fixed inset-0 z-[75] flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.56)', backdropFilter: 'blur(4px)' }}
            onClick={() => setOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={title}
              className="w-full max-w-2xl max-h-[82vh] rounded-3xl overflow-hidden flex flex-col border"
              style={{
                backgroundColor: 'var(--d2-bg-card)',
                borderColor: 'var(--d2-border)',
                boxShadow: 'var(--d2-shadow-dialog)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="px-6 py-4 border-b flex items-start justify-between gap-3"
                style={{
                  borderColor: 'var(--d2-border-subtle)',
                  backgroundColor: 'var(--d2-bg-ai)',
                }}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="text-[11px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--d2-primary)' }}
                    >
                      {eyebrow}
                    </span>
                    {badge && (
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--d2-bg-card)',
                          color: 'var(--d2-text-main)',
                        }}
                      >
                        {badge}
                      </span>
                    )}
                  </div>
                  <h3
                    className="d2-display text-2xl font-bold mt-1 leading-snug"
                    style={{ color: 'var(--d2-text-main)' }}
                  >
                    {title}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close full description"
                  className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer border transition-colors hover:opacity-80"
                  style={{
                    backgroundColor: 'var(--d2-bg-card)',
                    borderColor: 'var(--d2-border)',
                    color: 'var(--d2-text-main)',
                  }}
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              <div className="p-6 overflow-y-auto d2-scroll-thin space-y-4">
                <div
                  className="markdown-container text-sm leading-relaxed"
                  style={{ color: 'var(--d2-text-main)' }}
                >
                  <ReactMarkdown>{bodyToShow}</ReactMarkdown>
                </div>

                {reason && (
                  <div
                    className="rounded-2xl p-4 border text-xs leading-relaxed"
                    style={{
                      backgroundColor: 'var(--d2-bg-page)',
                      borderColor: 'var(--d2-border-subtle)',
                      color: 'var(--d2-text-secondary)',
                    }}
                  >
                    <div
                      className="text-[11px] font-bold uppercase tracking-wider mb-1"
                      style={{ color: 'var(--d2-primary)' }}
                    >
                      Astrological Basis
                    </div>
                    {reason}
                  </div>
                )}

                {placements && placements.length > 0 && (
                  <div className="space-y-2">
                    <div
                      className="text-[11px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--d2-text-secondary)' }}
                    >
                      Planetary Factors ({placements.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {placements.map((p, idx) => (
                        <div
                          key={`${p.planet}-${idx}`}
                          className="rounded-2xl p-3 border text-xs"
                          style={{
                            backgroundColor: 'var(--d2-bg-page)',
                            borderColor: 'var(--d2-border-subtle)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold" style={{ color: 'var(--d2-text-main)' }}>
                              {p.planet}
                            </span>
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                              style={{
                                backgroundColor: 'var(--d2-bg-card)',
                                color: 'var(--d2-primary)',
                              }}
                            >
                              {p.tag}
                            </span>
                          </div>
                          {p.detail && (
                            <p className="mt-1 text-[11px]" style={{ color: 'var(--d2-text-secondary)' }}>
                              {p.detail}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div
                className="px-6 py-3 border-t flex items-center justify-end"
                style={{
                  borderColor: 'var(--d2-border-subtle)',
                  backgroundColor: 'var(--d2-bg-page)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--d2-primary)',
                    color: 'var(--d2-text-on-primary)',
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}

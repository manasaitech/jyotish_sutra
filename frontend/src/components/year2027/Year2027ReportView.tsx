import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useDesign } from '../../context/DesignContext'
import { isBentoDesign } from '../../designs/registry'
import { authenticatedFetch } from '../../utils/apiClient'
import ExpertConsultationModal from '../expert/ExpertConsultationModal'
import { generate2027StoryCardDataUrl } from './storyCardCanvas'
import type {
  CachedYear2027ReportItem,
  LanguageMode,
  Year2027CardRecap,
  Year2027MonthItem,
  Year2027ReportData,
} from './types'

interface Year2027ReportViewProps {
  report: Year2027ReportData
  lang: LanguageMode
  onLangChange: (lang: LanguageMode) => void
  onReset: () => void
  apiBaseUrl: string
  isSampleMode?: boolean
  onUnlockOwnReport?: () => void
  cachedReports?: CachedYear2027ReportItem[]
  activeProfileKey?: string
  onSelectCachedReport?: (item: CachedYear2027ReportItem) => void
  canGenerateNew?: boolean
  creditsRemaining?: number
  isUnlimited?: boolean
  onAddAnotherReport?: () => void
  autoOpenStoryModal?: boolean
}

const STATUS_META: Record<
  Year2027MonthItem['status'],
  { en: string; hinglish: string; bgVar: string; textVar: string; borderVar: string }
> = {
  high_growth: {
    en: 'High Growth',
    hinglish: 'High Growth',
    bgVar: 'var(--d2-success-bg)',
    textVar: 'var(--d2-success)',
    borderVar: 'var(--d2-success-border)',
  },
  steady: {
    en: 'Steady Flow',
    hinglish: 'Steady',
    bgVar: 'var(--d2-bg-subtle)',
    textVar: 'var(--d2-primary)',
    borderVar: 'var(--d2-border)',
  },
  caution: {
    en: 'Mindful Caution',
    hinglish: 'Savdhaan',
    bgVar: 'var(--d2-amber-bg)',
    textVar: 'var(--d2-amber)',
    borderVar: 'var(--d2-amber-border)',
  },
}

const ASPECT_STYLE_MAP: Record<
  string,
  { accentBg: string; accentText: string; tintBg: string; tintBorder: string }
> = {
  career: {
    accentBg: '#5B21B6',
    accentText: '#4C1D95',
    tintBg: '#F5F3FF',
    tintBorder: '#DDD6FE',
  },
  relationship: {
    accentBg: '#E11D48',
    accentText: '#BE123C',
    tintBg: '#FFF1F2',
    tintBorder: '#FECDD3',
  },
  finance: {
    accentBg: '#059669',
    accentText: '#047857',
    tintBg: '#ECFDF5',
    tintBorder: '#A7F3D0',
  },
  health: {
    accentBg: '#0D9488',
    accentText: '#0F766E',
    tintBg: '#F0FDFA',
    tintBorder: '#99F6E4',
  },
}

const MACRO_ICONS: Record<string, string> = {
  dasha: 'timeline',
  jupiter: 'wb_sunny',
  saturn: 'hourglass_bottom',
  rahu_ketu: 'autorenew',
  varshaphala: 'stars',
}

function renderRichText(text: string, onDark = false, useBento = false): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong
          key={idx}
          className={
            onDark
              ? useBento
                ? 'font-extrabold text-[#FEF08A]'
                : 'font-extrabold text-amber-200'
              : useBento
                ? 'font-extrabold text-slate-950 bg-[#DBEAFE]/80 px-1 py-0.5 rounded'
                : 'font-extrabold text-slate-950 bg-amber-100/80 px-1 py-0.5 rounded'
          }
        >
          {part.slice(2, -2)}
        </strong>
      )
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>
  })
}

export default function Year2027ReportView({
  report,
  lang,
  onLangChange,
  onReset,
  apiBaseUrl,
  isSampleMode = false,
  onUnlockOwnReport,
  cachedReports = [],
  activeProfileKey,
  onSelectCachedReport,
  canGenerateNew = false,
  creditsRemaining = 0,
  isUnlimited = false,
  onAddAnotherReport,
  autoOpenStoryModal = true,
}: Year2027ReportViewProps) {
  const navigate = useNavigate()
  const { activeDesign } = useDesign()
  const isBento = isBentoDesign(activeDesign)

  const [expandedMonth, setExpandedMonth] = useState<number>(report.hero.golden_month.month_index)
  const [statusFilter, setStatusFilter] = useState<'all' | 'high_growth' | 'steady' | 'caution'>('all')
  const [deepDiveTab, setDeepDiveTab] = useState<'timeline' | 'planets'>('timeline')

  // Full-Screen Instagram Story Theater Modal — opens automatically when freshly generated
  const [isStoryModalOpen, setIsStoryModalOpen] = useState<boolean>(!isSampleMode && autoOpenStoryModal)
  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0)

  useEffect(() => {
    setActiveSlideIdx(0)
    if (!isSampleMode && autoOpenStoryModal) {
      setIsStoryModalOpen(true)
    }
  }, [report, isSampleMode, autoOpenStoryModal])
  const [dragOffsetX, setDragOffsetX] = useState<number>(0)
  const [isDragging, setIsDragging] = useState<boolean>(false)
  const [outgoingSlide, setOutgoingSlide] = useState<{
    idx: number
    dir: 'left' | 'right'
    nonce: number
  } | null>(null)
  const [enterDir, setEnterDir] = useState<'next' | 'prev' | null>(null)
  const transitionTimerRef = useRef<number | null>(null)
  const activeCardRef = useRef<HTMLDivElement | null>(null)
  const dragStateRef = useRef<{
    mode: 'touch' | 'mouse'
    pointerId: number | null
    startX: number
    startY: number
    currentX: number
    startTime: number
    lockedAxis: 'none' | 'x' | 'y'
  } | null>(null)
  const cardScrollRef = useRef<HTMLDivElement | null>(null)

  // PDF Download state
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false)
  const [pdfError, setPdfError] = useState<string | null>(null)

  // Story Card Modal state
  const [storyDataUrl, setStoryDataUrl] = useState<string | null>(null)
  const [isGeneratingStory, setIsGeneratingStory] = useState(false)

  // Monthly Alert Opt-In state
  const [alertWhatsapp, setAlertWhatsapp] = useState('')
  const [alertEmail, setAlertEmail] = useState('')
  const [alertSubmitting, setAlertSubmitting] = useState(false)
  const [alertSuccess, setAlertSuccess] = useState<string | null>(null)
  const [alertError, setAlertError] = useState<string | null>(null)

  // Upsell Consultation Modal
  const [isConsultOpen, setIsConsultOpen] = useState(false)

  const primaryColor = isBento ? 'var(--d2-primary)' : 'var(--color-primary)'
  const primaryHex = isBento ? '#2563EB' : '#B45309'
  const cardCls = isBento
    ? 'd2-card'
    : 'bg-surface border border-outline-variant rounded-3xl shadow-sm'

  const filteredMonths = useMemo(() => {
    if (statusFilter === 'all') return report.months
    return report.months.filter((m) => m.status === statusFilter)
  }, [report.months, statusFilter])

  const chartData = useMemo(
    () =>
      report.months.map((m) => ({
        name: m.short_name,
        monthIndex: m.month_index,
        score: m.score,
        bindu: m.bhinna_ashtakavarga.avg_bindu,
      })),
    [report.months]
  )

  const aspects = report.aspects || []
  const conclusion = report.conclusion

  const deckSlides = useMemo(() => {
    const base: Array<{
      id: string
      shortLabel: string
      icon: string
      accentColor: string
    }> = [
        {
          id: 'overview',
          shortLabel: 'Overview',
          icon: 'auto_awesome',
          accentColor: '#6D28D9',
        },
      ]

    for (const asp of aspects) {
      const tone = ASPECT_STYLE_MAP[asp.id] || ASPECT_STYLE_MAP.career
      const shortMap: Record<string, string> = {
        career: 'Career',
        relationship: lang === 'hinglish' ? 'Rishte' : 'Love',
        finance: lang === 'hinglish' ? 'Paisa' : 'Finance',
        health: lang === 'hinglish' ? 'Sehat' : 'Health',
      }
      base.push({
        id: `aspect-${asp.id}`,
        shortLabel: shortMap[asp.id] || asp.title[lang],
        icon: asp.icon,
        accentColor: tone.accentBg,
      })
    }

    if (conclusion) {
      base.push({
        id: 'conclusion',
        shortLabel: lang === 'hinglish' ? 'Nishkarsh' : 'Conclusion',
        icon: 'fact_check',
        accentColor: '#6D28D9',
      })
    }

    base.push({
      id: 'deepdive',
      shortLabel: lang === 'hinglish' ? '12 Months' : '12 Months',
      icon: 'calendar_month',
      accentColor: '#0F766E',
    })

    base.push({
      id: 'alerts',
      shortLabel: lang === 'hinglish' ? 'Alerts & Next' : 'Alerts & Share',
      icon: 'notifications_active',
      accentColor: '#6D28D9',
    })

    return base
  }, [aspects, conclusion, lang])

  const totalSlides = deckSlides.length
  const safeSlideIdx = Math.max(0, Math.min(totalSlides - 1, activeSlideIdx))
  const currentSlide = deckSlides[safeSlideIdx]
  const deepDiveSlideIdx = deckSlides.findIndex((s) => s.id === 'deepdive')

  const goToSlide = (targetIdx: number) => {
    const clamped = Math.max(0, Math.min(totalSlides - 1, targetIdx))
    if (clamped === safeSlideIdx) return
    const goingForward = clamped > safeSlideIdx
    if (transitionTimerRef.current) {
      window.clearTimeout(transitionTimerRef.current)
    }
    setOutgoingSlide({
      idx: safeSlideIdx,
      dir: goingForward ? 'left' : 'right',
      nonce: Date.now(),
    })
    setEnterDir(goingForward ? 'next' : 'prev')
    setDragOffsetX(0)
    setActiveSlideIdx(clamped)
    if (cardScrollRef.current) {
      cardScrollRef.current.scrollTop = 0
    }
    transitionTimerRef.current = window.setTimeout(() => {
      setOutgoingSlide(null)
      setEnterDir(null)
    }, 360)
  }

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current)
      }
    }
  }, [])

  const handleJumpToMonth = (monthIndex: number) => {
    setDeepDiveTab('timeline')
    setStatusFilter('all')
    setExpandedMonth(monthIndex)
    if (deepDiveSlideIdx >= 0) {
      setActiveSlideIdx(deepDiveSlideIdx)
    }
    window.setTimeout(() => {
      const el = document.getElementById(`year2027-month-${monthIndex}`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }, 90)
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (storyDataUrl || isConsultOpen) return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'Escape' && isStoryModalOpen) {
        e.preventDefault()
        setIsStoryModalOpen(false)
        return
      }
      if (!isStoryModalOpen) return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        goToSlide(safeSlideIdx + 1)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        goToSlide(safeSlideIdx - 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [safeSlideIdx, totalSlides, storyDataUrl, isConsultOpen, isStoryModalOpen])

  const latestNavRef = useRef({ safeSlideIdx, totalSlides, goToSlide })
  latestNavRef.current = { safeSlideIdx, totalSlides, goToSlide }

  const applyHorizontalDrag = (rawDx: number, slideIdx: number, slideCount: number) => {
    const atStartBounce = slideIdx === 0 && rawDx > 0
    const atEndBounce = slideIdx === slideCount - 1 && rawDx < 0
    setDragOffsetX(atStartBounce || atEndBounce ? rawDx * 0.25 : rawDx)
  }

  const finishSwipeDrag = () => {
    const ds = dragStateRef.current
    dragStateRef.current = null
    if (!ds) return
    setIsDragging(false)
    const { safeSlideIdx: idx, totalSlides: count, goToSlide: navigateSlide } = latestNavRef.current
    if (ds.lockedAxis === 'x') {
      const dx = ds.currentX - ds.startX
      const dt = Math.max(1, performance.now() - ds.startTime)
      const velocity = Math.abs(dx) / dt
      const passedThreshold = Math.abs(dx) >= 48 || (Math.abs(dx) >= 22 && velocity >= 0.25)
      if (passedThreshold) {
        if (dx < 0 && idx < count - 1) {
          navigateSlide(idx + 1)
          return
        }
        if (dx > 0 && idx > 0) {
          navigateSlide(idx - 1)
          return
        }
      }
    }
    setDragOffsetX(0)
  }

  useEffect(() => {
    const el = activeCardRef.current
    if (!isStoryModalOpen || !el) return

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return
      const target = e.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'OPTION') return
      const touch = e.touches[0]
      dragStateRef.current = {
        mode: 'touch',
        pointerId: null,
        startX: touch.clientX,
        startY: touch.clientY,
        currentX: touch.clientX,
        startTime: performance.now(),
        lockedAxis: 'none',
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      const ds = dragStateRef.current
      if (!ds || ds.mode !== 'touch') return
      if (e.touches.length !== 1) {
        finishSwipeDrag()
        return
      }
      const touch = e.touches[0]
      const dx = touch.clientX - ds.startX
      const dy = touch.clientY - ds.startY

      if (ds.lockedAxis === 'none') {
        if (Math.abs(dx) > 8 && Math.abs(dx) >= Math.abs(dy) * 1.1) {
          ds.lockedAxis = 'x'
          setIsDragging(true)
        } else if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          ds.lockedAxis = 'y'
          return
        } else {
          return
        }
      }

      if (ds.lockedAxis === 'x') {
        if (e.cancelable) {
          e.preventDefault()
        }
        ds.currentX = touch.clientX
        const { safeSlideIdx: idx, totalSlides: count } = latestNavRef.current
        applyHorizontalDrag(dx, idx, count)
      }
    }

    const onTouchEndOrCancel = () => {
      const ds = dragStateRef.current
      if (!ds || ds.mode !== 'touch') return
      finishSwipeDrag()
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEndOrCancel, { passive: true })
    el.addEventListener('touchcancel', onTouchEndOrCancel, { passive: true })

    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEndOrCancel)
      el.removeEventListener('touchcancel', onTouchEndOrCancel)
    }
  }, [isStoryModalOpen, safeSlideIdx])

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Touch gestures are handled via non-passive TouchEvent listeners for reliable mobile swiping
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    const target = e.target as HTMLElement | null
    if (target?.closest('button, a, input, textarea, select')) return
    dragStateRef.current = {
      mode: 'mouse',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      startTime: performance.now(),
      lockedAxis: 'none',
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragStateRef.current
    if (!ds || ds.mode !== 'mouse' || ds.pointerId !== e.pointerId) return
    const dx = e.clientX - ds.startX
    const dy = e.clientY - ds.startY

    if (ds.lockedAxis === 'none') {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        ds.lockedAxis = 'x'
        setIsDragging(true)
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // Ignore if element is unmounted
        }
      } else if (Math.abs(dy) > 12) {
        ds.lockedAxis = 'y'
        return
      } else {
        return
      }
    }

    if (ds.lockedAxis === 'x') {
      ds.currentX = e.clientX
      applyHorizontalDrag(dx, safeSlideIdx, totalSlides)
    }
  }

  const handlePointerEnd = () => {
    const ds = dragStateRef.current
    if (!ds || ds.mode !== 'mouse') return
    finishSwipeDrag()
  }

  const handleDownloadPdf = async () => {
    setPdfError(null)
    setIsDownloadingPdf(true)
    try {
      const guestToken = window.localStorage.getItem('jyotishasutra_y27_guest_token') || ''
      const pdfHeaders: Record<string, string> = { 'Content-Type': 'application/json' }
      if (guestToken) {
        pdfHeaders['X-Year2027-Guest-Token'] = guestToken
      }
      const res = isSampleMode
        ? await fetch(`${apiBaseUrl}/api/year-2027/sample-pdf?lang=${encodeURIComponent(lang)}`)
        : await authenticatedFetch(`${apiBaseUrl}/api/year-2027/pdf`, {
          method: 'POST',
          headers: pdfHeaders,
          body: JSON.stringify({ lang, report }),
        })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        const detailMsg =
          typeof err?.detail === 'object' ? err.detail.message : err?.detail
        throw new Error(detailMsg || 'Could not generate PDF')
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = isSampleMode
        ? 'JyotishaSutra-2027-Sample-Report.pdf'
        : `JyotishaSutra-2027-Forecast-${report.natal.first_name || 'Report'}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err: any) {
      setPdfError(err.message || 'Unable to download PDF right now.')
    } finally {
      setIsDownloadingPdf(false)
    }
  }

  const handleGenerateStoryCard = async () => {
    setIsGeneratingStory(true)
    try {
      const url = await generate2027StoryCardDataUrl(report, lang, activeDesign)
      setStoryDataUrl(url)
    } finally {
      setIsGeneratingStory(false)
    }
  }

  const handleDownloadStory = () => {
    if (!storyDataUrl) return
    const a = document.createElement('a')
    a.href = storyDataUrl
    a.download = `${report.natal.first_name || 'My'}_2027_Vibe_Card.png`
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  const handleShareWhatsapp = () => {
    const text =
      lang === 'hinglish'
        ? `Mera 2027 Vibe Score ${report.hero.vibe_score}/10 aaya! Moon Sign: ${report.natal.moon_sign} | Golden Month: ${report.hero.golden_month.month_name}. Apna 2027 report check karo: https://jyotishasutra.com/2027`
        : `My 2027 Vedic Vibe Score is ${report.hero.vibe_score}/10 (${report.natal.moon_sign} Moon)! Lucky Month: ${report.hero.golden_month.month_name}. Check yours: https://jyotishasutra.com/2027`
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  const handleAlertSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAlertError(null)
    if (!alertWhatsapp.trim() && !alertEmail.trim()) {
      setAlertError(
        lang === 'hinglish'
          ? 'Kam se kam WhatsApp number ya Email daalein.'
          : 'Please enter at least a WhatsApp number or Email address.'
      )
      return
    }
    setAlertSubmitting(true)
    try {
      const res = await fetch(`${apiBaseUrl}/api/year-2027/subscribe-alerts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: report.natal.full_name,
          whatsapp: alertWhatsapp.trim() || undefined,
          email: alertEmail.trim() || undefined,
          moon_sign: report.natal.moon_sign,
          lagna: report.natal.lagna,
          focus_area: report.focus_area,
          language: lang,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.detail || 'Subscription failed')
      }
      setAlertSuccess(data.message?.[lang] || data.message?.en || 'Subscribed!')
    } catch (err: any) {
      setAlertError(err.message || 'Unable to save subscription right now.')
    } finally {
      setAlertSubmitting(false)
    }
  }

  useEffect(() => {
    const bgImg = new Image()
    bgImg.decoding = 'async'
    bgImg.src = '/images/year2027-bg.webp'
  }, [])

  const radius = 50
  const circ = 2 * Math.PI * radius
  const dashOffset = circ * (1 - Math.min(1, Math.max(0, report.hero.vibe_score / 10)))

  const renderPdfRecapCta = (accent = primaryHex) => (
    <div
      className="p-3 rounded-2xl border flex items-center justify-between gap-3"
      style={{
        backgroundColor: '#F8FAFC',
        borderColor: '#E2E8F0',
      }}
    >
      <div className="min-w-0">
        <div className="text-[11px] font-extrabold text-slate-900">
          {lang === 'hinglish' ? 'Poori Deep Report PDF Mein Hai' : 'Want the Full Deep Reading?'}
        </div>
        <div className="text-[11px] text-slate-500">
          {lang === 'hinglish'
            ? '400+ words analysis aur graphs PDF download karein.'
            : 'Download PDF for full 400-word analysis & charts.'}
        </div>
      </div>
      <button
        type="button"
        onClick={handleDownloadPdf}
        disabled={isDownloadingPdf}
        className="px-3 py-1.5 rounded-full text-[11px] font-extrabold text-white shrink-0 cursor-pointer shadow-xs inline-flex items-center gap-1 hover:opacity-95"
        style={{ backgroundColor: accent }}
      >
        <span className="material-symbols-outlined text-xs">picture_as_pdf</span>
        <span>{isDownloadingPdf ? '...' : 'PDF'}</span>
      </button>
    </div>
  )

  const renderGroqCardSpots = (recap: Year2027CardRecap, fallbackAccent = primaryHex) => {
    const toneStyles: Record<
      string,
      { bg: string; border: string; badgeBg: string; badgeText: string; icon: string }
    > = {
      win: {
        bg: '#ECFDF5',
        border: '#A7F3D0',
        badgeBg: '#D1FAE5',
        badgeText: '#065F46',
        icon: 'trending_up',
      },
      alert: isBento
        ? {
            bg: '#EFF6FF',
            border: '#BFDBFE',
            badgeBg: '#DBEAFE',
            badgeText: '#1D4ED8',
            icon: 'warning_amber',
          }
        : {
            bg: '#FFFBEB',
            border: '#FDE68A',
            badgeBg: '#FEF3C7',
            badgeText: '#92400E',
            icon: 'warning_amber',
          },
      focus: {
        bg: '#F5F3FF',
        border: '#DDD6FE',
        badgeBg: '#EDE9FE',
        badgeText: '#5B21B6',
        icon: 'auto_awesome',
      },
    }

    return (
      <div className="space-y-2.5">
        {recap.spots.map((spot, idx) => {
          const st = toneStyles[spot.tone || 'focus'] || toneStyles.focus
          return (
            <div
              key={`${spot.label?.en || idx}-${idx}`}
              className="p-3 rounded-2xl border space-y-1"
              style={{ backgroundColor: st.bg, borderColor: st.border }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider"
                  style={{ backgroundColor: st.badgeBg, color: st.badgeText }}
                >
                  <span className="material-symbols-outlined text-xs">{st.icon}</span>
                  <span>{renderRichText(spot.label[lang])}</span>
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-800 font-medium">
                {renderRichText(spot.text[lang])}
              </p>
            </div>
          )
        })}

        {recap.action_tip && (
          <div
            className="p-2.5 rounded-xl border text-xs font-bold flex items-start gap-2"
            style={{
              backgroundColor: '#F8FAFC',
              borderColor: '#E2E8F0',
              color: '#0F172A',
            }}
          >
            <span className="material-symbols-outlined text-sm shrink-0 mt-0.5" style={{ color: fallbackAccent }}>
              tips_and_updates
            </span>
            <span>{renderRichText(recap.action_tip[lang])}</span>
          </div>
        )}
      </div>
    )
  }

  const renderDeckSlideContent = (slideId: string) => {
    if (slideId === 'overview') {
      const ovRecap = report.overview?.card_recap
      return (
        <section id="y27-overview" aria-label="2027 Hook Hero Summary">
          <div
            className="p-4 sm:p-5 text-white relative overflow-hidden"
            style={{
              background: 'linear-gradient(135deg, #3B0764 0%, #5B21B6 48%, #6D28D9 100%)',
            }}
          >
            {/* Lightweight subtle celestial zodiac ring & lotus SVG watermark inside banner */}
            <svg
              aria-hidden="true"
              viewBox="0 0 180 180"
              className="pointer-events-none select-none absolute -top-7 -right-7 w-40 h-40 opacity-20"
              fill="none"
            >
              <circle cx="90" cy="90" r="78" stroke="white" strokeWidth="1" strokeDasharray="3 4" />
              <circle cx="90" cy="90" r="56" stroke="white" strokeWidth="1.2" />
              <circle cx="90" cy="90" r="34" stroke="white" strokeWidth="1" />
              <path
                d="M90 88 C90 77 77 76 76 84 M90 88 C90 77 103 76 104 84 M90 88 L90 106"
                stroke="white"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
            <svg
              aria-hidden="true"
              viewBox="0 0 120 80"
              className="pointer-events-none select-none absolute bottom-1 right-2 w-24 h-16 opacity-25"
              fill="none"
            >
              <path
                d="M60 10 C68 28 68 48 60 66 C52 48 52 28 60 10 Z"
                fill="rgba(232,121,249,0.55)"
              />
              <path
                d="M60 66 C44 52 34 36 32 22 C44 26 54 42 60 66 Z"
                fill="rgba(192,132,252,0.45)"
              />
              <path
                d="M60 66 C76 52 86 36 88 22 C76 26 66 42 60 66 Z"
                fill="rgba(192,132,252,0.45)"
              />
              <path
                d="M60 66 C34 62 20 50 14 38 C28 38 45 48 60 66 Z"
                fill="rgba(168,85,247,0.38)"
              />
              <path
                d="M60 66 C86 62 100 50 106 38 C92 38 75 48 60 66 Z"
                fill="rgba(168,85,247,0.38)"
              />
            </svg>

            <div className="relative z-10 space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider"
                  style={{
                    backgroundColor: '#FDE047',
                    color: '#0F172A',
                  }}
                >
                  {ovRecap?.kicker?.[lang] || report.hero.vibe_label[lang]}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/15">
                  {report.natal.moon_sign} Moon · {report.natal.nakshatra}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/15">
                  {report.natal.unknown_time ? 'Chandra Chart' : `${report.natal.lagna} Lagna`}
                </span>
              </div>

              <h1 className="font-display text-xl sm:text-2xl font-bold leading-snug text-white">
                {report.hero.headline[lang]}
              </h1>

              {(ovRecap?.hook_line?.[lang] || report.overview?.summary?.[lang]) && (
                <p className="text-xs sm:text-[13px] text-white/95 leading-relaxed font-medium">
                  {renderRichText((ovRecap?.hook_line?.[lang] || report.overview?.summary?.[lang]) ?? '', true, isBento)}
                </p>
              )}

              <div className="flex items-center justify-between gap-3 bg-white/10 border border-white/20 rounded-2xl px-3.5 py-2.5">
                <div className="flex items-center gap-3">
                  <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
                    <svg className="w-14 h-14 -rotate-90" viewBox="0 0 120 120">
                      <circle cx="60" cy="60" r={radius} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="11" />
                      <circle
                        cx="60"
                        cy="60"
                        r={radius}
                        fill="none"
                        stroke={isBento ? '#FACC15' : '#FDE047'}
                        strokeWidth="11"
                        strokeLinecap="round"
                        strokeDasharray={circ}
                        strokeDashoffset={dashOffset}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
                      <span className="text-sm font-black leading-none">{report.hero.vibe_score.toFixed(1)}</span>
                      <span className="text-[9px] font-bold opacity-80">/10</span>
                    </div>
                  </div>
                  <div className="text-[11px] space-y-0.5">
                    <div className="font-extrabold uppercase tracking-wider text-white/85">
                      {lang === 'hinglish' ? '2027 Vibe Score' : '2027 Momentum'}
                    </div>
                    <div className="font-semibold text-white">Varshesh: {report.varshaphala.varshesh_label}</div>
                    <div className="text-white/80">Dasha: {report.dasha_2027.primary.combination}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-3.5">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleJumpToMonth(report.hero.golden_month.month_index)}
                className="p-3 rounded-2xl border text-left transition-all cursor-pointer hover:scale-[1.01] flex flex-col justify-between gap-1"
                style={{
                  backgroundColor: isBento ? 'var(--d2-success-bg)' : '#ECFDF5',
                  borderColor: isBento ? 'var(--d2-success-border)' : '#A7F3D0',
                }}
              >
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                  {lang === 'hinglish' ? '#1 Lucky Month' : '#1 Golden Month'}
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="font-display text-base font-bold text-slate-900">
                    {report.hero.golden_month.month_name}
                  </span>
                  <span className="text-sm font-black text-emerald-700">{report.hero.golden_month.score}</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleJumpToMonth(report.hero.caution_month.month_index)}
                className="p-3 rounded-2xl border text-left transition-all cursor-pointer hover:scale-[1.01] flex flex-col justify-between gap-1"
                style={{
                  backgroundColor: '#F5F3FF',
                  borderColor: '#DDD6FE',
                }}
              >
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-violet-800">
                  {lang === 'hinglish' ? '#1 Savdhaan' : '#1 Caution'}
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="font-display text-base font-bold text-slate-900">
                    {report.hero.caution_month.month_name}
                  </span>
                  <span className="text-sm font-black text-violet-700">{report.hero.caution_month.score}</span>
                </div>
              </button>
            </div>

            {ovRecap && ovRecap.spots.length > 0 ? (
              renderGroqCardSpots(ovRecap, primaryHex)
            ) : (
              <>
                <div className="space-y-2.5">
                  {report.hero.top_3_predictions.map((pred, idx) => (
                    <div
                      key={`${pred.category}-${idx}`}
                      className="p-3.5 rounded-2xl border space-y-1.5"
                      style={{
                        backgroundColor: isBento ? 'var(--d2-bg-subtle)' : 'var(--color-surface-variant)',
                        borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold text-white"
                          style={{ backgroundColor: primaryColor }}
                        >
                          <span className="material-symbols-outlined text-xs">{pred.icon}</span>
                          <span>{pred.window[lang]}</span>
                        </span>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-65">
                          Hook #{idx + 1}
                        </span>
                      </div>
                      <h2
                        className="text-sm font-bold leading-snug"
                        style={{ color: isBento ? 'var(--d2-text-main)' : 'var(--color-on-surface)' }}
                      >
                        {renderRichText(pred.title[lang])}
                      </h2>
                      <p
                        className="text-xs leading-relaxed"
                        style={{ color: isBento ? 'var(--d2-text-secondary)' : 'var(--color-on-surface-variant)' }}
                      >
                        {renderRichText(pred.description[lang])}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}

            {renderPdfRecapCta(primaryHex)}
          </div>
        </section>
      )
    }

    if (slideId.startsWith('aspect-')) {
      const targetAspectId = slideId.replace('aspect-', '')
      const asp = aspects.find((item) => item.id === targetAspectId)
      if (!asp) return null
      const tone = ASPECT_STYLE_MAP[asp.id] || ASPECT_STYLE_MAP.career
      const aspRecap = asp.card_recap
      return (
        <article id={`y27-aspect-${asp.id}`} className="p-4 sm:p-5 space-y-3.5" aria-label={asp.title[lang]}>
          <div
            className="pb-3 border-b space-y-2"
            style={{ borderColor: isBento ? 'var(--d2-border-subtle)' : 'var(--color-outline-variant)' }}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-xs"
                  style={{ backgroundColor: tone.accentBg }}
                >
                  <span className="material-symbols-outlined text-lg">{asp.icon}</span>
                </span>
                <div className="min-w-0">
                  <h2
                    className="font-display text-lg sm:text-xl font-bold leading-tight"
                    style={{ color: isBento ? 'var(--d2-text-main)' : 'var(--color-on-surface)' }}
                  >
                    {asp.title[lang]}
                  </h2>
                  <span
                    className="inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold border"
                    style={{
                      backgroundColor: tone.tintBg,
                      borderColor: tone.tintBorder,
                      color: tone.accentText,
                    }}
                  >
                    {aspRecap?.kicker?.[lang] || `${lang === 'hinglish' ? 'Peak:' : 'Best Window:'} ${asp.best_window[lang]}`.replace(/\*\*/g, '')}
                  </span>
                </div>
              </div>

              <div
                className="px-2.5 py-1 rounded-xl text-xs font-extrabold border shrink-0"
                style={{
                  backgroundColor: tone.tintBg,
                  borderColor: tone.tintBorder,
                  color: tone.accentText,
                }}
              >
                {asp.score}/100
              </div>
            </div>

            <p className="text-[13px] sm:text-sm font-bold leading-snug" style={{ color: tone.accentText }}>
              {renderRichText(aspRecap?.hook_line?.[lang] || asp.hook[lang])}
            </p>
          </div>

          {aspRecap && aspRecap.spots.length > 0 ? (
            renderGroqCardSpots(aspRecap, tone.accentBg)
          ) : (
            <>
              {asp.highlighted_points && asp.highlighted_points.length > 0 && (
                <div className="space-y-2">
                  {asp.highlighted_points.slice(0, 3).map((hp, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-2xl border text-xs leading-relaxed"
                      style={{
                        backgroundColor: isBento ? 'var(--d2-bg-subtle)' : '#FFFBEB',
                        borderColor: isBento ? 'var(--d2-border)' : '#FDE68A',
                        color: '#1E293B',
                      }}
                    >
                      <span
                        className={`inline-block mr-1 font-bold ${isBento ? '' : 'text-amber-600'}`}
                        style={isBento ? { color: 'var(--d2-primary)' } : undefined}
                      >
                        ★
                      </span>
                      {renderRichText(hp[lang], false, isBento)}
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs leading-relaxed text-slate-800 flex items-start gap-2">
                  <span className="material-symbols-outlined text-base text-emerald-700 shrink-0 mt-0.5">
                    trending_up
                  </span>
                  <span>
                    <strong className="text-emerald-800">Gain: </strong>
                    {renderRichText(asp.gain_focus[lang])}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs leading-relaxed text-slate-800 flex items-start gap-2">
                  <span className="material-symbols-outlined text-base text-amber-700 shrink-0 mt-0.5">
                    warning_amber
                  </span>
                  <span>
                    <strong className="text-amber-800">Caution: </strong>
                    {renderRichText(asp.caution_note[lang])}
                  </span>
                </div>
              </div>
            </>
          )}

          {renderPdfRecapCta(tone.accentBg)}
        </article>
      )
    }

    if (slideId === 'conclusion' && conclusion) {
      const concRecap = conclusion.card_recap
      return (
        <section id="y27-conclusion" className="p-4 sm:p-5 space-y-3.5" aria-label="2027 Conclusion">
          <div className="space-y-1.5">
            <span
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider"
              style={{
                backgroundColor: isBento ? 'var(--d2-bg-subtle)' : 'var(--color-surface-variant)',
                color: primaryColor,
              }}
            >
              <span className="material-symbols-outlined text-sm">fact_check</span>
              <span>{concRecap?.kicker?.[lang] || (lang === 'hinglish' ? '2027 Nishkarsh Recap' : '2027 Recap Playbook')}</span>
            </span>
            <h2
              className="font-display text-lg sm:text-xl font-bold"
              style={{ color: isBento ? 'var(--d2-text-main)' : 'var(--color-on-surface)' }}
            >
              {lang === 'hinglish'
                ? 'Kahan Faayda, Kahan Savdhaani'
                : 'Your Gains vs Caution Summary'}
            </h2>
            <p
              className="text-xs sm:text-[13px] leading-relaxed font-semibold"
              style={{ color: isBento ? 'var(--d2-text-main)' : 'var(--color-on-surface)' }}
            >
              {renderRichText(concRecap?.hook_line?.[lang] || conclusion.year_outlook[lang])}
            </p>
          </div>

          {concRecap && concRecap.spots.length > 0 ? (
            renderGroqCardSpots(concRecap, primaryHex)
          ) : (
            <div className="space-y-2.5">
              <div className="p-3.5 rounded-2xl border bg-emerald-50/75 border-emerald-200 space-y-2">
                <div className="flex items-center gap-1.5 text-emerald-800">
                  <span className="material-symbols-outlined text-base">verified</span>
                  <h3 className="font-display text-sm font-bold">
                    {lang === 'hinglish' ? 'Top Gains' : 'Top Growth Windows'}
                  </h3>
                </div>
                <div className="space-y-1.5">
                  {conclusion.gains.slice(0, 3).map((g, idx) => (
                    <div key={idx} className="bg-white rounded-xl px-3 py-2 border border-emerald-100 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">{g.field[lang]}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 shrink-0">
                        {g.period[lang]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl border bg-amber-50/80 border-amber-200 space-y-2">
                <div className="flex items-center gap-1.5 text-amber-800">
                  <span className="material-symbols-outlined text-base">shield</span>
                  <h3 className="font-display text-sm font-bold">
                    {lang === 'hinglish' ? 'Key Cautions' : 'Watch-Out Windows'}
                  </h3>
                </div>
                <div className="space-y-1.5">
                  {conclusion.cautions.slice(0, 3).map((c, idx) => (
                    <div key={idx} className="bg-white rounded-xl px-3 py-2 border border-amber-100 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">{c.area[lang]}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 shrink-0">
                        {c.period[lang]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {renderPdfRecapCta(primaryHex)}
        </section>
      )
    }

    if (slideId === 'deepdive') {
      return (
        <section id="y27-deepdive" className="p-4 sm:p-5 space-y-4" aria-label="Month-by-Month 2027 Timeline">
          <div className="flex flex-col gap-2.5">
            <div>
              <h2
                className="font-display text-2xl font-bold"
                style={{ color: isBento ? 'var(--d2-text-main)' : 'var(--color-on-surface)' }}
              >
                {deepDiveTab === 'timeline'
                  ? lang === 'hinglish'
                    ? 'Jan – Dec 2027 Monthly Timeline'
                    : 'Month-by-Month 2027 Timeline'
                  : lang === 'hinglish'
                    ? '9 Essential Planets, Gochar aur Maths'
                    : 'Essential Planetary Math & Macro Drivers'}
              </h2>
              <p className="text-xs sm:text-sm" style={{ color: isBento ? 'var(--d2-text-secondary)' : 'var(--color-on-surface-variant)' }}>
                {deepDiveTab === 'timeline'
                  ? lang === 'hinglish'
                    ? 'Har mahine ke Bhinna Ashtakavarga points, Gochar aur quick upay.'
                    : 'Tap any month on the curve or accordion for exact house transits and remedies.'
                  : lang === 'hinglish'
                    ? 'Lahiri Sidereal placements, Dasha, Gochar aur Varshaphala math.'
                    : 'Exact Swiss Ephemeris natal houses, BAV points, Dasha & Varshaphala calculations.'}
              </p>
            </div>

            <div
              className="inline-flex items-center p-1 rounded-full border self-start md:self-auto"
              style={{
                backgroundColor: isBento ? 'var(--d2-bg-subtle)' : 'var(--color-surface-variant)',
                borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
              }}
            >
              <button
                type="button"
                onClick={() => setDeepDiveTab('timeline')}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-all"
                style={
                  deepDiveTab === 'timeline'
                    ? { backgroundColor: primaryColor, color: '#FFFFFF' }
                    : { color: isBento ? 'var(--d2-text-secondary)' : 'var(--color-on-surface-variant)' }
                }
              >
                {lang === 'hinglish' ? '12 Months' : '12-Month Timeline'}
              </button>
              <button
                type="button"
                onClick={() => setDeepDiveTab('planets')}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-all"
                style={
                  deepDiveTab === 'planets'
                    ? { backgroundColor: primaryColor, color: '#FFFFFF' }
                    : { color: isBento ? 'var(--d2-text-secondary)' : 'var(--color-on-surface-variant)' }
                }
              >
                {lang === 'hinglish' ? 'Planets & Maths' : 'Planets & Math'}
              </button>
            </div>
          </div>

          {deepDiveTab === 'timeline' ? (
            <>
              <div className="flex flex-wrap gap-1.5">
                {([
                  { id: 'all', en: 'All 12 Months', hinglish: 'Sabhi 12' },
                  { id: 'high_growth', en: 'High Growth', hinglish: 'High Growth' },
                  { id: 'steady', en: 'Steady', hinglish: 'Steady' },
                  { id: 'caution', en: 'Caution', hinglish: 'Savdhaan' },
                ] as const).map((tab) => {
                  const active = statusFilter === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className="px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer"
                      style={
                        active
                          ? { backgroundColor: primaryColor, borderColor: primaryColor, color: '#FFFFFF' }
                          : {
                            backgroundColor: isBento ? 'var(--d2-bg-subtle)' : 'var(--color-surface-variant)',
                            borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
                            color: isBento ? 'var(--d2-text-secondary)' : 'var(--color-on-surface-variant)',
                          }
                      }
                    >
                      {tab[lang]}
                    </button>
                  )
                })}
              </div>

              <div
                className="h-44 w-full rounded-2xl border p-3"
                style={{
                  backgroundColor: isBento ? 'var(--d2-bg-page)' : 'var(--color-background)',
                  borderColor: isBento ? 'var(--d2-border-subtle)' : 'var(--color-outline-variant)',
                }}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    onClick={(state: any) => {
                      const idx = state?.activePayload?.[0]?.payload?.monthIndex
                      if (idx) handleJumpToMonth(idx)
                    }}
                  >
                    <defs>
                      <linearGradient id="y27MomentumGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={primaryHex} stopOpacity={0.35} />
                        <stop offset="95%" stopColor={primaryHex} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis domain={[20, 100]} tick={{ fontSize: 11 }} width={32} />
                    <Tooltip
                      formatter={(value: any) => [`${value}/100`, lang === 'hinglish' ? 'Momentum' : 'Momentum Score']}
                    />
                    <Area
                      type="monotone"
                      dataKey="score"
                      stroke={primaryHex}
                      strokeWidth={3}
                      fill="url(#y27MomentumGrad)"
                      isAnimationActive={false}
                      activeDot={{ r: 6 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2.5">
                {filteredMonths.map((m) => {
                  const isOpen = expandedMonth === m.month_index
                  const meta = STATUS_META[m.status]
                  return (
                    <div
                      key={m.month_index}
                      id={`year2027-month-${m.month_index}`}
                      className="rounded-2xl border overflow-hidden transition-all"
                      style={{
                        backgroundColor: isBento ? 'var(--d2-bg-card)' : 'var(--color-surface)',
                        borderColor: isOpen
                          ? primaryColor
                          : isBento
                            ? 'var(--d2-border)'
                            : 'var(--color-outline-variant)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedMonth(isOpen ? 0 : m.month_index)}
                        aria-expanded={isOpen}
                        className="w-full p-3.5 sm:p-4 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer hover:bg-slate-50/40 transition-colors"
                      >
                        <div className="flex items-start sm:items-center gap-3 min-w-0">
                          <span
                            className="w-10 h-10 rounded-2xl flex items-center justify-center text-xs font-extrabold shrink-0"
                            style={{
                              backgroundColor: isOpen ? primaryColor : meta.bgVar,
                              color: isOpen ? '#FFFFFF' : meta.textVar,
                            }}
                          >
                            {m.short_name}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold" style={{ color: isBento ? 'var(--d2-text-main)' : 'var(--color-on-surface)' }}>
                                {m.tagline[lang]}
                              </span>
                              {m.eclipses.length > 0 && (
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900">
                                  Eclipse
                                </span>
                              )}
                            </div>
                            <p className="text-xs truncate mt-0.5" style={{ color: isBento ? 'var(--d2-text-secondary)' : 'var(--color-on-surface-variant)' }}>
                              {m.predictions[lang][0]}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                          <span
                            className="px-2.5 py-1 rounded-full text-xs font-bold border whitespace-nowrap"
                            style={{
                              backgroundColor: meta.bgVar,
                              color: meta.textVar,
                              borderColor: meta.borderVar,
                            }}
                          >
                            {meta[lang]} · {m.score}
                          </span>
                          <span className="material-symbols-outlined text-lg transition-transform" style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                            expand_more
                          </span>
                        </div>
                      </button>

                      {isOpen && (
                        <div
                          className="px-4 pb-4 pt-2 border-t space-y-3"
                          style={{
                            borderColor: isBento ? 'var(--d2-border-subtle)' : 'var(--color-outline-variant)',
                          }}
                        >
                          <ul className="space-y-1.5">
                            {m.predictions[lang].map((line, i) => (
                              <li key={i} className="text-xs sm:text-sm leading-relaxed flex items-start gap-2" style={{ color: isBento ? 'var(--d2-text-main)' : 'var(--color-on-surface)' }}>
                                <span className="material-symbols-outlined text-base shrink-0 mt-0.5" style={{ color: primaryColor }}>
                                  check_circle
                                </span>
                                <span>{line}</span>
                              </li>
                            ))}
                          </ul>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div
                              className="p-3 rounded-xl border text-xs space-y-1"
                              style={{
                                backgroundColor: isBento ? 'var(--d2-bg-subtle)' : 'var(--color-surface-variant)',
                                borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
                              }}
                            >
                              <div className="font-extrabold uppercase tracking-wider" style={{ color: primaryColor }}>
                                Gochar & BAV
                              </div>
                              <p style={{ color: isBento ? 'var(--d2-text-secondary)' : 'var(--color-on-surface-variant)' }}>
                                {m.astro_reason[lang]} · {m.bhinna_ashtakavarga.note[lang]}
                              </p>
                            </div>

                            <div className="p-3 rounded-xl border bg-emerald-50 border-emerald-200 text-xs space-y-1">
                              <div className="font-extrabold uppercase tracking-wider text-emerald-800">
                                {lang === 'hinglish' ? 'Monthly Upay' : 'Simple Monthly Remedy'}
                              </div>
                              <p className="text-slate-800 font-medium">{m.remedy[lang]}</p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          ) : (
            <div className="space-y-5" aria-label="Macro Planetary Breakdown">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {report.macro_planets.map((card) => (
                  <div
                    key={card.id}
                    className="p-4 rounded-2xl border space-y-2"
                    style={{
                      backgroundColor: isBento ? 'var(--d2-bg-subtle)' : 'var(--color-surface-variant)',
                      borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider" style={{ color: primaryColor }}>
                        <span className="material-symbols-outlined text-base">{MACRO_ICONS[card.id] || 'planet'}</span>
                        <span>{card.planet}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white border border-slate-200 text-slate-700">
                        {card.badge}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold" style={{ color: isBento ? 'var(--d2-text-main)' : 'var(--color-on-surface)' }}>
                      {card.title[lang]}
                    </h3>
                    <p className="text-xs leading-relaxed" style={{ color: isBento ? 'var(--d2-text-secondary)' : 'var(--color-on-surface-variant)' }}>
                      {card.summary[lang]}
                    </p>
                  </div>
                ))}
              </div>

              {report.essential_planets && report.essential_planets.length > 0 && (
                <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)' }}>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr style={{ backgroundColor: isBento ? 'var(--d2-bg-subtle)' : 'var(--color-surface-variant)' }}>
                        <th className="p-3 font-extrabold">Planet</th>
                        <th className="p-3 font-extrabold">Sign & Degree</th>
                        <th className="p-3 font-extrabold">Natal House</th>
                        <th className="p-3 font-extrabold">Dignity</th>
                        <th className="p-3 font-extrabold">BAV Points</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.essential_planets.map((pl) => (
                        <tr key={pl.id} className="border-t" style={{ borderColor: isBento ? 'var(--d2-border-subtle)' : 'var(--color-outline-variant)' }}>
                          <td className="p-3 font-bold">{pl.planet}</td>
                          <td className="p-3">{pl.sign} {pl.degree}°</td>
                          <td className="p-3">H{pl.house} (Moon H{pl.house_from_moon})</td>
                          <td className="p-3">{pl.dignity}</td>
                          <td className="p-3 font-semibold">{pl.natal_bav !== null ? `${pl.natal_bav}/8` : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )
    }

    return (
      <section className="p-4 sm:p-5 space-y-4" aria-label="2027 Alerts & Deep Dive">
        <div
          className="rounded-2xl border p-4 space-y-3.5"
          style={{
            backgroundColor: isBento ? 'var(--d2-bg-subtle)' : 'var(--color-surface-variant)',
            borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
          }}
        >
          <div className="space-y-1">
            <span
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold"
              style={{
                backgroundColor: isBento ? 'var(--d2-accent)' : '#FEF08A',
                color: '#0F172A',
              }}
            >
              <span className="material-symbols-outlined text-sm">notifications_active</span>
              <span>1st of Every Month · Free Alert</span>
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold" style={{ color: isBento ? 'var(--d2-text-main)' : 'var(--color-on-surface)' }}>
              {lang === 'hinglish'
                ? 'Har Mahine Ki 1 Tarikh Ko Personal 2027 Alert Paayein'
                : 'Get Your Detailed Forecast on the 1st of Every Month'}
            </h2>
            <p className="text-xs sm:text-sm" style={{ color: isBento ? 'var(--d2-text-secondary)' : 'var(--color-on-surface-variant)' }}>
              {lang === 'hinglish'
                ? 'Apna WhatsApp ya Email chhodein — naye mahine ke lucky dates aur caution alerts paayein.'
                : 'Leave your WhatsApp or Email to receive customized monthly transit alerts & caution windows.'}
            </p>
          </div>

          {alertSuccess ? (
            <div className="p-4 rounded-2xl border bg-emerald-50 border-emerald-200 text-emerald-800 text-xs sm:text-sm font-semibold flex items-center gap-2.5">
              <span className="material-symbols-outlined text-xl shrink-0">check_circle</span>
              <span>{alertSuccess}</span>
            </div>
          ) : (
            <form onSubmit={handleAlertSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="tel"
                  value={alertWhatsapp}
                  onChange={(e) => setAlertWhatsapp(e.target.value)}
                  placeholder="WhatsApp (+91 9876543210)"
                  className={isBento ? 'd2-modal-input w-full px-3.5 py-2.5 text-xs' : 'w-full px-3.5 py-2.5 rounded-xl border border-outline-variant text-xs'}
                />
                <input
                  type="email"
                  value={alertEmail}
                  onChange={(e) => setAlertEmail(e.target.value)}
                  placeholder="Email (you@example.com)"
                  className={isBento ? 'd2-modal-input w-full px-3.5 py-2.5 text-xs' : 'w-full px-3.5 py-2.5 rounded-xl border border-outline-variant text-xs'}
                />
              </div>
              {alertError && <p className="text-xs font-semibold text-red-600">{alertError}</p>}
              <button
                type="submit"
                disabled={alertSubmitting}
                className="w-full py-3 rounded-full text-xs sm:text-sm font-extrabold text-white cursor-pointer transition-all hover:opacity-95"
                style={{ backgroundColor: primaryColor }}
              >
                {alertSubmitting
                  ? lang === 'hinglish' ? 'Saving...' : 'Subscribing...'
                  : lang === 'hinglish' ? 'Free Monthly 2027 Alerts Activate Karein' : 'Activate Free Monthly 2027 Alerts'}
              </button>
            </form>
          )}
        </div>

        <div
          className="rounded-2xl border p-5 sm:p-6 flex flex-col justify-between gap-4"
          style={{
            backgroundColor: isBento ? 'var(--d2-bg-subtle)' : 'var(--color-surface-variant)',
            borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
          }}
        >
          <div className="space-y-1">
            <h2 className="font-display text-xl sm:text-2xl font-bold" style={{ color: isBento ? 'var(--d2-text-main)' : 'var(--color-on-surface)' }}>
              {lang === 'hinglish'
                ? 'Agla Kadam: Deep-Dive Kundli aur PDF'
                : 'Deep-Dive Chart Studio & 1-on-1 Guidance'}
            </h2>
            <p className="text-xs sm:text-sm" style={{ color: isBento ? 'var(--d2-text-secondary)' : 'var(--color-on-surface-variant)' }}>
              {lang === 'hinglish'
                ? 'Apne exact questions poochein, 36-Guna Kundli Matching karein ya Guruji se call book karein.'
                : 'Explore full Dasha timing, verify 36-Guna compatibility, or book a live 1-on-1 session.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => navigate('/dashboard/dasha')}
              className="p-3.5 rounded-2xl border bg-white text-left transition-all cursor-pointer hover:opacity-90"
              style={{
                borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
              }}
            >
              <div className="text-xs font-extrabold" style={{ color: primaryColor }}>
                Jyotish AI + Dasha Studio →
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                {lang === 'hinglish' ? 'Personal Q&A aur poora chart report' : 'Personalized Q&A & full Dasha dive'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('/dashboard/matching')}
              className="p-3.5 rounded-2xl border bg-white text-left transition-all cursor-pointer hover:opacity-90"
              style={{
                borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
              }}
            >
              <div className="text-xs font-extrabold" style={{ color: primaryColor }}>
                36-Guna Kundli Matching →
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                {lang === 'hinglish' ? 'Partner compatibility aur Manglik sync' : 'Relationship & marriage compatibility'}
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsConsultOpen(true)}
            className="w-full py-3 rounded-full text-xs sm:text-sm font-extrabold transition-all cursor-pointer flex items-center justify-center gap-2"
            style={{
              backgroundColor: isBento ? 'var(--d2-accent)' : '#F59E0B',
              color: '#0F172A',
            }}
          >
            <span className="material-symbols-outlined text-base">support_agent</span>
            <span>
              {lang === 'hinglish'
                ? '1-on-1 Consultation Book Karein (Mr. Sanoj Kumar)'
                : 'Book 1-on-1 Consultation with Mr. Sanoj Kumar'}
            </span>
          </button>
        </div>
      </section>
    )
  }

  const getSlidePreviewMeta = (slideId: string) => {
    if (slideId === 'overview') {
      return {
        eyebrow: `${report.hero.vibe_score.toFixed(1)}/10 Vibe`,
        title: lang === 'hinglish' ? '2027 Overview' : '2027 Overview',
        chip: `${report.hero.golden_month.month_name} Peak`,
      }
    }
    if (slideId.startsWith('aspect-')) {
      const id = slideId.replace('aspect-', '')
      const asp = aspects.find((a) => a.id === id)
      if (asp) {
        const cleanTitleMap: Record<string, string> = {
          career: 'Career & Work',
          relationship: lang === 'hinglish' ? 'Rishte & Love' : 'Love & Relationships',
          finance: lang === 'hinglish' ? 'Paisa & Wealth' : 'Money & Wealth',
          health: lang === 'hinglish' ? 'Sehat & Vitality' : 'Health & Vitality',
        }
        return {
          eyebrow: `${asp.score}/100 Score`,
          title: cleanTitleMap[asp.id] || asp.title[lang],
          chip: asp.best_window[lang].replace(/\*\*/g, ''),
        }
      }
    }
    if (slideId === 'conclusion') {
      return {
        eyebrow: 'Summary',
        title: lang === 'hinglish' ? 'Gains & Caution' : 'Gains & Caution',
        chip: `${conclusion?.gains.length || 3} Key Wins`,
      }
    }
    if (slideId === 'deepdive') {
      return {
        eyebrow: 'Jan – Dec',
        title: lang === 'hinglish' ? '12-Month Chart' : '12-Month Timeline',
        chip: `${report.hero.golden_month.month_name}: ${report.hero.golden_month.score}`,
      }
    }
    return {
      eyebrow: 'Monthly Alerts',
      title: lang === 'hinglish' ? 'Alerts & Share' : 'Alerts & Share',
      chip: '1st of Month',
    }
  }

  const renderFlankingPreviewCard = (
    slide: { id: string; shortLabel: string; icon: string; accentColor: string },
    slideIdx: number,
    slot: 'prev' | 'next' | 'after'
  ) => {
    const preview = getSlidePreviewMeta(slide.id)
    const isFar = slot === 'after'
    return (
      <button
        key={`${slide.id}-${slot}`}
        type="button"
        onClick={() => goToSlide(slideIdx)}
        aria-label={`Open card ${slideIdx + 1}: ${slide.shortLabel}`}
        className={`y27-flank-shift rounded-[22px] border overflow-hidden text-left transition-all duration-300 cursor-pointer flex flex-col justify-between relative shrink-0 hover:scale-[1.03] ${isFar
          ? 'hidden xl:flex w-[156px] h-[335px] opacity-65 hover:opacity-95'
          : 'flex w-[178px] xl:w-[192px] h-[395px] xl:h-[420px] opacity-85 hover:opacity-100'
          }`}
        style={{
          borderColor: 'rgba(255, 255, 255, 0.14)',
          background: isFar
            ? 'linear-gradient(165deg, rgba(16, 13, 46, 0.62) 0%, rgba(11, 8, 34, 0.44) 100%)'
            : 'linear-gradient(165deg, rgba(18, 15, 52, 0.78) 0%, rgba(12, 9, 38, 0.58) 100%)',
          boxShadow: '0 22px 50px rgba(4, 2, 18, 0.55)',
        }}
      >
        <div className="p-3.5 text-white space-y-2.5">
          <div className="h-1 w-full rounded-full bg-white/15 overflow-hidden">
            <div className="h-full w-2/3 rounded-full" style={{ backgroundColor: slide.accentColor }} />
          </div>
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-extrabold tracking-wide text-white/95">
              {slideIdx + 1} / {totalSlides}
            </span>
            <span className="material-symbols-outlined text-base text-white/75">{slide.icon}</span>
          </div>
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-white/60">
            {preview.eyebrow}
          </div>
        </div>

        <div className="p-3.5 flex-1 flex flex-col justify-center space-y-2.5 text-white">
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center text-white shadow-md"
            style={{ backgroundColor: slide.accentColor }}
          >
            <span className="material-symbols-outlined text-xl">{slide.icon}</span>
          </div>
          <div className="font-display text-sm xl:text-[15px] font-bold leading-snug line-clamp-2 text-white">
            {preview.title}
          </div>
          <span className="inline-block self-start px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 border border-white/15 text-white/85">
            {preview.chip}
          </span>
        </div>

        <div className="px-3.5 py-2.5 border-t border-white/10 flex items-center justify-between text-[11px] font-bold text-white/85">
          <span>{slot === 'prev' ? '← Previous' : `Open ${slide.shortLabel}`}</span>
          <span className="material-symbols-outlined text-sm">
            {slot === 'prev' ? 'arrow_back' : 'arrow_forward'}
          </span>
        </div>
      </button>
    )
  }

  const nextSlide = safeSlideIdx + 1 < totalSlides ? deckSlides[safeSlideIdx + 1] : null
  const afterNextSlide = safeSlideIdx + 2 < totalSlides ? deckSlides[safeSlideIdx + 2] : null
  const prevSlide = safeSlideIdx > 0 ? deckSlides[safeSlideIdx - 1] : null
  const outgoingSlideObj = outgoingSlide ? deckSlides[outgoingSlide.idx] : null
  const dragRatio = Math.min(1, Math.abs(dragOffsetX) / 140)
  const slideTransform = isDragging
    ? `translate3d(${dragOffsetX}px, 0, 0) rotate(${dragOffsetX * 0.03}deg)`
    : undefined

  return (
    <>
      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* FULL-SCREEN INSTAGRAM STORIES THEATER MODAL (NO SIDEBAR / HEADER)  */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {isStoryModalOpen && (
        <div
          className="y27-modal-in fixed inset-0 z-[9990] flex flex-col justify-between p-3 sm:p-5 overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, #09061C 0%, #160A3A 55%, #0A061E 100%)',
          }}
          role="dialog"
          aria-modal="true"
          aria-label="2027 Interactive Story Recap"
        >
          {/* Fast preloaded WebP cosmic temple + mandala + zodiac backdrop */}
          <img
            src="/images/year2027-bg.webp"
            alt=""
            aria-hidden="true"
            decoding="async"
            fetchPriority="high"
            className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(18, 12, 48, 0.14) 0%, rgba(8, 5, 24, 0.56) 100%)',
            }}
          />

          {/* Minimal Top Bar: JyotishaSutra AI Logo Left + Pills Right */}
          <div className="relative z-10 flex items-center justify-between gap-3 shrink-0 px-1 sm:px-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-full bg-white p-1 flex items-center justify-center shadow-lg shrink-0">
                <img
                  src="/logo-blue.png"
                  alt="JyotishaSutra AI"
                  className="w-full h-full object-contain rounded-full"
                />
              </span>
              <span className="font-display text-lg sm:text-xl font-bold italic tracking-tight text-white drop-shadow-sm">
                JyotishaSutra AI
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div
                className="hidden sm:inline-flex items-center p-0.5 rounded-full bg-[#151136]/85 border border-white/20"
                role="group"
                aria-label="Story language toggle"
              >
                {(['en', 'hinglish'] as LanguageMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onLangChange(mode)}
                    className="px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer"
                    style={
                      lang === mode
                        ? { backgroundColor: '#FFFFFF', color: '#0F172A' }
                        : { color: 'rgba(255,255,255,0.85)' }
                    }
                  >
                    {mode === 'en' ? 'EN' : 'Hinglish'}
                  </button>
                ))}
              </div>

              {onAddAnotherReport && !isSampleMode && (
                <button
                  type="button"
                  onClick={() => {
                    setIsStoryModalOpen(false)
                    onAddAnotherReport()
                  }}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-[#151136]/85 hover:bg-white/20 text-white border border-white/20 cursor-pointer transition-all"
                >
                  <span className="material-symbols-outlined text-sm">group_add</span>
                  <span>
                    {canGenerateNew
                      ? isUnlimited
                        ? '+ Family / Friend'
                        : '+ Family / Friend'
                      : '+ Family / Friend (₹89)'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isDownloadingPdf}
                aria-label="Download Full Report PDF"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold text-white transition-all cursor-pointer hover:opacity-95 border border-white/20"
                style={{
                  background: 'linear-gradient(135deg, #5B21B6 0%, #7C3AED 100%)',
                  boxShadow: '0 0 20px rgba(109, 40, 217, 0.55)',
                }}
              >
                <span className="material-symbols-outlined text-sm">picture_as_pdf</span>
                <span>{isDownloadingPdf ? '...' : 'Full PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsStoryModalOpen(false)}
                aria-label="Close Story Recap and Return to Page"
                title="Close Stories"
                className="w-9 h-9 rounded-full bg-[#151136]/85 hover:bg-white/25 border border-white/20 text-white flex items-center justify-center transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>
          </div>

          {/* Center Tall Story Stage + Translucent Sideways Flanking Previews */}
          <div
            className="relative z-10 flex-1 min-h-0 flex items-center justify-center gap-3 xl:gap-5 py-2"
            aria-roledescription="carousel"
            aria-label="2027 Interactive Vertical Story Card Deck"
          >
            {/* Left Flanking Preview Slot */}
            <div className="hidden lg:flex w-[178px] xl:w-[192px] justify-end shrink-0">
              {prevSlide ? (
                renderFlankingPreviewCard(prevSlide, safeSlideIdx - 1, 'prev')
              ) : (
                <div className="w-[178px] xl:w-[192px]" aria-hidden="true" />
              )}
            </div>

            {/* Left Translucent Arrow Button */}
            <button
              type="button"
              onClick={() => goToSlide(safeSlideIdx - 1)}
              disabled={safeSlideIdx === 0}
              aria-label="Previous card"
              className="hidden md:flex items-center justify-center w-9 h-9 rounded-full border border-white/20 bg-[#151136]/80 hover:bg-white/25 text-white shadow-lg transition-all cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed shrink-0"
            >
              <span className="material-symbols-outlined text-lg">chevron_left</span>
            </button>

            {/* Center Vertically Longer Active Story Card */}
            <div className="relative w-full max-w-[420px] sm:max-w-[455px] h-full max-h-[82vh] min-h-[400px] sm:min-h-[500px] shrink-0 pb-3">
              {/* Tilted Stack Layers Peeking Underneath */}
              {afterNextSlide && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bottom-3 rounded-[30px] border border-white/15 bg-white/15 backdrop-blur-sm transition-all duration-300"
                  style={{
                    zIndex: 10,
                    transform: `translate(${-8 + dragRatio * 8}px, ${10 - dragRatio * 5}px) rotate(${-1.8 + dragRatio * 1.8}deg) scale(${0.955 + dragRatio * 0.02})`,
                    opacity: 0.45 + dragRatio * 0.15,
                  }}
                />
              )}

              {nextSlide && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bottom-3 rounded-[30px] border border-white/25 bg-white/25 backdrop-blur-sm transition-all duration-300"
                  style={{
                    zIndex: 20,
                    transform: `translate(${7 - dragRatio * 7}px, ${5 - dragRatio * 5}px) rotate(${1.4 - dragRatio * 1.4}deg) scale(${0.978 + dragRatio * 0.022})`,
                    opacity: 0.65 + dragRatio * 0.2,
                  }}
                />
              )}

              {/* Active Illuminated Foreground Vertical Card */}
              <div
                ref={activeCardRef}
                key={currentSlide.id}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
                className={`relative z-30 h-full w-full rounded-[30px] bg-white border border-white/40 shadow-2xl overflow-hidden select-none flex flex-col ${!isDragging && enterDir === 'next'
                  ? 'y27-card-enter-next'
                  : !isDragging && enterDir === 'prev'
                    ? 'y27-card-enter-prev'
                    : ''
                  }`}
                style={{
                  touchAction: 'pan-y',
                  transform: slideTransform,
                  boxShadow: '0 24px 64px rgba(88, 28, 135, 0.48), 0 0 0 1px rgba(255,255,255,0.3)',
                  transition: isDragging
                    ? 'none'
                    : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  cursor: isDragging ? 'grabbing' : 'grab',
                }}
              >
                {isDragging && Math.abs(dragOffsetX) > 28 && (
                  <div
                    className="pointer-events-none absolute top-14 z-50 px-3.5 py-1.5 rounded-full text-xs font-extrabold text-white shadow-lg flex items-center gap-1"
                    style={{
                      left: dragOffsetX > 0 ? '1rem' : 'auto',
                      right: dragOffsetX < 0 ? '1rem' : 'auto',
                      backgroundColor: dragOffsetX < 0 ? primaryHex : '#0F172A',
                    }}
                  >
                    <span className="material-symbols-outlined text-sm">
                      {dragOffsetX < 0 ? 'arrow_forward' : 'arrow_back'}
                    </span>
                    <span>
                      {dragOffsetX < 0
                        ? nextSlide
                          ? nextSlide.shortLabel
                          : 'End'
                        : prevSlide
                          ? prevSlide.shortLabel
                          : 'Start'}
                    </span>
                  </div>
                )}

                {/* Story Bars + Header Inside Card */}
                <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-200 bg-slate-50/90 space-y-2 shrink-0">
                  <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${totalSlides}, minmax(0, 1fr))` }}>
                    {deckSlides.map((slide, idx) => {
                      const isActive = idx === safeSlideIdx
                      const isPast = idx < safeSlideIdx
                      return (
                        <button
                          key={slide.id}
                          type="button"
                          onClick={() => goToSlide(idx)}
                          aria-label={`Jump to card ${idx + 1}: ${slide.shortLabel}`}
                          className="h-1.5 rounded-full overflow-hidden transition-all cursor-pointer"
                          style={{
                            backgroundColor: isPast || isActive ? slide.accentColor : '#CBD5E1',
                            opacity: isActive ? 1 : isPast ? 0.65 : 0.6,
                          }}
                        />
                      )
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-lg flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: currentSlide.accentColor }}
                      >
                        <span className="material-symbols-outlined text-sm">{currentSlide.icon}</span>
                      </span>
                      <span className="text-xs font-extrabold uppercase tracking-wider truncate text-slate-900">
                        Card {safeSlideIdx + 1} of {totalSlides} · {currentSlide.shortLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="sm:hidden text-[10px] font-semibold text-slate-500">Swipe</span>
                      <button
                        type="button"
                        onClick={() => goToSlide(safeSlideIdx - 1)}
                        disabled={safeSlideIdx === 0}
                        aria-label="Previous slide"
                        className="w-7 h-7 rounded-full border border-slate-300 flex items-center justify-center transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed bg-white text-slate-800"
                      >
                        <span className="material-symbols-outlined text-sm">chevron_left</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => goToSlide(safeSlideIdx + 1)}
                        disabled={safeSlideIdx >= totalSlides - 1}
                        aria-label="Next slide"
                        className="w-7 h-7 rounded-full flex items-center justify-center text-white transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                        style={{ backgroundColor: currentSlide.accentColor }}
                      >
                        <span className="material-symbols-outlined text-sm">chevron_right</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Inner Scrollable Concise Story Body */}
                <div
                  ref={cardScrollRef}
                  className="flex-1 overflow-y-auto overscroll-contain select-text"
                  style={{ touchAction: 'pan-y' }}
                >
                  {renderDeckSlideContent(currentSlide.id)}
                </div>
              </div>

              {/* Outgoing Ghost Card Flying Off Screen on Navigation / Swipe */}
              {outgoingSlide && outgoingSlideObj && (
                <div
                  key={`ghost-${outgoingSlide.nonce}`}
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 bottom-3 z-40 rounded-[30px] bg-white border border-white/50 shadow-2xl overflow-hidden flex flex-col ${outgoingSlide.dir === 'left' ? 'y27-card-fly-left' : 'y27-card-fly-right'
                    }`}
                >
                  <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-200 bg-slate-50/90 space-y-2 shrink-0">
                    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${totalSlides}, minmax(0, 1fr))` }}>
                      {deckSlides.map((slide, idx) => (
                        <div
                          key={slide.id}
                          className="h-1.5 rounded-full"
                          style={{
                            backgroundColor: idx <= outgoingSlide.idx ? slide.accentColor : '#CBD5E1',
                            opacity: idx === outgoingSlide.idx ? 1 : 0.65,
                          }}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-lg flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: outgoingSlideObj.accentColor }}
                      >
                        <span className="material-symbols-outlined text-sm">{outgoingSlideObj.icon}</span>
                      </span>
                      <span className="text-xs font-extrabold uppercase tracking-wider truncate text-slate-900">
                        Card {outgoingSlide.idx + 1} of {totalSlides} · {outgoingSlideObj.shortLabel}
                      </span>
                    </div>
                  </div>
                  <div className="flex-1 overflow-hidden">
                    {renderDeckSlideContent(outgoingSlideObj.id)}
                  </div>
                </div>
              )}
            </div>

            {/* Right Translucent Arrow Button */}
            <button
              type="button"
              onClick={() => goToSlide(safeSlideIdx + 1)}
              disabled={safeSlideIdx >= totalSlides - 1}
              aria-label="Next card"
              className="hidden md:flex items-center justify-center w-9 h-9 rounded-full border border-white/20 bg-[#151136]/80 hover:bg-white/25 text-white shadow-lg transition-all cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed shrink-0"
            >
              <span className="material-symbols-outlined text-lg">chevron_right</span>
            </button>

            {/* Right Flanking Translucent Preview Cards (+1 and +2) */}
            <div className="hidden lg:flex items-center gap-3 shrink-0 min-w-[178px] xl:min-w-[360px]">
              {nextSlide ? (
                renderFlankingPreviewCard(nextSlide, safeSlideIdx + 1, 'next')
              ) : (
                <div className="w-[178px] xl:w-[192px]" aria-hidden="true" />
              )}
              {afterNextSlide && renderFlankingPreviewCard(afterNextSlide, safeSlideIdx + 2, 'after')}
            </div>
          </div>

          {/* Bottom Story Indicator Bar */}
          <div className="relative z-10 flex items-center justify-center gap-2 shrink-0 pt-1">
            {deckSlides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={idx === safeSlideIdx}
                aria-label={`Select card ${idx + 1}: ${slide.shortLabel}`}
                onClick={() => goToSlide(idx)}
                className="h-2 rounded-full transition-all cursor-pointer"
                style={{
                  width: idx === safeSlideIdx ? '24px' : '8px',
                  backgroundColor: idx === safeSlideIdx ? '#6366F1' : 'rgba(255,255,255,0.32)',
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* NORMALIZED DASHBOARD VIEW (SHOWN WHEN MODAL IS CLOSED WITH ✕)       */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      <div className="max-w-5xl mx-auto space-y-5 pb-8">
        {isSampleMode && (
          <div
            className="rounded-2xl p-4 border-2 flex flex-wrap items-center justify-between gap-3 shadow-xs"
            style={{
              backgroundColor: isBento ? 'var(--d2-tile-gold-bg)' : '#FFFBEB',
              borderColor: isBento ? 'var(--d2-accent-border)' : '#F59E0B',
            }}
            role="region"
            aria-label="Free Sample 2027 Report Banner"
          >
            <div className="flex items-center gap-2.5">
              <span
                className="material-symbols-outlined text-xl shrink-0"
                style={{ color: primaryColor }}
              >
                preview
              </span>
              <div>
                <div
                  className="text-xs sm:text-sm font-extrabold"
                  style={{ color: isBento ? 'var(--d2-text-main)' : '#1E293B' }}
                >
                  Free Sample 2027 Report Preview (Aanya Sharma)
                </div>
                <div className="text-[11px] font-medium text-slate-600">
                  {lang === 'hinglish'
                    ? 'Yeh sample dikhata hai ki aapki khud ki Kundli report kaisi dikhegi.'
                    : 'Explore the story recap or download sample PDF free — unlock your own birth chart for ₹89.'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onUnlockOwnReport || onReset}
              className="px-4 py-2 rounded-full text-xs font-extrabold text-white transition-all cursor-pointer shadow-sm hover:opacity-95"
              style={{ backgroundColor: primaryColor }}
            >
              {lang === 'hinglish' ? 'Apna 2027 Unlock Karein (₹89) →' : 'Unlock My Own 2027 (₹89) →'}
            </button>
          </div>
        )}

        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={
              isSampleMode && onUnlockOwnReport
                ? onUnlockOwnReport
                : onAddAnotherReport || onReset
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-extrabold transition-all cursor-pointer shadow-xs"
            style={{
              backgroundColor: isBento ? 'var(--d2-bg-card)' : 'var(--color-surface)',
              borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
              color: isBento ? 'var(--d2-text-main)' : 'var(--color-on-surface)',
            }}
          >
            <span className="material-symbols-outlined text-base" style={{ color: primaryColor }}>
              {isSampleMode ? 'bolt' : 'group_add'}
            </span>
            <span>
              {isSampleMode
                ? lang === 'hinglish' ? 'Apna Chart Unlock Karein (₹89)' : 'Unlock My Chart (₹89)'
                : canGenerateNew
                  ? isUnlimited
                    ? lang === 'hinglish'
                      ? '+ Family / Friend Report (∞ Unlimited)'
                      : '+ Add Family / Friend Report (∞ Unlimited)'
                    : lang === 'hinglish'
                      ? `+ Family / Friend Report (${creditsRemaining || 1} Credit)`
                      : `+ Add Family / Friend Report (${creditsRemaining || 1} Ready)`
                  : lang === 'hinglish'
                    ? '+ Family / Friend Report (₹89)'
                    : '+ Report for Family / Friend (₹89)'}
            </span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsStoryModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold border transition-all cursor-pointer shadow-xs"
              style={{
                backgroundColor: isBento ? 'var(--d2-bg-card)' : '#FFFFFF',
                borderColor: primaryColor,
                color: primaryColor,
              }}
            >
              <span className="material-symbols-outlined text-base">auto_stories</span>
              <span>{lang === 'hinglish' ? 'Open Story View' : 'Open 2027 Story View'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isDownloadingPdf}
              aria-label="Download 2027 Report PDF"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold text-white transition-all cursor-pointer shadow-sm hover:opacity-95"
              style={{ backgroundColor: primaryColor }}
            >
              <span className="material-symbols-outlined text-base">
                {isDownloadingPdf ? 'hourglass_top' : 'picture_as_pdf'}
              </span>
              <span>
                {isDownloadingPdf
                  ? lang === 'hinglish' ? 'PDF Ban Raha Hai...' : 'Preparing PDF...'
                  : lang === 'hinglish' ? 'Download Full 2027 PDF' : 'Download Full PDF'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleGenerateStoryCard}
              disabled={isGeneratingStory}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer shadow-sm"
              style={{
                backgroundColor: isBento ? 'var(--d2-accent)' : '#F59E0B',
                color: '#0F172A',
              }}
            >
              <span className="material-symbols-outlined text-base">share</span>
              <span>{isGeneratingStory ? '...' : lang === 'hinglish' ? 'Story Card' : 'Share Story Card'}</span>
            </button>

            <div
              className="inline-flex items-center p-0.5 rounded-full border"
              style={{
                backgroundColor: isBento ? 'var(--d2-bg-card)' : 'var(--color-surface)',
                borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
              }}
              role="group"
              aria-label="Report language toggle"
            >
              {(['en', 'hinglish'] as LanguageMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onLangChange(mode)}
                  className="px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer"
                  style={
                    lang === mode
                      ? { backgroundColor: primaryColor, color: '#FFFFFF' }
                      : { color: isBento ? 'var(--d2-text-secondary)' : 'var(--color-on-surface-variant)' }
                  }
                >
                  {mode === 'en' ? 'English' : 'Hinglish'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {pdfError && (
          <div className="px-4 py-2.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
            {pdfError}
          </div>
        )}

        {/* Saved / Cached 2027 Reports Switcher */}
        {!isSampleMode && cachedReports.length > 0 && (
          <div
            className="rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: isBento ? 'var(--d2-bg-card)' : '#FFFFFF',
              borderColor: isBento ? 'var(--d2-border)' : '#E2E8F0',
            }}
            aria-label="Saved 2027 Reports"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mr-1">
                {lang === 'hinglish' ? 'Saved Reports:' : 'Saved Reports:'}
              </span>
              {cachedReports.map((item) => {
                const isSelected =
                  (activeProfileKey && item.profile_key === activeProfileKey) ||
                  (!activeProfileKey && item.full_name === report.natal.full_name)
                return (
                  <button
                    key={item.report_id}
                    type="button"
                    onClick={() => onSelectCachedReport && onSelectCachedReport(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer"
                    style={
                      isSelected
                        ? { backgroundColor: primaryColor, borderColor: primaryColor, color: '#FFFFFF' }
                        : {
                          backgroundColor: isBento ? 'var(--d2-bg-subtle)' : '#F8FAFC',
                          borderColor: isBento ? 'var(--d2-border)' : '#E2E8F0',
                          color: isBento ? 'var(--d2-text-main)' : '#334155',
                        }
                    }
                  >
                    <span className="material-symbols-outlined text-xs">person</span>
                    <span>{item.full_name}</span>
                  </button>
                )
              })}
            </div>

            {onAddAnotherReport && (
              <button
                type="button"
                onClick={onAddAnotherReport}
                className="text-xs font-extrabold cursor-pointer hover:underline"
                style={{ color: primaryColor }}
              >
                {canGenerateNew
                  ? lang === 'hinglish'
                    ? '+ Family / Friend Add Karein'
                    : '+ Add Family / Friend'
                  : lang === 'hinglish'
                    ? '+ Family / Friend Ke Liye ₹89 Pass Lein'
                    : '+ Buy ₹89 Pass for Family / Friend'}
              </button>
            )}
          </div>
        )}

        {/* Normalized Summary Hub Card */}
        <div className={`${cardCls} overflow-hidden`}>
          <div
            className="p-5 sm:p-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-4"
            style={{
              background: isBento
                ? 'linear-gradient(135deg, var(--d2-primary) 0%, var(--d2-primary-hover) 100%)'
                : 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
            }}
          >
            <div className="space-y-1.5 max-w-2xl">
              <span
                className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: isBento ? 'var(--d2-accent)' : '#FDE047',
                  color: '#0F172A',
                }}
              >
                {report.hero.vibe_label[lang]} · {report.hero.vibe_score.toFixed(1)}/10
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-white">
                {report.hero.headline[lang]}
              </h1>
              <p className="text-xs sm:text-sm text-white/90">
                {lang === 'hinglish'
                  ? 'Cards mein 2027 ka concise recap hai — poori 300-500 words reading aur graphs ke liye Full PDF download karein.'
                  : 'Browse concise highlights in Story View, or download the Full Report PDF for deep analysis and charts.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveSlideIdx(0)
                  setIsStoryModalOpen(true)
                }}
                className="px-4 py-2.5 rounded-full bg-white text-slate-900 text-xs font-extrabold cursor-pointer shadow-md hover:bg-slate-50 inline-flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-base">auto_stories</span>
                <span>{lang === 'hinglish' ? 'Story Cards Dekhein' : 'Launch Story Cards'}</span>
              </button>
              {onAddAnotherReport && !isSampleMode && (
                <button
                  type="button"
                  onClick={() => {
                    setIsStoryModalOpen(false)
                    onAddAnotherReport()
                  }}
                  className="hidden md:inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-bold bg-white/12 hover:bg-white/22 text-white border border-white/15 cursor-pointer transition-all"
                >
                  <span className="material-symbols-outlined text-sm">group_add</span>
                  <span>
                    {canGenerateNew
                      ? isUnlimited
                        ? lang === 'hinglish' ? '+ Family / Friend (Unlimited)' : '+ Family / Friend (Unlimited)'
                        : lang === 'hinglish' ? '+ Family / Friend (1 Credit)' : '+ Family / Friend'
                      : lang === 'hinglish' ? '+ Family / Friend (₹89)' : '+ Family / Friend (₹89)'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isDownloadingPdf}
                className="px-4 py-2.5 rounded-full text-xs font-extrabold cursor-pointer shadow-md inline-flex items-center gap-1.5"
                style={{ backgroundColor: '#FDE047', color: '#0F172A' }}
              >
                <span className="material-symbols-outlined text-base">download</span>
                <span>{lang === 'hinglish' ? 'Download Full PDF' : 'Download Full PDF'}</span>
              </button>
            </div>
          </div>

          {/* Clickable 4-Aspect Quick Recap Cards -> opens straight to that Story slide */}
          <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {aspects.map((asp, i) => {
              const tone = ASPECT_STYLE_MAP[asp.id] || ASPECT_STYLE_MAP.career
              const slideIdx = deckSlides.findIndex((s) => s.id === `aspect-${asp.id}`)
              return (
                <button
                  key={asp.id || i}
                  type="button"
                  onClick={() => {
                    if (slideIdx >= 0) setActiveSlideIdx(slideIdx)
                    setIsStoryModalOpen(true)
                  }}
                  className="p-4 rounded-2xl border text-left transition-all cursor-pointer hover:-translate-y-0.5 hover:shadow-md flex flex-col justify-between gap-2.5"
                  style={{
                    backgroundColor: tone.tintBg,
                    borderColor: tone.tintBorder,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-white"
                      style={{ backgroundColor: tone.accentBg }}
                    >
                      <span className="material-symbols-outlined text-base">{asp.icon}</span>
                    </span>
                    <span className="text-xs font-extrabold" style={{ color: tone.accentText }}>
                      {asp.score}/100
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="font-display text-base font-bold text-slate-900">
                      {asp.title[lang]}
                    </div>
                    <p className="text-xs text-slate-700 line-clamp-2 leading-snug">
                      {renderRichText(asp.card_recap?.hook_line?.[lang] || asp.hook[lang])}
                    </p>
                  </div>
                  <div className="text-[11px] font-extrabold" style={{ color: tone.accentText }}>
                    {renderRichText(asp.card_recap?.kicker?.[lang] || asp.best_window[lang])} · Open Card →
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Shareable 1080x1920 Story Card Preview Modal */}
      {storyDataUrl && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Shareable 2027 Vibe Card"
        >
          <div
            className="max-w-md w-full rounded-3xl border p-5 space-y-4 shadow-2xl"
            style={{
              backgroundColor: isBento ? 'var(--d2-bg-card)' : '#FFFFFF',
              borderColor: isBento ? 'var(--d2-border)' : '#E5E7EB',
            }}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  {lang === 'hinglish' ? 'Aapka 2027 Vibe Story Card' : 'Your 2027 Vibe Card (1080×1920)'}
                </h3>
                <p className="text-xs text-slate-500">Instagram & WhatsApp Story Ready</p>
              </div>
              <button
                type="button"
                onClick={() => setStoryDataUrl(null)}
                aria-label="Close Story Preview"
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            <div className="max-h-[58vh] overflow-hidden rounded-2xl border border-slate-200 flex justify-center bg-slate-50">
              <img
                src={storyDataUrl}
                alt="2027 Vibe Story Card Preview"
                className="h-full max-h-[56vh] w-auto object-contain"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleDownloadStory}
                className="flex-1 py-3 px-4 rounded-full text-xs font-extrabold text-white cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                style={{ backgroundColor: primaryColor }}
              >
                <span className="material-symbols-outlined text-base">download</span>
                <span>Download PNG</span>
              </button>
              <button
                type="button"
                onClick={handleShareWhatsapp}
                className="flex-1 py-3 px-4 rounded-full text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-base">chat</span>
                <span>Share on WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ExpertConsultationModal
        isOpen={isConsultOpen}
        onClose={() => setIsConsultOpen(false)}
        defaultQueryType="Comprehensive Life Guidance"
      />
    </>
  )
}

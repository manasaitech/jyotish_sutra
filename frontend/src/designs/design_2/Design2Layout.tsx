import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { UserProfile } from '../../types/profile'
import {
  ALL_TABS,
  TAB_TO_ROUTE_MAP,
  type TabType,
} from '../../components/dashboard/TabNavigation'
import { FEATURE_FLAGS, isTabEnabled } from '../../config/featureFlags'
import { isTabAllowedForTier, TIER_CONFIG } from '../../config/subscriptionConfig'
import { getCurrentTier } from '../../utils/subscriptionManager'
import { getCurrentDashaFromChart } from '../../utils/dashaCalculator'
import { formatSignWithHindi } from '../../utils/hindiMapping'
import { authenticatedFetch } from '../../utils/apiClient'
import { useAuth } from '../../context/AuthContext'
import { useDesign } from '../../context/DesignContext'
import { isAdminEmail } from '../registry'
import ExpertConsultationModal from '../../components/expert/ExpertConsultationModal'

export interface SidebarNavItem {
  id: TabType
  label: string
  icon: string
}

export const PRIMARY_NAV_ITEMS: SidebarNavItem[] = [
  { id: 'overview', label: 'Home', icon: 'grid_view' },
  { id: 'dasha_timeline', label: 'Dasha', icon: 'timeline' },
  { id: 'career', label: 'Career', icon: 'work_outline' },
  { id: 'marriage', label: 'Love', icon: 'favorite_border' },
  { id: 'matching', label: 'Match', icon: 'join_inner' },
  { id: 'health', label: 'Health', icon: 'monitor_heart' },
  { id: 'food', label: 'Diet', icon: 'restaurant' },
  { id: 'remedies', label: 'Remedy', icon: 'spa' },
]

const MOBILE_PRIMARY_IDS: TabType[] = ['overview', 'dasha_timeline', 'career', 'matching']

export function shortSignName(sign: string | undefined): string {
  if (!sign) return '—'
  return formatSignWithHindi(sign).split(' (')[0]
}

export function capWord(val: string | undefined): string {
  if (!val) return '—'
  return val.charAt(0).toUpperCase() + val.slice(1)
}

export function formatDashaStrip(chartData: any, birthData: any): string {
  const maha = getCurrentDashaFromChart(chartData, birthData)
  const antar =
    chartData?.current_antardasha?.planet ||
    chartData?.dasha?.current_antardasha?.planet ||
    chartData?.computed?.dasha?.current_antardasha?.planet
  if (antar) {
    return `${capWord(maha)} – ${capWord(String(antar))}`
  }
  return `${capWord(maha)} Mahadasha`
}

export function extractLuckyInfo(computed: any, chartData: any) {
  const lucky = computed?.lucky || chartData?.computed?.lucky || chartData?.lucky || {}
  return {
    color: lucky.colors?.[0] || lucky.lucky_colors?.[0] || 'Gold',
    number: lucky.numbers?.[0] ?? lucky.lucky_numbers?.[0] ?? 1,
    day: lucky.day || lucky.lucky_day || 'Sunday',
    element: computed?.elements?.dominant || chartData?.computed?.elements?.dominant || 'Balanced',
  }
}

interface Design2LayoutProps {
  activeTab: TabType
  chartData: any
  computed?: any
  birthData: any
  apiBaseUrl: string
  profiles?: UserProfile[]
  activeProfileId?: string
  onOpenProfile?: () => void
  onOpenPricing?: () => void
  viewportLocked?: boolean
  showHeaderVitals?: boolean
  children: React.ReactNode
}

export default function Design2Layout({
  activeTab,
  chartData,
  computed,
  birthData,
  apiBaseUrl,
  profiles = [],
  activeProfileId,
  onOpenProfile,
  onOpenPricing,
  viewportLocked = false,
  showHeaderVitals = true,
  children,
}: Design2LayoutProps) {
  const { user } = useAuth()
  const { activeDesign, isPreview } = useDesign()

  const [showDetailsPopover, setShowDetailsPopover] = useState(false)
  const [showMoreDesktop, setShowMoreDesktop] = useState(false)
  const [showMoreMobile, setShowMoreMobile] = useState(false)
  const [isSidebarHovered, setIsSidebarHovered] = useState(false)
  const [isSidebarPinned, setIsSidebarPinned] = useState(false)
  const [isScrolled, setIsScrolled] = useState(false)
  const [isExpertModalOpen, setIsExpertModalOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const hoverTimerRef = useRef<number | null>(null)
  const moreMenuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 8
      setIsScrolled((prev) => (prev === next ? prev : next))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const isSidebarExpanded = isSidebarHovered || isSidebarPinned

  const handleSidebarEnter = () => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = null
    }
    setIsSidebarHovered(true)
  }

  const handleSidebarLeave = () => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current)
    }
    // Gentle 90ms hover-intent buffer prevents accidental edge jitter
    hoverTimerRef.current = window.setTimeout(() => {
      setIsSidebarHovered(false)
      hoverTimerRef.current = null
    }, 90)
  }

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!showMoreDesktop) return
    const handleOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setShowMoreDesktop(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowMoreDesktop(false)
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleEsc)
    }
  }, [showMoreDesktop])

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || profiles[0]
  const displayName =
    birthData?.fullName ||
    (birthData as any)?.name ||
    activeProfile?.name ||
    chartData?.name ||
    'Seeker'

  const meta = {
    ascendant_sign: chartData?.metadata?.ascendant_sign || chartData?.ascendant_sign || 'Aries',
    moon_sign: chartData?.metadata?.moon_sign || chartData?.moon_sign || 'Cancer',
    nakshatra: chartData?.metadata?.nakshatra || chartData?.nakshatra || 'Pushya',
    pada: chartData?.metadata?.pada || chartData?.pada || 1,
  }

  const currentTier = getCurrentTier()
  const tierInfo = TIER_CONFIG[currentTier]
  const lucky = useMemo(() => extractLuckyInfo(computed, chartData), [computed, chartData])
  const dashaLabel = useMemo(() => formatDashaStrip(chartData, birthData), [chartData, birthData])

  const visiblePrimaryItems = PRIMARY_NAV_ITEMS.filter((item) => isTabEnabled(item.id))
  const primaryIdSet = new Set(PRIMARY_NAV_ITEMS.map((i) => i.id))
  const extraEnabledTabs = ALL_TABS.filter(
    (t) => isTabEnabled(t.id) && !primaryIdSet.has(t.id)
  )

  const mobilePrimaryItems = visiblePrimaryItems.filter((item) =>
    MOBILE_PRIMARY_IDS.includes(item.id)
  )
  const mobileMoreItems = [
    ...visiblePrimaryItems.filter((item) => !MOBILE_PRIMARY_IDS.includes(item.id)),
    ...extraEnabledTabs.map((t) => ({ id: t.id, label: t.label, icon: t.icon })),
  ]

  const activeTabMeta =
    PRIMARY_NAV_ITEMS.find((i) => i.id === activeTab) ||
    ALL_TABS.find((t) => t.id === activeTab)

  const isOverview = activeTab === 'overview'
  const isExtraActive = extraEnabledTabs.some((t) => t.id === activeTab)

  const handleExportPdf = async () => {
    const isPremium = currentTier === 'standard' || currentTier === 'pro'
    if (!isPremium) {
      onOpenPricing?.()
      return
    }
    setIsExporting(true)
    try {
      const url = activeProfileId
        ? `${apiBaseUrl}/api/profile/astrology-data/pdf?profile_id=${activeProfileId}`
        : `${apiBaseUrl}/api/profile/astrology-data/pdf`
      const response = await authenticatedFetch(url)
      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}))
        throw new Error(errJson.detail || 'Failed to download astrology data PDF')
      }
      const blob = await response.blob()
      const downloadUrl = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = downloadUrl
      const safeName = displayName.replace(/\s+/g, '-').replace(/[^a-zA-Z0-9-_]/g, '')
      a.download = `JyotishaSutra-Astrology-Data-${safeName}.pdf`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(downloadUrl)
    } catch (err: any) {
      alert(err.message || 'An error occurred while preparing your astrology report.')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div
      data-design={activeDesign}
      className={`d2-studio min-h-[100dvh] overflow-x-clip flex flex-col lg:flex-row ${
        viewportLocked ? 'lg:h-[100dvh] lg:overflow-hidden' : ''
      }`}
      style={{ backgroundColor: 'var(--d2-bg-page)', color: 'var(--d2-text-main)' }}
    >
      {/* Desktop Smooth Spring Sidebar (80px collapsed -> 240px on logo click or hover) */}
      <div
        className={`hidden lg:block shrink-0 d2-sidebar-spacer ${
          isSidebarPinned ? 'w-[240px]' : 'w-20'
        }`}
      >
        <aside
          onMouseEnter={handleSidebarEnter}
          onMouseLeave={handleSidebarLeave}
          className={`d2-sidebar fixed top-0 left-0 bottom-0 z-40 flex flex-col justify-between py-3 px-2.5 border-r ${
            isSidebarExpanded ? 'w-[240px]' : 'w-20'
          }`}
          style={{
            borderColor: 'var(--d2-border)',
            boxShadow:
              isSidebarExpanded && !isSidebarPinned ? 'var(--d2-shadow-elevated)' : 'none',
          }}
          aria-label="Primary Navigation"
        >
          <div className="flex flex-col gap-2.5 w-full min-h-0">
            {/* Smooth Non-Jumping Logo Row */}
            <div className="relative h-11 w-full flex items-center">
              <button
                type="button"
                onClick={() => setIsSidebarPinned((prev) => !prev)}
                aria-expanded={isSidebarExpanded}
                aria-label={isSidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
                title={isSidebarPinned ? 'Click to collapse sidebar' : 'Click to pin sidebar open'}
                className="relative w-full h-11 rounded-2xl flex items-center cursor-pointer group focus:outline-none overflow-hidden"
              >
                <span
                  className="w-10 h-10 rounded-2xl flex items-center justify-center border shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
                  style={{
                    backgroundColor: 'var(--d2-primary-soft)',
                    borderColor: 'var(--d2-border)',
                    transform: isSidebarExpanded
                      ? 'translate3d(4px, 0, 0)'
                      : 'translate3d(10px, 0, 0)',
                  }}
                >
                  <img
                    src="/logo.png"
                    alt="JyotishaSutra AI"
                    className="w-6 h-6 object-contain rounded-lg"
                  />
                </span>
                <span
                  className="font-display text-lg font-bold italic tracking-tight whitespace-nowrap transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    color: 'var(--d2-primary)',
                    marginLeft: '12px',
                    opacity: isSidebarExpanded ? 1 : 0,
                    transform: isSidebarExpanded
                      ? 'translate3d(0, 0, 0)'
                      : 'translate3d(-10px, 0, 0)',
                    pointerEvents: isSidebarExpanded ? 'auto' : 'none',
                  }}
                >
                  JyotishaSutra AI
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsSidebarPinned((prev) => !prev)
                  if (isSidebarPinned) setIsSidebarHovered(false)
                }}
                title={isSidebarPinned ? 'Unpin sidebar' : 'Pin sidebar open'}
                aria-label={isSidebarPinned ? 'Unpin sidebar' : 'Pin sidebar open'}
                className="absolute right-0.5 w-7 h-7 rounded-full flex items-center justify-center cursor-pointer border transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0"
                style={{
                  backgroundColor: isSidebarPinned ? 'var(--d2-primary-soft)' : 'transparent',
                  borderColor: isSidebarPinned ? 'var(--d2-border)' : 'transparent',
                  color: isSidebarPinned ? 'var(--d2-primary)' : 'var(--d2-text-secondary)',
                  opacity: isSidebarExpanded ? 1 : 0,
                  transform: isSidebarExpanded ? 'scale(1)' : 'scale(0.8)',
                  pointerEvents: isSidebarExpanded ? 'auto' : 'none',
                }}
              >
                <span className="material-symbols-outlined text-base">
                  {isSidebarPinned ? 'chevron_left' : 'push_pin'}
                </span>
              </button>
            </div>

            {/* Subtle Section Eyebrow on Expand */}
            <div
              className="px-3.5 text-[10px] font-bold uppercase tracking-widest overflow-hidden transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                color: 'var(--d2-text-secondary)',
                maxHeight: isSidebarExpanded ? '18px' : '0px',
                opacity: isSidebarExpanded ? 0.72 : 0,
                transform: isSidebarExpanded ? 'translate3d(0, 0, 0)' : 'translate3d(-6px, 0, 0)',
              }}
            >
              Vedic Studio
            </div>

            {/* 8 Primary Rail Items with Zero-Jump Dual Layer Crossfade */}
            <nav className="flex flex-col gap-1 w-full">
              {visiblePrimaryItems.map((item, idx) => {
                const isActive = item.id === activeTab
                const route = TAB_TO_ROUTE_MAP[item.id]
                const to = route ? `/dashboard/${route}` : '/dashboard'
                const allowed = isTabAllowedForTier(item.id, currentTier)
                const fullTabLabel =
                  ALL_TABS.find((t) => t.id === item.id)?.label || item.label

                return (
                  <Link
                    key={item.id}
                    to={to}
                    title={allowed ? fullTabLabel : `${fullTabLabel} (Upgrade required)`}
                    data-expanded={isSidebarExpanded}
                    data-active={isActive}
                    className="d2-sidebar-pill no-underline group"
                    style={{
                      backgroundColor: isActive ? 'var(--d2-primary)' : 'transparent',
                      color: isActive ? 'var(--d2-text-on-primary)' : 'var(--d2-text-secondary)',
                      boxShadow: isActive ? 'var(--d2-shadow-pill)' : 'none',
                    }}
                  >
                    <span className="d2-sidebar-icon-pos">
                      <span
                        className="material-symbols-outlined text-[19px] transition-transform duration-200 group-hover:scale-110"
                        style={{ fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
                      >
                        {item.icon}
                      </span>
                    </span>

                    <span className="d2-sidebar-mini-label">{item.label}</span>

                    <span
                      className="d2-sidebar-full-label"
                      style={{
                        transitionDelay: isSidebarExpanded ? `${idx * 14}ms` : '0ms',
                      }}
                    >
                      {fullTabLabel}
                    </span>

                    {isActive && isSidebarExpanded && (
                      <span
                        aria-hidden="true"
                        className="absolute right-3 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: 'var(--d2-accent)' }}
                      />
                    )}

                    {!allowed && !isActive && (
                      <span
                        className="w-1.5 h-1.5 rounded-full transition-all duration-200"
                        style={{
                          backgroundColor: 'var(--d2-coral)',
                          position: 'absolute',
                          top: isSidebarExpanded ? '50%' : '6px',
                          right: isSidebarExpanded ? '12px' : '10px',
                          transform: isSidebarExpanded ? 'translateY(-50%)' : 'none',
                        }}
                        aria-hidden="true"
                      />
                    )}
                  </Link>
                )
              })}

              {/* More Modules Trigger */}
              {extraEnabledTabs.length > 0 && (
                <div className="relative w-full" ref={moreMenuRef}>
                  <button
                    type="button"
                    onClick={() => setShowMoreDesktop((prev) => !prev)}
                    title="More Astrology Modules"
                    data-expanded={isSidebarExpanded}
                    data-active={isExtraActive || showMoreDesktop}
                    className="d2-sidebar-pill cursor-pointer group text-left"
                    style={{
                      backgroundColor:
                        isExtraActive || showMoreDesktop ? 'var(--d2-primary-soft)' : 'transparent',
                      color:
                        isExtraActive || showMoreDesktop
                          ? 'var(--d2-primary)'
                          : 'var(--d2-text-secondary)',
                    }}
                  >
                    <span className="d2-sidebar-icon-pos">
                      <span className="material-symbols-outlined text-[19px] transition-transform duration-200 group-hover:scale-110">
                        apps
                      </span>
                    </span>
                    <span className="d2-sidebar-mini-label">More</span>
                    <span
                      className="d2-sidebar-full-label"
                      style={{
                        transitionDelay: isSidebarExpanded
                          ? `${visiblePrimaryItems.length * 14}ms`
                          : '0ms',
                      }}
                    >
                      More Modules
                    </span>
                    <span
                      className="material-symbols-outlined text-base absolute right-2.5 top-1/2 -translate-y-1/2 transition-opacity duration-200"
                      style={{ opacity: isSidebarExpanded ? 1 : 0 }}
                    >
                      chevron_right
                    </span>
                  </button>

                  {showMoreDesktop && (
                    <div
                      className="d2-pop-in absolute left-full ml-3 bottom-0 w-64 p-3 rounded-3xl border z-50 space-y-1.5"
                      style={{
                        backgroundColor: 'var(--d2-bg-card)',
                        borderColor: 'var(--d2-border)',
                        boxShadow: 'var(--d2-shadow-elevated)',
                      }}
                    >
                      <div
                        className="px-2 py-1 text-xs font-bold uppercase tracking-wider flex items-center justify-between"
                        style={{ color: 'var(--d2-text-secondary)' }}
                      >
                        <span>More Modules</span>
                        <button
                          type="button"
                          onClick={() => setShowMoreDesktop(false)}
                          className="cursor-pointer text-xs hover:underline"
                        >
                          Close
                        </button>
                      </div>
                      {extraEnabledTabs.map((t) => {
                        const route = TAB_TO_ROUTE_MAP[t.id]
                        const to = route ? `/dashboard/${route}` : '/dashboard'
                        const isActive = t.id === activeTab
                        return (
                          <Link
                            key={t.id}
                            to={to}
                            onClick={() => setShowMoreDesktop(false)}
                            className="flex items-center gap-2.5 px-3 py-2 rounded-2xl no-underline text-sm font-semibold transition-colors"
                            style={{
                              backgroundColor: isActive ? 'var(--d2-primary)' : 'var(--d2-bg-subtle)',
                              color: isActive ? 'var(--d2-text-on-primary)' : 'var(--d2-text-main)',
                            }}
                          >
                            <span className="material-symbols-outlined text-lg">{t.icon}</span>
                            <span className="truncate">{t.label}</span>
                          </Link>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </nav>
          </div>

          {/* Bottom Utility Actions with Smooth Divider & Non-Jumping Labels */}
          <div
            className="flex flex-col gap-1.5 w-full pt-2.5 border-t"
            style={{ borderColor: 'var(--d2-border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('jyotishasutra:open-feedback'))}
              data-expanded={isSidebarExpanded}
              className="d2-sidebar-pill d2-sidebar-pill-sm border cursor-pointer group"
              style={{
                backgroundColor: 'var(--d2-bg-subtle)',
                borderColor: 'var(--d2-border)',
                color: 'var(--d2-text-secondary)',
              }}
              title="Send Feedback"
              aria-label="Send Feedback"
            >
              <span className="d2-sidebar-icon-pos">
                <span className="material-symbols-outlined text-[18px] transition-transform duration-200 group-hover:scale-110">
                  rate_review
                </span>
              </span>
              <span className="d2-sidebar-full-label">Send Feedback</span>
            </button>

            <button
              type="button"
              onClick={() => setIsExpertModalOpen(true)}
              data-expanded={isSidebarExpanded}
              className="d2-sidebar-pill d2-sidebar-pill-sm border cursor-pointer group"
              style={{
                backgroundColor: 'var(--d2-accent-soft)',
                borderColor: 'var(--d2-accent-border)',
                color: 'var(--d2-text-main)',
              }}
              title="Talk to Expert"
              aria-label="Talk to Expert"
            >
              <span className="d2-sidebar-icon-pos">
                <span className="material-symbols-outlined text-[18px] transition-transform duration-200 group-hover:scale-110">
                  support_agent
                </span>
              </span>
              <span className="d2-sidebar-full-label">Talk to Expert</span>
            </button>

            <button
              type="button"
              onClick={onOpenProfile}
              data-expanded={isSidebarExpanded}
              className="d2-sidebar-pill d2-sidebar-pill-sm font-bold border cursor-pointer group"
              style={{
                backgroundColor: 'var(--d2-primary-soft)',
                borderColor: 'var(--d2-border)',
                color: 'var(--d2-primary)',
              }}
              title={`Profile: ${displayName}`}
              aria-label={`Open profile for ${displayName}`}
            >
              <span className="d2-sidebar-icon-pos">
                <span className="text-sm font-extrabold leading-none">
                  {displayName.charAt(0).toUpperCase()}
                </span>
              </span>
              <span
                className="d2-sidebar-full-label font-semibold"
                style={{ color: 'var(--d2-text-main)' }}
              >
                {displayName}
              </span>
            </button>
          </div>
        </aside>
      </div>

      {/* Main Canvas */}
      <main
        className={`flex-1 min-w-0 flex flex-col px-4 pt-3.5 pb-24 lg:px-6 lg:py-4 xl:px-8 gap-3.5 max-w-[1440px] mx-auto w-full ${
          viewportLocked ? 'min-h-0 lg:overflow-hidden' : 'lg:pb-8'
        }`}
      >
        {/* Sticky Translucent Unified Header Across All Tabs */}
        <header
          data-scrolled={isScrolled}
          className="d2-sticky-header flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 shrink-0"
        >
          <div className="min-w-0 flex flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <img
                src="/logo.png"
                alt="JyotishaSutra AI"
                className="w-5 h-5 object-contain rounded-md shrink-0"
              />
              <span
                className="font-display text-base sm:text-lg font-bold italic tracking-tight leading-none"
                style={{ color: 'var(--d2-primary)' }}
              >
                JyotishaSutra AI
              </span>
              {showHeaderVitals && (
                <>
                  <span style={{ color: 'var(--d2-border)' }} aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => setShowDetailsPopover((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer transition-all"
                    style={{
                      backgroundColor: showDetailsPopover ? 'var(--d2-primary-soft)' : 'var(--d2-bg-card)',
                      borderColor: 'var(--d2-border)',
                      color: 'var(--d2-text-secondary)',
                    }}
                    aria-expanded={showDetailsPopover}
                  >
                    <span>Chart details</span>
                    <span className="material-symbols-outlined text-sm leading-none">
                      {showDetailsPopover ? 'expand_less' : 'expand_more'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenPricing}
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold cursor-pointer transition-all"
                    style={{
                      backgroundColor: 'var(--d2-accent-soft)',
                      borderColor: 'var(--d2-accent-border)',
                      color: 'var(--d2-text-main)',
                    }}
                  >
                    {tierInfo.label}
                  </button>
                </>
              )}
            </div>

            {/* Crisp Balanced Greeting / Tab Title Line */}
            <h1
              className="d2-display text-2xl xl:text-[26px] font-bold leading-tight truncate"
              style={{ color: 'var(--d2-text-main)' }}
            >
              {isOverview
                ? `Welcome, ${displayName}`
                : `${activeTabMeta?.label || 'Module'} · ${displayName}`}
            </h1>

            {/* Expandable Secondary Details Popover */}
            {showDetailsPopover && (
              <div
                className="mt-2 p-4 rounded-3xl border grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm lg:absolute lg:top-full lg:left-0 lg:z-40 lg:w-[620px]"
                style={{
                  backgroundColor: 'var(--d2-bg-card)',
                  borderColor: 'var(--d2-border)',
                  boxShadow: 'var(--d2-shadow-elevated)',
                }}
              >
                <div>
                  <div className="text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
                    Birth Details
                  </div>
                  <div className="text-sm font-semibold mt-0.5" style={{ color: 'var(--d2-text-main)' }}>
                    {birthData?.dateOfBirth || '—'}{' '}
                    {birthData?.timeOfBirth ? `· ${birthData.timeOfBirth}` : ''}
                  </div>
                  <div className="text-xs truncate" style={{ color: 'var(--d2-text-secondary)' }}>
                    {birthData?.placeName || 'Saved chart'}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
                    Lucky Color & Number
                  </div>
                  <div className="text-sm font-semibold mt-0.5" style={{ color: 'var(--d2-text-main)' }}>
                    {lucky.color} · #{lucky.number}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--d2-text-secondary)' }}>
                    {lucky.day} · {lucky.element}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
                    System & Plan
                  </div>
                  <div className="text-sm font-semibold mt-0.5" style={{ color: 'var(--d2-text-main)' }}>
                    Sidereal Lahiri
                  </div>
                  <button
                    type="button"
                    onClick={onOpenPricing}
                    className="text-xs font-semibold cursor-pointer hover:underline"
                    style={{ color: 'var(--d2-primary)' }}
                  >
                    {tierInfo.label} Plan · Upgrade
                  </button>
                </div>
                <div className="flex flex-col justify-between items-start sm:items-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDetailsPopover(false)}
                    className="text-xs font-semibold cursor-pointer"
                    style={{ color: 'var(--d2-text-secondary)' }}
                  >
                    Close
                  </button>
                  {FEATURE_FLAGS.enableDownloadPdf && (
                    <button
                      type="button"
                      onClick={handleExportPdf}
                      disabled={isExporting}
                      className="px-3 py-1 rounded-full text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: 'var(--d2-primary-soft)',
                        color: 'var(--d2-primary)',
                      }}
                    >
                      {isExporting ? 'Exporting...' : 'Export PDF'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right side: slim vitals pill bar + quick utility pills (sub-tabs) OR utility pills (Home) */}
          {showHeaderVitals ? (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div
                className="grid grid-cols-2 sm:inline-flex items-stretch rounded-2xl border overflow-hidden"
                style={{
                  backgroundColor: isScrolled ? 'rgba(255, 255, 255, 0.85)' : 'var(--d2-bg-card)',
                  borderColor: 'var(--d2-border)',
                }}
              >
                <div className="px-3 py-1.5 border-b sm:border-b-0 border-r" style={{ borderColor: 'var(--d2-border-subtle)' }}>
                  <div className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--d2-text-secondary)' }}>
                    Lagna
                  </div>
                  <div className="text-xs font-bold whitespace-nowrap" style={{ color: 'var(--d2-text-main)' }}>
                    {shortSignName(meta.ascendant_sign)}
                  </div>
                </div>

                <div className="px-3 py-1.5 border-b sm:border-b-0 sm:border-r" style={{ borderColor: 'var(--d2-border-subtle)' }}>
                  <div className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--d2-text-secondary)' }}>
                    Moon
                  </div>
                  <div className="text-xs font-bold whitespace-nowrap" style={{ color: 'var(--d2-text-main)' }}>
                    {shortSignName(meta.moon_sign)}
                  </div>
                </div>

                <div className="px-3 py-1.5 border-r" style={{ borderColor: 'var(--d2-border-subtle)' }}>
                  <div className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--d2-text-secondary)' }}>
                    Nakshatra
                  </div>
                  <div className="text-xs font-bold whitespace-nowrap" style={{ color: 'var(--d2-text-main)' }}>
                    {meta.nakshatra} ({meta.pada})
                  </div>
                </div>

                <div
                  className="px-3 py-1.5"
                  style={{ backgroundColor: 'var(--d2-accent-soft)' }}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wide" style={{ color: 'var(--d2-tile-gold-sub)' }}>
                    Dasha
                  </div>
                  <div className="text-xs font-bold whitespace-nowrap" style={{ color: 'var(--d2-text-main)' }}>
                    {dashaLabel}
                  </div>
                </div>
              </div>

              {onOpenProfile && (
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-2xl border text-xs font-semibold cursor-pointer transition-all hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--d2-primary-soft)',
                    borderColor: 'var(--d2-border)',
                    color: 'var(--d2-primary)',
                  }}
                  title="Switch birth profile"
                >
                  <span className="material-symbols-outlined text-sm leading-none">swap_horiz</span>
                  <span className="hidden sm:inline max-w-[95px] truncate">{displayName}</span>
                </button>
              )}

              {FEATURE_FLAGS.enableDownloadPdf && (
                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={isExporting}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-2xl border text-xs font-semibold cursor-pointer transition-all disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--d2-bg-card)',
                    borderColor: 'var(--d2-border)',
                    color: 'var(--d2-text-main)',
                  }}
                  title="Download Astrology PDF Report"
                  aria-label="Download Astrology PDF Report"
                >
                  <span className="material-symbols-outlined text-sm leading-none" style={{ color: 'var(--d2-primary)' }}>
                    download
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isAdminEmail(user?.email) && (
                <Link
                  to="/admin/campaigns"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-bold no-underline transition-all"
                  style={{
                    backgroundColor: 'var(--d2-bg-card)',
                    borderColor: 'var(--d2-border)',
                    color: 'var(--d2-primary)',
                  }}
                >
                  <span className="material-symbols-outlined text-sm leading-none">tune</span>
                  <span>Admin</span>
                </Link>
              )}

              {FEATURE_FLAGS.enableDownloadPdf && (
                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={isExporting}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold cursor-pointer transition-all disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--d2-bg-card)',
                    borderColor: 'var(--d2-border)',
                    color: 'var(--d2-text-main)',
                  }}
                >
                  <span className="material-symbols-outlined text-sm leading-none" style={{ color: 'var(--d2-primary)' }}>
                    download
                  </span>
                  <span>{isExporting ? 'Exporting...' : 'PDF Report'}</span>
                </button>
              )}

              {onOpenProfile && (
                <button
                  type="button"
                  onClick={onOpenProfile}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold cursor-pointer transition-all"
                  style={{
                    backgroundColor: 'var(--d2-primary-soft)',
                    borderColor: 'var(--d2-border)',
                    color: 'var(--d2-primary)',
                  }}
                  title="Switch birth profile"
                >
                  <span className="material-symbols-outlined text-sm leading-none">swap_horiz</span>
                  <span className="max-w-[110px] truncate">{displayName}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenPricing}
                className="inline-flex items-center px-3.5 py-2 rounded-full border text-xs font-bold cursor-pointer transition-all"
                style={{
                  backgroundColor: 'var(--d2-accent-soft)',
                  borderColor: 'var(--d2-accent-border)',
                  color: 'var(--d2-text-main)',
                }}
              >
                {tierInfo.label}
              </button>

              {isPreview && (
                <span
                  className="px-3.5 py-2 rounded-full text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--d2-accent)',
                    color: 'var(--d2-text-main)',
                  }}
                >
                  Admin Preview
                </span>
              )}
            </div>
          )}
        </header>

        {/* Page Content */}
        {children}
      </main>

      {/* Mobile Bottom Bar: 4 Main Items + More */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t px-2 py-1.5 grid grid-cols-5 gap-1 rounded-t-3xl"
        style={{
          backgroundColor: 'var(--d2-bg-card)',
          borderColor: 'var(--d2-border)',
          boxShadow: '0 -6px 24px rgba(31, 27, 58, 0.06)',
        }}
      >
        {mobilePrimaryItems.map((item) => {
          const isActive = item.id === activeTab
          const route = TAB_TO_ROUTE_MAP[item.id]
          const to = route ? `/dashboard/${route}` : '/dashboard'
          return (
            <Link
              key={item.id}
              to={to}
              className="flex flex-col items-center justify-center py-1.5 rounded-2xl no-underline transition-colors"
              style={{
                backgroundColor: isActive ? 'var(--d2-primary-soft)' : 'transparent',
                color: isActive ? 'var(--d2-primary)' : 'var(--d2-text-secondary)',
              }}
            >
              <span
                className="material-symbols-outlined text-xl"
                style={{ fontVariationSettings: isActive ? "'FILL' 1" : "'FILL' 0" }}
              >
                {item.icon}
              </span>
              <span className="text-xs font-semibold leading-tight mt-0.5">{item.label}</span>
            </Link>
          )
        })}

        <button
          type="button"
          onClick={() => setShowMoreMobile((prev) => !prev)}
          className="flex flex-col items-center justify-center py-1.5 rounded-2xl cursor-pointer transition-colors"
          style={{
            backgroundColor:
              showMoreMobile || !MOBILE_PRIMARY_IDS.includes(activeTab)
                ? 'var(--d2-primary-soft)'
                : 'transparent',
            color:
              showMoreMobile || !MOBILE_PRIMARY_IDS.includes(activeTab)
                ? 'var(--d2-primary)'
                : 'var(--d2-text-secondary)',
          }}
        >
          <span className="material-symbols-outlined text-xl">more_horiz</span>
          <span className="text-xs font-semibold leading-tight mt-0.5">More</span>
        </button>
      </nav>

      {/* Mobile "More" Sheet */}
      {showMoreMobile && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center"
          style={{ backgroundColor: 'rgba(31, 27, 58, 0.45)' }}
          onClick={() => setShowMoreMobile(false)}
        >
          <div
            className="w-full max-h-[82vh] overflow-y-auto rounded-t-[28px] p-5 border-t space-y-4"
            style={{
              backgroundColor: 'var(--d2-bg-card)',
              borderColor: 'var(--d2-border)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="d2-display text-lg font-bold" style={{ color: 'var(--d2-text-main)' }}>
                All Modules
              </h3>
              <button
                type="button"
                onClick={() => setShowMoreMobile(false)}
                className="px-3 py-1 rounded-full border cursor-pointer text-xs font-semibold"
                style={{ borderColor: 'var(--d2-border)', color: 'var(--d2-text-secondary)' }}
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {mobileMoreItems.map((item) => {
                const route = TAB_TO_ROUTE_MAP[item.id]
                const to = route ? `/dashboard/${route}` : '/dashboard'
                const isActive = item.id === activeTab
                return (
                  <Link
                    key={item.id}
                    to={to}
                    onClick={() => setShowMoreMobile(false)}
                    className="flex items-center gap-2.5 p-3 rounded-2xl border no-underline text-sm font-semibold"
                    style={{
                      backgroundColor: isActive ? 'var(--d2-primary)' : 'var(--d2-bg-subtle)',
                      borderColor: 'var(--d2-border)',
                      color: isActive ? 'var(--d2-text-on-primary)' : 'var(--d2-text-main)',
                    }}
                  >
                    <span
                      className="material-symbols-outlined text-lg"
                      style={{ color: isActive ? 'var(--d2-text-on-primary)' : 'var(--d2-primary)' }}
                    >
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </Link>
                )
              })}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t" style={{ borderColor: 'var(--d2-border)' }}>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMobile(false)
                  onOpenProfile?.()
                }}
                className="py-2.5 px-3 rounded-2xl border text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--d2-bg-card)',
                  borderColor: 'var(--d2-border)',
                  color: 'var(--d2-text-main)',
                }}
              >
                Profile
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMobile(false)
                  setIsExpertModalOpen(true)
                }}
                className="py-2.5 px-3 rounded-2xl border text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--d2-accent-soft)',
                  borderColor: 'var(--d2-accent-border)',
                  color: 'var(--d2-text-main)',
                }}
              >
                Expert
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMoreMobile(false)
                  window.dispatchEvent(new CustomEvent('jyotishasutra:open-feedback'))
                }}
                className="py-2.5 px-3 rounded-2xl border text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--d2-primary-soft)',
                  borderColor: 'var(--d2-border)',
                  color: 'var(--d2-primary)',
                }}
              >
                Feedback
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Expert Consultation Modal */}
      <ExpertConsultationModal
        isOpen={isExpertModalOpen}
        onClose={() => setIsExpertModalOpen(false)}
      />
    </div>
  )
}

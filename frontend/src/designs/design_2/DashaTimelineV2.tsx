import { useEffect, useMemo, useState } from 'react'

export interface AntardashaItemV2 {
  planet: string
  planet_name: string
  combination: string
  start_date: string
  end_date: string
  duration_years: number
  progress: number
  days_remaining: number
  remaining_formatted: string
  status: 'completed' | 'current' | 'upcoming'
  color: string
  icon: string
}

export interface MahadashaItemV2 {
  planet: string
  planet_name: string
  sanskrit_name: string
  start_date: string
  end_date: string
  duration_years: number
  total_mahadasha_years: number
  color: string
  bg: string
  border: string
  icon: string
  themes: string[]
  status: 'completed' | 'current' | 'upcoming'
  progress?: number
  days_remaining?: number
  remaining_formatted?: string
  antardashas: AntardashaItemV2[]
}

export interface DashaPackageV2 {
  current_mahadasha: {
    planet: string
    planet_name: string
    start_date: string
    end_date: string
    duration_years: number
    progress: number
    days_remaining: number
    remaining_formatted: string
    color: string
    icon: string
  }
  current_antardasha: AntardashaItemV2 | null
  current_pratyantardasha?: {
    planet: string
    planet_name: string
    start_date: string
    end_date: string
    status: string
    color: string
  } | null
  next_mahadasha: {
    planet: string
    planet_name: string
    start_date: string
    end_date: string
    duration_years: number
    color: string
    icon: string
    themes: string[]
  }
  statistics: {
    completed_count: number
    current_mahadasha_name: string
    upcoming_count: number
    current_age: number
    years_remaining_current: number
  }
  timeline: MahadashaItemV2[]
  ai_interpretation?: {
    summary: string
    mahadasha_name: string
    antardasha_name: string
    focus_areas: {
      career: string
      relationships: string
      health: string
      spiritual: string
    }
    challenges: string[]
    opportunities: string[]
  }
  year_lookup?: {
    target_year: number
    mahadasha: {
      planet: string
      planet_name: string
      start_date: string
      end_date: string
      color: string
    }
    antardasha?: {
      planet: string
      planet_name: string
      combination: string
      start_date: string
      end_date: string
      color: string
    }
  } | null
}

interface DashaTimelineV2Props {
  data: DashaPackageV2
  expandedPlanet: string | null
  setExpandedPlanet: (planet: string | null) => void
  onOpenFullReport?: () => void
  isFullReportOpen?: boolean
}

function extractYear(dateStr: string): string {
  const match = dateStr?.match(/\b(\d{4})\b/)
  return match ? match[1] : dateStr
}

function getPlanetMaterialIcon(planet: string): string {
  const key = (planet || '').toLowerCase()
  switch (key) {
    case 'sun':
      return 'wb_sunny'
    case 'moon':
      return 'dark_mode'
    case 'mars':
      return 'local_fire_department'
    case 'mercury':
      return 'psychology'
    case 'jupiter':
      return 'workspace_premium'
    case 'venus':
      return 'favorite'
    case 'saturn':
      return 'shield'
    case 'rahu':
      return 'blur_on'
    case 'ketu':
      return 'explore'
    default:
      return 'auto_awesome'
  }
}

function formatDurationShort(durationYears: number): string {
  if (!Number.isFinite(durationYears) || durationYears <= 0) return '—'
  if (durationYears >= 1.5) return `${durationYears.toFixed(1)}y`
  return `${Math.round(durationYears * 12 * 10) / 10}m`
}

const ANTAR_BADGE_PALETTES = [
  { bg: 'var(--d2-primary-soft)', ink: 'var(--d2-primary)' },
  { bg: 'var(--d2-tile-blush-bg)', ink: 'var(--d2-tile-blush-icon)' },
  { bg: 'var(--d2-success-bg)', ink: 'var(--d2-success)' },
  { bg: 'var(--d2-accent-soft)', ink: 'var(--d2-amber)' },
]

export default function DashaTimelineV2({
  data,
  expandedPlanet,
  setExpandedPlanet,
  onOpenFullReport,
  isFullReportOpen = false,
}: DashaTimelineV2Props) {
  const {
    current_mahadasha,
    current_antardasha,
    current_pratyantardasha,
    next_mahadasha,
    statistics,
    timeline,
  } = data

  const totalCycleYears = timeline.reduce((acc, item) => acc + item.duration_years, 0) || 120
  const selectedMahadasha =
    timeline.find((item) => item.planet === expandedPlanet) ||
    timeline.find((item) => item.status === 'current') ||
    timeline[0]

  const [selectedAntarKey, setSelectedAntarKey] = useState<string>('')

  const antars = selectedMahadasha?.antardashas || []
  const defaultAntar = useMemo(() => {
    return antars.find((ad) => ad.status === 'current') || antars[0] || null
  }, [antars])

  useEffect(() => {
    setSelectedAntarKey(defaultAntar?.combination || '')
  }, [selectedMahadasha?.planet, defaultAntar?.combination])

  const activeAntarDetail =
    antars.find((ad) => ad.combination === selectedAntarKey) || defaultAntar

  const completedLabel = `${statistics.completed_count} / ${timeline.length}`

  // Concentric SVG ring dash offsets (circumference = 2 * pi * r)
  const mahaPct = Math.min(100, Math.max(4, current_mahadasha.progress || 0))
  const antarPct = Math.min(100, Math.max(4, current_antardasha?.progress || 0))
  const pratyPct = 68

  const mahaCirc = 2 * Math.PI * 74
  const antarCirc = 2 * Math.PI * 57
  const pratyCirc = 2 * Math.PI * 41

  const openChatbotSafely = undefined
  void openChatbotSafely

  return (
    <div className="space-y-2">
      {/* ROW 1: Visual Hero Bento (Deep Sapphire Blue + Nested Orbital Rings + 4 Color-Blocked Stat Tiles) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch">
        {/* Left 8 Cols: Deep Sapphire Hero Card */}
        <div
          className="lg:col-span-8 rounded-[22px] p-3 sm:p-3.5 relative overflow-hidden flex items-center"
          style={{
            backgroundColor: 'var(--d2-tile-royal-bg)',
            color: 'var(--d2-tile-royal-ink)',
            boxShadow: 'var(--d2-shadow-card)',
          }}
        >
          {/* Ambient radial highlights */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 w-60 h-60 rounded-full opacity-30 blur-3xl"
            style={{ backgroundColor: 'var(--d2-primary)' }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-12 w-52 h-52 rounded-full opacity-20 blur-3xl"
            style={{ backgroundColor: 'var(--d2-accent)' }}
          />

          <div className="relative z-10 w-full flex flex-col sm:flex-row items-center gap-3.5">
            {/* Concentric Orbital Rings SVG */}
            <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 180 180" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle cx="90" cy="90" r="74" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="11" />
                <circle
                  cx="90"
                  cy="90"
                  r="74"
                  fill="none"
                  stroke="var(--d2-accent)"
                  strokeWidth="11"
                  strokeLinecap="round"
                  strokeDasharray={mahaCirc}
                  strokeDashoffset={mahaCirc * (1 - mahaPct / 100)}
                />

                <circle cx="90" cy="90" r="57" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="9" />
                <circle
                  cx="90"
                  cy="90"
                  r="57"
                  fill="none"
                  stroke="var(--d2-primary-soft)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={antarCirc}
                  strokeDashoffset={antarCirc * (1 - antarPct / 100)}
                />

                <circle cx="90" cy="90" r="41" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="8" />
                <circle
                  cx="90"
                  cy="90"
                  r="41"
                  fill="none"
                  stroke="var(--d2-success-border)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={pratyCirc}
                  strokeDashoffset={pratyCirc * (1 - pratyPct / 100)}
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center border"
                  style={{
                    backgroundColor: 'rgba(255, 200, 61, 0.16)',
                    borderColor: 'rgba(255, 200, 61, 0.55)',
                    color: 'var(--d2-tile-royal-icon)',
                  }}
                >
                  <span className="material-symbols-outlined text-[14px] leading-none">
                    {getPlanetMaterialIcon(current_mahadasha.planet)}
                  </span>
                </div>
                <span
                  className="text-[10px] font-bold tracking-wide leading-tight mt-0.5"
                  style={{ color: 'var(--d2-tile-royal-icon)' }}
                >
                  {current_mahadasha.progress}%
                </span>
              </div>
            </div>

            {/* Hero Title + 3 Nested Level Pills */}
            <div className="flex-1 w-full min-w-0 text-center sm:text-left">
              <div
                className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold mb-2"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.12)',
                  color: 'var(--d2-tile-royal-icon)',
                }}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: 'var(--d2-tile-royal-icon)' }}
                />
                <span>
                  Active Mahadasha · {extractYear(current_mahadasha.start_date)}–{extractYear(current_mahadasha.end_date)}
                </span>
              </div>

              <h2 className="d2-display text-2xl sm:text-[28px] font-bold tracking-tight text-white truncate leading-tight">
                {current_mahadasha.planet_name} Mahadasha
              </h2>

              <div className="mt-2 grid grid-cols-3 gap-2">
                <div
                  className="rounded-2xl px-3 py-2 text-left border"
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.1)',
                    borderColor: 'rgba(255,255,255,0.12)',
                  }}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/75">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--d2-accent)' }} />
                    <span>Maha</span>
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5 truncate">
                    {current_mahadasha.planet_name}
                  </div>
                  <div className="text-[11px] font-medium truncate" style={{ color: 'var(--d2-tile-royal-icon)' }}>
                    {current_mahadasha.remaining_formatted} left
                  </div>
                </div>

                <div
                  className="rounded-2xl px-3 py-2 text-left border"
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.1)',
                    borderColor: 'rgba(255,255,255,0.12)',
                  }}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/75">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--d2-primary-soft)' }} />
                    <span>Antar</span>
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5 truncate">
                    {current_antardasha?.planet_name || '—'}
                  </div>
                  <div className="text-[11px] font-medium truncate" style={{ color: 'var(--d2-tile-royal-sub)' }}>
                    {current_antardasha ? `${current_antardasha.remaining_formatted} left` : 'Active'}
                  </div>
                </div>

                <div
                  className="rounded-2xl px-3 py-2 text-left border"
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.1)',
                    borderColor: 'rgba(255,255,255,0.12)',
                  }}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/75">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--d2-success-border)' }} />
                    <span>Pratyantar</span>
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5 truncate">
                    {current_pratyantardasha?.planet_name || '—'}
                  </div>
                  <div className="text-[11px] font-medium truncate" style={{ color: 'var(--d2-success-border)' }}>
                    {current_pratyantardasha?.end_date ? `Until ${current_pratyantardasha.end_date}` : 'Aligned'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right 4 Cols: 2x2 Color-Blocked Stat Tiles (Blue, Mint, Gold, Blush Pink) */}
        <div className="lg:col-span-4 grid grid-cols-2 gap-2">
          {/* Tile 1: Sky Blue */}
          <div
            className="rounded-[20px] p-3 flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--d2-tile-lavender-bg)',
              boxShadow: 'var(--d2-shadow-card)',
            }}
          >
            <div
              className="w-7 h-7 rounded-xl flex items-center justify-center"
              style={{
                backgroundColor: 'rgba(255,255,255,0.85)',
                color: 'var(--d2-primary)',
              }}
            >
              <span className="material-symbols-outlined text-[16px]">hourglass_top</span>
            </div>
            <div className="mt-1.5">
              <div className="text-lg sm:text-xl font-bold leading-none" style={{ color: 'var(--d2-tile-lavender-ink)' }}>
                {statistics.years_remaining_current}y
              </div>
              <div className="text-xs font-medium mt-0.5" style={{ color: 'var(--d2-tile-lavender-sub)' }}>
                Remaining
              </div>
            </div>
          </div>

          {/* Tile 2: Soft Mint */}
          <div
            className="rounded-[20px] p-3 flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--d2-tile-mint-bg)',
              boxShadow: 'var(--d2-shadow-card)',
            }}
          >
            <div
              className="w-7 h-7 rounded-xl flex items-center justify-center"
              style={{
                backgroundColor: 'rgba(255,255,255,0.85)',
                color: 'var(--d2-tile-mint-icon)',
              }}
            >
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
            </div>
            <div className="mt-1.5">
              <div className="text-lg sm:text-xl font-bold leading-none" style={{ color: 'var(--d2-tile-mint-ink)' }}>
                {completedLabel}
              </div>
              <div className="text-xs font-medium mt-0.5" style={{ color: 'var(--d2-tile-mint-sub)' }}>
                Cycles Done
              </div>
            </div>
          </div>

          {/* Tile 3: Warm Gold Interactive Button -> jump to Next Mahadasha */}
          <button
            type="button"
            onClick={() => setExpandedPlanet(next_mahadasha.planet)}
            className="rounded-[20px] p-3 flex flex-col justify-between text-left transition-all hover:-translate-y-0.5 cursor-pointer"
            style={{
              backgroundColor: 'var(--d2-tile-gold-bg)',
              boxShadow: 'var(--d2-shadow-card)',
            }}
            title={`Inspect upcoming ${next_mahadasha.planet_name} Mahadasha`}
          >
            <div className="flex items-center justify-between w-full">
              <div
                className="w-7 h-7 rounded-xl flex items-center justify-center"
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.08)',
                  color: 'var(--d2-tile-gold-sub)',
                }}
              >
                <span className="material-symbols-outlined text-[16px]">
                  {getPlanetMaterialIcon(next_mahadasha.planet)}
                </span>
              </div>
              <span className="material-symbols-outlined text-[16px]" style={{ color: 'var(--d2-tile-gold-sub)' }}>
                arrow_outward
              </span>
            </div>
            <div className="mt-1.5">
              <div className="text-lg sm:text-xl font-bold leading-none truncate" style={{ color: 'var(--d2-tile-gold-ink)' }}>
                {next_mahadasha.planet_name}
              </div>
              <div className="text-xs font-medium mt-0.5 truncate" style={{ color: 'var(--d2-tile-gold-sub)' }}>
                Next · {extractYear(next_mahadasha.start_date)}
              </div>
            </div>
          </button>

          {/* Tile 4: Soft Blush Pink */}
          <div
            className="rounded-[20px] p-3 flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--d2-tile-blush-bg)',
              boxShadow: 'var(--d2-shadow-card)',
            }}
          >
            <div
              className="w-7 h-7 rounded-xl flex items-center justify-center"
              style={{
                backgroundColor: 'rgba(255,255,255,0.85)',
                color: 'var(--d2-tile-blush-icon)',
              }}
            >
              <span className="material-symbols-outlined text-[16px]">local_fire_department</span>
            </div>
            <div className="mt-1.5">
              <div className="text-lg sm:text-xl font-bold leading-none" style={{ color: 'var(--d2-tile-blush-ink)' }}>
                {statistics.current_age}y
              </div>
              <div className="text-xs font-medium mt-0.5" style={{ color: 'var(--d2-tile-blush-sub)' }}>
                Current Age
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ROW 2: Interactive 120-Year Life Timeline */}
      <section className="d2-card p-2.5 sm:p-3 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="d2-display text-lg font-bold" style={{ color: 'var(--d2-text-main)' }}>
              120-Year Life Timeline
            </h3>
            <span
              className="hidden sm:inline-block text-xs px-2.5 py-0.5 rounded-full font-medium"
              style={{
                backgroundColor: 'var(--d2-bg-page)',
                color: 'var(--d2-text-secondary)',
              }}
            >
              Tap any planet to explore
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--d2-success)' }} />
              Done
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--d2-accent)' }} />
              Active
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--d2-primary)' }} />
              Selected
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--d2-border)' }} />
              Upcoming
            </span>
          </div>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap gap-1.5 w-full">
          {timeline.map((item) => {
            const isSelected = selectedMahadasha?.planet === item.planet
            const isActive = item.status === 'current'
            const isDone = item.status === 'completed'
            const startYr = extractYear(item.start_date)
            const endYr = extractYear(item.end_date).slice(-2)
            const growWeight = Math.max((item.duration_years / totalCycleYears) * 100, 9)

            return (
              <button
                key={item.planet}
                type="button"
                onClick={() => setExpandedPlanet(item.planet)}
                style={{
                  flexGrow: growWeight,
                  backgroundColor: isSelected
                    ? 'var(--d2-primary)'
                    : isActive
                      ? 'var(--d2-tile-gold-bg)'
                      : isDone
                        ? 'var(--d2-success-bg)'
                        : 'var(--d2-bg-subtle)',
                  color: isSelected
                    ? 'var(--d2-text-on-primary)'
                    : isDone
                      ? 'var(--d2-success)'
                      : 'var(--d2-text-main)',
                  borderColor: isSelected
                    ? 'var(--d2-primary)'
                    : isActive
                      ? 'var(--d2-accent-border)'
                      : 'var(--d2-border-subtle)',
                  boxShadow: isSelected ? 'var(--d2-shadow-pill)' : 'none',
                }}
                className={`rounded-2xl px-2.5 py-1 text-left transition-all cursor-pointer min-w-[80px] border ${
                  isSelected ? 'scale-[1.01]' : 'hover:-translate-y-0.5'
                }`}
                title={`${item.planet_name} (${item.start_date} – ${item.end_date})`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold truncate">{item.planet_name}</span>
                  {isActive && (
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: isSelected ? 'var(--d2-accent)' : 'var(--d2-coral)',
                      }}
                    />
                  )}
                  {isDone && !isSelected && (
                    <span className="material-symbols-outlined text-[13px] leading-none shrink-0">
                      check
                    </span>
                  )}
                </div>
                <div
                  className="text-[11px] font-medium mt-0.5 truncate"
                  style={{
                    color: isSelected
                      ? 'rgba(255,255,255,0.86)'
                      : isDone
                        ? 'var(--d2-success)'
                        : 'var(--d2-text-secondary)',
                  }}
                >
                  {startYr}–{endYr}
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* ROW 3: Selected Planet 3x3 Sub-Periods Grid (Left 8) + Clutter-Free Horoscope Action Card (Right 4) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch">
        {/* Left 8 Cols: Antardasha 3x3 Visual Bento Grid */}
        {selectedMahadasha && (
          <div className="lg:col-span-8 d2-card p-3 sm:p-3.5 flex flex-col justify-between gap-2">
            <div>
              {/* Selected Planet Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border"
                    style={{
                      backgroundColor:
                        selectedMahadasha.status === 'current'
                          ? 'var(--d2-tile-gold-bg)'
                          : selectedMahadasha.status === 'completed'
                            ? 'var(--d2-success-bg)'
                            : 'var(--d2-primary-soft)',
                      borderColor: 'var(--d2-border)',
                      color:
                        selectedMahadasha.status === 'completed'
                          ? 'var(--d2-success)'
                          : selectedMahadasha.status === 'current'
                            ? 'var(--d2-tile-gold-sub)'
                            : 'var(--d2-primary)',
                    }}
                  >
                    <span className="material-symbols-outlined text-xl">
                      {getPlanetMaterialIcon(selectedMahadasha.planet)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="d2-display text-xl font-bold truncate" style={{ color: 'var(--d2-text-main)' }}>
                        {selectedMahadasha.planet_name} ({selectedMahadasha.sanskrit_name})
                      </h3>
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-bold capitalize"
                        style={{
                          backgroundColor:
                            selectedMahadasha.status === 'current'
                              ? 'var(--d2-tile-gold-bg)'
                              : selectedMahadasha.status === 'completed'
                                ? 'var(--d2-success-bg)'
                                : 'var(--d2-primary-soft)',
                          color:
                            selectedMahadasha.status === 'completed'
                              ? 'var(--d2-success)'
                              : selectedMahadasha.status === 'current'
                                ? 'var(--d2-text-main)'
                                : 'var(--d2-primary)',
                        }}
                      >
                        {selectedMahadasha.status === 'current' ? 'Active' : selectedMahadasha.status}
                      </span>
                    </div>
                    <p className="text-xs mt-0.5 font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
                      {selectedMahadasha.start_date} – {selectedMahadasha.end_date} · {selectedMahadasha.duration_years} Years
                    </p>
                  </div>
                </div>

                {/* 3 Compact Theme Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {selectedMahadasha.themes.slice(0, 3).map((theme, idx) => {
                    const pal = ANTAR_BADGE_PALETTES[idx % 3]
                    return (
                      <span
                        key={theme}
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                        style={{ backgroundColor: pal.bg, color: pal.ink }}
                      >
                        {theme}
                      </span>
                    )
                  })}
                </div>
              </div>

              {/* 3x3 Visual Sub-Periods Tiles */}
              {antars.length === 0 ? (
                <div
                  className="rounded-2xl border p-6 text-center text-xs"
                  style={{
                    backgroundColor: 'var(--d2-bg-page)',
                    borderColor: 'var(--d2-border-subtle)',
                    color: 'var(--d2-text-secondary)',
                  }}
                >
                  Detailed Antardasha breakdown for {selectedMahadasha.planet_name} will appear when loaded.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {antars.map((ad, idx) => {
                    const isCurrent = ad.status === 'current'
                    const isSelectedTile = activeAntarDetail?.combination === ad.combination
                    const pal = ANTAR_BADGE_PALETTES[idx % ANTAR_BADGE_PALETTES.length]
                    const durShort = formatDurationShort(ad.duration_years)

                    return (
                      <button
                        key={ad.combination}
                        type="button"
                        onClick={() => setSelectedAntarKey(ad.combination)}
                        className="rounded-2xl px-2.5 py-2 text-left flex flex-col justify-between min-h-[48px] border-2 transition-all cursor-pointer hover:-translate-y-0.5"
                        style={{
                          backgroundColor: isSelectedTile
                            ? 'var(--d2-tile-royal-bg)'
                            : isCurrent
                              ? 'var(--d2-tile-gold-bg)'
                              : 'var(--d2-bg-page)',
                          borderColor: isSelectedTile
                            ? 'var(--d2-tile-royal-bg)'
                            : isCurrent
                              ? 'var(--d2-accent-border)'
                              : 'var(--d2-border-subtle)',
                          color: isSelectedTile ? 'var(--d2-tile-royal-ink)' : 'var(--d2-text-main)',
                          boxShadow: isSelectedTile ? 'var(--d2-shadow-card)' : 'none',
                        }}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span
                            className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: isSelectedTile ? 'rgba(255,255,255,0.16)' : pal.bg,
                              color: isSelectedTile ? 'var(--d2-tile-royal-icon)' : pal.ink,
                            }}
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              {getPlanetMaterialIcon(ad.planet)}
                            </span>
                          </span>
                          <span
                            className="text-[11px] font-bold"
                            style={{
                              color: isSelectedTile
                                ? 'var(--d2-tile-royal-icon)'
                                : 'var(--d2-text-secondary)',
                            }}
                          >
                            {durShort}
                          </span>
                        </div>

                        <div className="mt-1 flex items-center justify-between gap-1.5">
                          <span className="text-xs font-bold truncate">{ad.combination}</span>
                          {isCurrent && (
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{
                                backgroundColor: isSelectedTile ? 'var(--d2-accent)' : 'var(--d2-coral)',
                              }}
                            />
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Selected Antardasha Micro-Bar */}
            {activeAntarDetail && (
              <div
                className="rounded-xl border px-3 py-1.5 flex flex-wrap items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--d2-bg-page)',
                  borderColor: 'var(--d2-border)',
                }}
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor:
                        activeAntarDetail.status === 'current'
                          ? 'var(--d2-coral)'
                          : 'var(--d2-primary)',
                    }}
                  />
                  <span className="text-xs sm:text-sm font-bold" style={{ color: 'var(--d2-text-main)' }}>
                    {activeAntarDetail.combination}
                  </span>
                  <span className="text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
                    {activeAntarDetail.start_date} → {activeAntarDetail.end_date}
                  </span>
                </div>

                <span className="text-xs font-semibold" style={{ color: 'var(--d2-primary)' }}>
                  {activeAntarDetail.status === 'current'
                    ? `Active (${activeAntarDetail.progress}% · ${activeAntarDetail.remaining_formatted} left)`
                    : activeAntarDetail.status === 'completed'
                      ? `Completed · ${formatDurationShort(activeAntarDetail.duration_years)}`
                      : `Upcoming · ${formatDurationShort(activeAntarDetail.duration_years)}`}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Right 4 Cols: Clutter-Free Horoscope Action Card */}
        <div className="lg:col-span-4 flex flex-col">
          <div
            className="rounded-[22px] p-3.5 flex-1 flex flex-col justify-between border"
            style={{
              backgroundColor: 'var(--d2-bg-ai)',
              borderColor: 'var(--d2-border)',
              boxShadow: 'var(--d2-shadow-card)',
            }}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                  style={{
                    backgroundColor: 'var(--d2-bg-card)',
                    color: 'var(--d2-primary)',
                  }}
                >
                  Full Analysis
                </span>
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--d2-tile-royal-bg)',
                    color: 'var(--d2-tile-royal-icon)',
                  }}
                >
                  <span className="material-symbols-outlined text-[18px]">article</span>
                </div>
              </div>

              <h3
                className="d2-display text-xl font-bold leading-snug"
                style={{ color: 'var(--d2-text-main)' }}
              >
                {selectedMahadasha?.planet_name || current_mahadasha.planet_name} Dasha Horoscope
              </h3>

              {/* 3 Quick Report Action Chips */}
              <div className="mt-2.5 space-y-1.5">
                {[
                  {
                    label: 'House Activations',
                    icon: 'auto_awesome',
                    iconBg: 'var(--d2-tile-blush-bg)',
                    iconColor: 'var(--d2-tile-blush-icon)',
                  },
                  {
                    label: 'Career & Wealth',
                    icon: 'work_outline',
                    iconBg: 'var(--d2-tile-gold-bg)',
                    iconColor: 'var(--d2-tile-gold-sub)',
                  },
                  {
                    label: 'Vedic Remedies',
                    icon: 'spa',
                    iconBg: 'var(--d2-success-bg)',
                    iconColor: 'var(--d2-success)',
                  },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={onOpenFullReport}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-2xl border transition-all cursor-pointer text-left hover:-translate-y-0.5"
                    style={{
                      backgroundColor: 'var(--d2-bg-card)',
                      borderColor: 'var(--d2-border-subtle)',
                      color: 'var(--d2-text-main)',
                    }}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: chip.iconBg, color: chip.iconColor }}
                      >
                        <span className="material-symbols-outlined text-[15px]">{chip.icon}</span>
                      </span>
                      <span className="text-xs font-semibold">{chip.label}</span>
                    </span>
                    <span
                      className="material-symbols-outlined text-base"
                      style={{ color: 'var(--d2-text-secondary)' }}
                    >
                      chevron_right
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenFullReport}
              className="mt-2.5 w-full py-2 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
              style={{
                backgroundColor: isFullReportOpen ? 'var(--d2-bg-card)' : 'var(--d2-primary)',
                color: isFullReportOpen ? 'var(--d2-primary)' : 'var(--d2-text-on-primary)',
                border: isFullReportOpen ? '1px solid var(--d2-primary)' : 'none',
                boxShadow: isFullReportOpen ? 'none' : 'var(--d2-shadow-pill)',
              }}
            >
              <span>{isFullReportOpen ? 'Hide Full Report' : 'View Full Report'}</span>
              <span className="material-symbols-outlined text-base">
                {isFullReportOpen ? 'expand_less' : 'arrow_forward'}
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

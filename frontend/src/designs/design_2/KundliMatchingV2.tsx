import { useState, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import type { UserProfile } from '../../types/profile'
import ExpandableAiText from './ExpandableAiText'

export interface MatchingPersonState {
  mode: 'profile' | 'manual'
  profileId: string
  fullName: string
  dateOfBirth: string
  timeOfBirth: string
  placeName: string
  latitude: number
  longitude: number
  placeNeedsResolve?: boolean
}

interface KundliMatchingV2Props {
  profiles: UserProfile[]
  personA: MatchingPersonState
  personB: MatchingPersonState
  onChangePersonA: (next: MatchingPersonState) => void
  onChangePersonB: (next: MatchingPersonState) => void
  onSelectProfile: (side: 'a' | 'b', profileId: string) => void
  onSwapPartners: () => void
  onMatch: () => void
  loading: boolean
  matchResult: any
  aiReport: string
  loadingAiReport?: boolean
  onGenerateAiReport?: () => void
  renderPlaceField: (side: 'a' | 'b') => ReactNode
}

type TilePalette = 'coral' | 'blush' | 'mint' | 'gold'

const KOOTA_PALETTES: Record<
  TilePalette,
  { bg: string; border: string; bar: string; track: string; score: string }
> = {
  coral: {
    bg: 'var(--d2-tile-coral-bg)',
    border: 'var(--d2-coral-border)',
    bar: 'var(--d2-coral-deep)',
    track: 'var(--d2-bg-card)',
    score: 'var(--d2-coral-deep)',
  },
  blush: {
    bg: 'var(--d2-tile-blush-bg)',
    border: 'var(--d2-coral-border)',
    bar: 'var(--d2-tile-rose-bg)',
    track: 'var(--d2-bg-card)',
    score: 'var(--d2-coral-deep)',
  },
  mint: {
    bg: 'var(--d2-tile-mint-bg)',
    border: 'var(--d2-success-border)',
    bar: 'var(--d2-success)',
    track: 'var(--d2-bg-card)',
    score: 'var(--d2-success)',
  },
  gold: {
    bg: 'var(--d2-tile-gold-bg)',
    border: 'var(--d2-accent-border)',
    bar: 'var(--d2-coral-deep)',
    track: 'var(--d2-bg-card)',
    score: 'var(--d2-text-main)',
  },
}

function getProfileMetaPills(profile: UserProfile | undefined, person: MatchingPersonState): string[] {
  const pills: string[] = []
  const rawChart = (profile?.chartData as any) || {}
  const meta = rawChart.metadata || rawChart

  const lagna = meta?.ascendant_sign || meta?.lagna_sign || meta?.ascendant?.sign
  const moon = meta?.moon_sign || meta?.rashi
  if (lagna && moon) {
    pills.push(`${lagna} · ${moon}`)
  } else if (lagna || moon) {
    pills.push(String(lagna || moon))
  }

  const nakshatra = meta?.nakshatra
  const pada = meta?.pada
  if (nakshatra) {
    pills.push(pada ? `${nakshatra} (${pada})` : String(nakshatra))
  }

  if (person.dateOfBirth || person.timeOfBirth) {
    pills.push([person.dateOfBirth, person.timeOfBirth].filter(Boolean).join(' · '))
  }

  return pills.slice(0, 3)
}

function shortenStatusLabel(raw: unknown, fallback = 'Checked'): string {
  if (!raw || typeof raw !== 'string') return fallback
  const trimmed = raw.trim()
  if (trimmed.length <= 28) return trimmed
  const firstClause = trimmed.split(/[.;—–-]/)[0]?.trim()
  if (firstClause && firstClause.length <= 28) return firstClause
  return `${trimmed.slice(0, 25).trim()}…`
}

export default function KundliMatchingV2({
  profiles,
  personA,
  personB,
  onChangePersonA,
  onChangePersonB,
  onSelectProfile,
  onSwapPartners,
  onMatch,
  loading,
  matchResult,
  aiReport,
  loadingAiReport = false,
  onGenerateAiReport,
  renderPlaceField,
}: KundliMatchingV2Props) {
  const [selectedKootaKey, setSelectedKootaKey] = useState<string | null>(null)
  const [showReportModal, setShowReportModal] = useState(false)

  const openChatbotSafely = () => {
    const trigger = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Open Jyotish AI Chatbot"]'
    )
    trigger?.click()
  }

  const factors = matchResult?.ashtakoota?.factors || {}
  const totalScoreRaw = Number(matchResult?.ashtakoota?.total_score ?? 0)
  const totalScore = Number.isFinite(totalScoreRaw) ? totalScoreRaw : 0
  const harmonyPct = Math.max(0, Math.min(100, Math.round((totalScore / 36) * 100)))

  const ringRadius = 28
  const ringCircumference = 2 * Math.PI * ringRadius
  const ringOffset = ringCircumference * (1 - Math.max(0, Math.min(1, totalScore / 36)))

  const kootaItems: Array<{
    key: string
    name: string
    subtitle: string
    obtained: number
    max: number
    desc: string
    palette: TilePalette
  }> = [
    {
      key: 'varna',
      name: 'Varna',
      subtitle: 'Spiritual Harmony',
      obtained: Number(factors.varna?.obtained ?? 0),
      max: 1,
      desc:
        factors.varna?.boy_varna && factors.varna?.girl_varna
          ? `${factors.varna.boy_varna} & ${factors.varna.girl_varna}`
          : 'Spiritual & ego alignment',
      palette: 'coral',
    },
    {
      key: 'vashya',
      name: 'Vashya',
      subtitle: 'Mutual Attraction',
      obtained: Number(factors.vashya?.obtained ?? 0),
      max: 2,
      desc:
        factors.vashya?.boy_vashya && factors.vashya?.girl_vashya
          ? `${factors.vashya.boy_vashya} & ${factors.vashya.girl_vashya}`
          : 'Magnetism & mutual influence',
      palette: 'blush',
    },
    {
      key: 'tara',
      name: 'Tara',
      subtitle: 'Destiny Sync',
      obtained: Number(factors.tara?.obtained ?? 0),
      max: 3,
      desc: 'Nakshatra distance & shared fortune',
      palette: 'mint',
    },
    {
      key: 'yoni',
      name: 'Yoni',
      subtitle: 'Vital Chemistry',
      obtained: Number(factors.yoni?.obtained ?? 0),
      max: 4,
      desc: matchResult?.yoni_pairing?.relation || 'Temperamental & physical harmony',
      palette: 'gold',
    },
    {
      key: 'graha_maitri',
      name: 'Maitri',
      subtitle: 'Mental Rapport',
      obtained: Number(factors.graha_maitri?.obtained ?? 0),
      max: 5,
      desc: factors.graha_maitri?.relation || 'Planetary lordship friendship',
      palette: 'coral',
    },
    {
      key: 'gana',
      name: 'Gana',
      subtitle: 'Nature & Habits',
      obtained: Number(factors.gana?.obtained ?? 0),
      max: 6,
      desc: factors.gana?.relation || 'Daily temperament alignment',
      palette: 'blush',
    },
    {
      key: 'bhakoot',
      name: 'Bhakoot',
      subtitle: 'Family & Growth',
      obtained: Number(factors.bhakoot?.obtained ?? 0),
      max: 7,
      desc: factors.bhakoot?.status || 'Emotional & household prosperity',
      palette: 'mint',
    },
    {
      key: 'nadi',
      name: 'Nadi',
      subtitle: 'Health & Lineage',
      obtained: Number(factors.nadi?.obtained ?? 0),
      max: 8,
      desc: factors.nadi?.status || 'Vitality & hereditary balance',
      palette: 'gold',
    },
  ]

  const activeKoota = kootaItems.find((k) => k.key === selectedKootaKey) || null

  const renderPartnerCard = (side: 'a' | 'b') => {
    const isA = side === 'a'
    const person = isA ? personA : personB
    const onChange = isA ? onChangePersonA : onChangePersonB
    const selectedProfile = profiles.find((p) => p.id === person.profileId) || (isA ? profiles[0] : profiles[1] || profiles[0])
    const pills = getProfileMetaPills(selectedProfile, person)

    const cardBg = isA ? 'var(--d2-tile-coral-bg)' : 'var(--d2-tile-blush-bg)'
    const cardBorder = 'var(--d2-coral-border)'
    const accentColor = isA ? 'var(--d2-coral-deep)' : 'var(--d2-tile-rose-bg)'
    const pillTextColor = 'var(--d2-coral-deep)'

    return (
      <div
        className={`flex-1 rounded-3xl p-4 sm:p-5 transition-all ${
          isA ? 'pb-7 md:pb-5 md:pr-12' : 'pt-7 md:pt-5 md:pl-12'
        }`}
        style={{
          backgroundColor: cardBg,
          border: `1.5px solid ${cardBorder}`,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-xl shadow-xs shrink-0"
              style={{
                backgroundColor: 'var(--d2-bg-card)',
                border: `1.5px solid ${cardBorder}`,
              }}
              aria-hidden="true"
            >
              <span>{isA ? '👦' : '👧'}</span>
            </div>
            <div>
              <h3 className="text-sm font-bold leading-tight" style={{ color: 'var(--d2-text-main)' }}>
                {isA ? 'Partner A · Boy' : 'Partner B · Girl'}
              </h3>
              <p className="text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
                {isA ? 'Primary Chart' : 'Partner Chart'}
              </p>
            </div>
          </div>

          <div
            className="inline-flex items-center p-1 rounded-full border"
            style={{
              backgroundColor: 'var(--d2-bg-card)',
              borderColor: cardBorder,
            }}
          >
            <button
              type="button"
              disabled={profiles.length === 0}
              onClick={() => {
                if (profiles.length === 0) return
                onSelectProfile(side, person.profileId || (isA ? profiles[0].id : (profiles[1]?.id || profiles[0].id)))
              }}
              className="px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer disabled:opacity-45"
              style={
                person.mode === 'profile'
                  ? { backgroundColor: accentColor, color: 'var(--d2-bg-card)' }
                  : { color: 'var(--d2-text-secondary)' }
              }
            >
              Saved
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...person, mode: 'manual' })}
              className="px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer"
              style={
                person.mode === 'manual'
                  ? { backgroundColor: accentColor, color: 'var(--d2-bg-card)' }
                  : { color: 'var(--d2-text-secondary)' }
              }
            >
              Enter Details
            </button>
          </div>
        </div>

        {person.mode === 'profile' && profiles.length > 0 ? (
          <div className="space-y-3">
            <div className="relative">
              <select
                aria-label={isA ? 'Select Partner A saved chart' : 'Select Partner B saved chart'}
                value={person.profileId}
                onChange={(e) => onSelectProfile(side, e.target.value)}
                className="w-full appearance-none rounded-2xl px-4 py-2.5 pr-9 text-sm font-semibold focus:outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--d2-bg-card)',
                  border: `1px solid ${cardBorder}`,
                  color: 'var(--d2-text-main)',
                }}
              >
                {profiles.map((p, idx) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {idx === 0 ? ' (Self)' : ''}
                  </option>
                ))}
              </select>
              <svg
                className="w-4 h-4 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--d2-text-secondary)' }}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {pills.map((pill, idx) => (
                <span
                  key={pill}
                  className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--d2-bg-card)',
                    color: idx === 0 ? pillTextColor : 'var(--d2-text-secondary)',
                    border: `1px solid ${cardBorder}`,
                  }}
                >
                  {pill}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <input
              type="text"
              value={person.fullName}
              onChange={(e) => onChange({ ...person, fullName: e.target.value })}
              placeholder={isA ? 'Partner A full name' : 'Partner B full name'}
              className="w-full rounded-xl px-3.5 py-2 text-xs font-semibold focus:outline-none"
              style={{
                backgroundColor: 'var(--d2-bg-card)',
                border: `1px solid ${cardBorder}`,
                color: 'var(--d2-text-main)',
              }}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={person.dateOfBirth}
                onChange={(e) => onChange({ ...person, dateOfBirth: e.target.value })}
                aria-label={isA ? 'Partner A birth date' : 'Partner B birth date'}
                className="w-full rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none"
                style={{
                  backgroundColor: 'var(--d2-bg-card)',
                  border: `1px solid ${cardBorder}`,
                  color: 'var(--d2-text-main)',
                }}
              />
              <input
                type="time"
                value={person.timeOfBirth}
                onChange={(e) => onChange({ ...person, timeOfBirth: e.target.value })}
                aria-label={isA ? 'Partner A birth time' : 'Partner B birth time'}
                className="w-full rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none"
                style={{
                  backgroundColor: 'var(--d2-bg-card)',
                  border: `1px solid ${cardBorder}`,
                  color: 'var(--d2-text-main)',
                }}
              />
            </div>
            <div
              className="rounded-xl p-2"
              style={{
                backgroundColor: 'var(--d2-bg-card)',
                border: `1px solid ${cardBorder}`,
              }}
            >
              {renderPlaceField(side)}
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Row 1: Crimson & Rose Red Hero Banner */}
      <section
        className="rounded-3xl p-5 sm:p-6 shadow-sm"
        style={{
          background: 'var(--d2-match-hero-bg, linear-gradient(135deg, var(--d2-tile-rose-bg) 0%, var(--d2-coral-deep) 100%))',
          color: 'var(--d2-bg-card)',
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2.5 max-w-2xl">
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold tracking-wide uppercase"
              style={{
                backgroundColor: 'var(--d2-tile-gold-bg)',
                color: 'var(--d2-text-main)',
              }}
            >
              <span>✦</span>
              <span>36-Guna Ashtakoota</span>
            </span>

            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Vedic Kundli Matching
            </h2>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-white/85">
              <span>Manglik Alignment</span>
              <span>Nadi · Bhakoot · Rajju</span>
              <span>Yoni &amp; AI Synthesis</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {matchResult ? (
              <div className="flex items-center gap-3.5 rounded-2xl px-4 py-3 bg-white/10 border border-white/15 backdrop-blur-xs">
                <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                  <svg className="w-16 h-16 -rotate-90" viewBox="0 0 68 68" aria-hidden="true">
                    <circle
                      cx="34"
                      cy="34"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(255,255,255,0.22)"
                      strokeWidth="6"
                    />
                    <circle
                      cx="34"
                      cy="34"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--d2-accent)"
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-base font-extrabold leading-none text-white">
                      {totalScore}
                    </span>
                    <span className="text-[10px] font-semibold text-white/80">/ 36</span>
                  </div>
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-bold text-white leading-tight truncate max-w-[190px]">
                    {matchResult.ashtakoota?.verdict || 'Match Analyzed'}
                  </div>
                  <div className="text-xs text-white/80 truncate max-w-[190px]">
                    {matchResult.person_a_name || personA.fullName} ×{' '}
                    {matchResult.person_b_name || personB.fullName}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span
                      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold"
                      style={{
                        backgroundColor: 'var(--d2-success-bg)',
                        color: 'var(--d2-success)',
                      }}
                    >
                      {harmonyPct}% Harmony
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowReportModal(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
                    >
                      Match Summary
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl px-4 py-3 bg-white/10 border border-white/15 backdrop-blur-xs space-y-1 max-w-xs">
                <div className="text-xs font-bold uppercase tracking-wider text-white/75">
                  Ready to Compare
                </div>
                <div className="text-sm font-bold text-white truncate">
                  {personA.fullName || 'Partner A'} × {personB.fullName || 'Partner B'}
                </div>
                <div className="text-xs text-white/80">
                  Run Gun Milan below for live 36-point scores &amp; doshas.
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Row 2: Partner Comparison Cards + Indulging Big Horizontal Bridge + Centered CTA */}
      <section className="space-y-3.5">
        <div className="relative flex flex-col md:flex-row items-stretch md:items-center">
          {renderPartnerCard('a')}

          <div className="flex items-center justify-center z-10 -my-5 md:my-0 md:-mx-8 shrink-0">
            <button
              type="button"
              onClick={onSwapPartners}
              aria-label="Swap Partner A and Partner B"
              title="Swap Partner A and Partner B"
              className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full flex items-center justify-center text-3xl sm:text-4xl shadow-lg hover:scale-105 active:scale-95 transition-transform cursor-pointer"
              style={{
                backgroundColor: 'var(--d2-bg-card)',
                border: '3.5px solid var(--d2-tile-rose-bg)',
                outline: '4px solid var(--d2-bg-page)',
              }}
            >
              <span aria-hidden="true">💞</span>
            </button>
          </div>

          {renderPartnerCard('b')}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-0.5">
          <button
            type="button"
            onClick={onMatch}
            disabled={loading}
            className="inline-flex items-center gap-2 px-7 py-3 rounded-full text-sm font-bold text-white shadow-sm hover:opacity-95 transition-all disabled:opacity-60 cursor-pointer"
            style={{ backgroundColor: 'var(--d2-tile-rose-bg)' }}
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M12 21s-7-4.5-9.2-9A5.4 5.4 0 0 1 12 6.6 5.4 5.4 0 0 1 21.2 12c-2.2 4.5-9.2 9-9.2 9z" />
            </svg>
            <span>{loading ? 'Calculating Gun Milan…' : 'Match Kundli (Gun Milan)'}</span>
          </button>

          {matchResult && !loading && (
            <button
              type="button"
              onClick={() => setShowReportModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-full text-xs font-bold transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--d2-tile-blush-bg)',
                border: '1px solid var(--d2-coral-border)',
                color: 'var(--d2-coral-deep)',
              }}
            >
              <span>📄 Full AI Report</span>
            </button>
          )}
        </div>
      </section>

      {/* Loading Skeleton */}
      {loading && (
        <div
          className="rounded-3xl p-8 text-center space-y-3"
          style={{
            backgroundColor: 'var(--d2-bg-card)',
            border: '1px solid var(--d2-coral-border)',
          }}
        >
          <div
            className="w-10 h-10 border-4 rounded-full animate-spin mx-auto"
            style={{
              borderColor: 'var(--d2-coral-soft)',
              borderTopColor: 'var(--d2-tile-rose-bg)',
            }}
          />
          <p className="text-sm font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
            Calculating Ashtakoota 36 Gunas, Manglik Alignment &amp; Vedic Compatibility…
          </p>
        </div>
      )}

      {/* Row 3: Ashtakoota 8-Koota Breakdown + Dosha Alignment */}
      {matchResult && !loading && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Left 8 Cols: 4x2 Koota Bento Grid */}
          <div
            className="lg:col-span-8 rounded-3xl p-5 shadow-xs flex flex-col gap-4"
            style={{
              backgroundColor: 'var(--d2-bg-card)',
              border: '1px solid var(--d2-coral-border)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold" style={{ color: 'var(--d2-text-main)' }}>
                Ashtakoota 8-Koota Breakdown
              </h3>

              <div className="flex flex-wrap items-center gap-2">
                {matchResult.yoni_pairing?.display && (
                  <span
                    className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--d2-tile-blush-bg)',
                      color: 'var(--d2-coral-deep)',
                      border: '1px solid var(--d2-coral-border)',
                    }}
                  >
                    Yoni: {matchResult.yoni_pairing.display}
                  </span>
                )}
                <span
                  className="inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold"
                  style={{
                    backgroundColor: 'var(--d2-tile-gold-bg)',
                    color: 'var(--d2-text-main)',
                    border: '1px solid var(--d2-accent-border)',
                  }}
                >
                  {totalScore} / 36 Gunas
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
              {kootaItems.map((item) => {
                const pal = KOOTA_PALETTES[item.palette]
                const pct = Math.max(0, Math.min(100, (item.obtained / item.max) * 100))
                const isSelected = selectedKootaKey === item.key
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedKootaKey(isSelected ? null : item.key)}
                    className="text-left rounded-2xl p-3.5 transition-all cursor-pointer focus:outline-none flex flex-col justify-between"
                    style={{
                      backgroundColor: pal.bg,
                      border: isSelected
                        ? `2px solid ${pal.bar}`
                        : `1px solid ${pal.border}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1 mb-2">
                      <span
                        className="text-sm font-bold truncate"
                        style={{ color: 'var(--d2-text-main)' }}
                      >
                        {item.name}
                      </span>
                      <span
                        className="text-xs font-extrabold tabular-nums shrink-0"
                        style={{ color: pal.score }}
                      >
                        {item.obtained}/{item.max}
                      </span>
                    </div>

                    <div
                      className="w-full h-1.5 rounded-full overflow-hidden mb-2"
                      style={{ backgroundColor: pal.track }}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: pal.bar,
                        }}
                      />
                    </div>

                    <p
                      className="text-xs font-medium truncate"
                      style={{ color: 'var(--d2-text-secondary)' }}
                    >
                      {item.subtitle}
                    </p>
                  </button>
                )
              })}
            </div>

            {activeKoota && (
              <div
                className="rounded-2xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--d2-tile-coral-bg)',
                  border: '1px solid var(--d2-coral-border)',
                  color: 'var(--d2-text-main)',
                }}
              >
                <span>
                  <strong>
                    {activeKoota.name} ({activeKoota.obtained}/{activeKoota.max}):
                  </strong>{' '}
                  {activeKoota.desc}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedKootaKey(null)}
                  className="text-xs font-bold underline cursor-pointer"
                  style={{ color: 'var(--d2-coral-deep)' }}
                >
                  Close
                </button>
              </div>
            )}
          </div>

          {/* Right 4 Cols: Mint Dosha Alignment + Warm Gold Ask AI CTA */}
          <div className="lg:col-span-4 flex flex-col gap-3">
            <div
              className="rounded-3xl p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3"
              style={{
                backgroundColor: 'var(--d2-tile-mint-bg)',
                border: '1px solid var(--d2-success-border)',
              }}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span
                    className="text-xs font-extrabold uppercase tracking-wider"
                    style={{ color: 'var(--d2-success)' }}
                  >
                    Dosha Alignment
                  </span>
                  <svg
                    className="w-4 h-4"
                    style={{ color: 'var(--d2-success)' }}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                </div>

                <div className="space-y-2">
                  <div
                    className="rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--d2-bg-card)' }}
                  >
                    <span className="text-xs font-bold" style={{ color: 'var(--d2-text-main)' }}>
                      Manglik Sync
                    </span>
                    <span
                      className="text-xs font-bold px-2.5 py-0.5 rounded-full truncate max-w-[155px]"
                      title={matchResult.dosha_analysis?.manglik_summary}
                      style={{
                        backgroundColor: 'var(--d2-success-bg)',
                        color: 'var(--d2-success)',
                      }}
                    >
                      {shortenStatusLabel(matchResult.dosha_analysis?.manglik_summary)}
                    </span>
                  </div>

                  <div
                    className="rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--d2-bg-card)' }}
                  >
                    <span className="text-xs font-bold" style={{ color: 'var(--d2-text-main)' }}>
                      Nadi Dosha
                    </span>
                    <span
                      className="text-xs font-bold px-2.5 py-0.5 rounded-full truncate max-w-[155px]"
                      title={matchResult.dosha_analysis?.nadi_dosha?.status}
                      style={{
                        backgroundColor: 'var(--d2-success-bg)',
                        color: 'var(--d2-success)',
                      }}
                    >
                      {shortenStatusLabel(matchResult.dosha_analysis?.nadi_dosha?.status)}
                    </span>
                  </div>

                  <div
                    className="rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--d2-bg-card)' }}
                  >
                    <span className="text-xs font-bold" style={{ color: 'var(--d2-text-main)' }}>
                      Bhakoot &amp; Rajju
                    </span>
                    <span
                      className="text-xs font-bold px-2.5 py-0.5 rounded-full truncate max-w-[155px]"
                      title={`${matchResult.dosha_analysis?.bhakoot_dosha?.status || 'Checked'} · ${matchResult.dosha_analysis?.rajju_dosha?.status || 'Clear'}`}
                      style={{
                        backgroundColor: 'var(--d2-success-bg)',
                        color: 'var(--d2-success)',
                      }}
                    >
                      {shortenStatusLabel(matchResult.dosha_analysis?.bhakoot_dosha?.status, 'Balanced')}
                    </span>
                  </div>
                </div>
              </div>

              <div
                className="rounded-2xl p-3.5 text-xs leading-relaxed space-y-2"
                style={{
                  backgroundColor: 'var(--d2-bg-card)',
                  color: 'var(--d2-text-secondary)',
                }}
              >
                <p>
                  <ExpandableAiText
                    text={
                      matchResult.ashtakoota?.recommendation ||
                      matchResult.marriage_timing ||
                      'Generate the AI Compatibility Report below for detailed planetary synthesis and marriage timing.'
                    }
                    max={155}
                    title="Ashtakoota Synthesis & Timing"
                    eyebrow="Kundli Matching AI"
                    tone="crimson"
                    fullMarkdown={aiReport || matchResult.ashtakoota?.recommendation || matchResult.marriage_timing || undefined}
                  />
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!aiReport && onGenerateAiReport && (
                    <button
                      type="button"
                      onClick={onGenerateAiReport}
                      disabled={loadingAiReport}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-opacity disabled:opacity-60 disabled:cursor-not-allowed"
                      style={{
                        backgroundColor: 'var(--d2-coral-deep)',
                        color: '#FFFFFF',
                      }}
                    >
                      <span>{loadingAiReport ? 'Generating AI Report…' : 'Generate AI Compatibility Report'}</span>
                    </button>
                  )}
                  {(aiReport || matchResult.marriage_timing) && (
                    <button
                      type="button"
                      onClick={() => setShowReportModal(true)}
                      className="text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      style={{ color: 'var(--d2-coral-deep)' }}
                    >
                      <span>{aiReport ? 'Read Full AI Report & Timing →' : 'View Timing & Dosha Details →'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={openChatbotSafely}
              className="rounded-2xl px-4 py-3.5 flex items-center justify-between font-bold text-sm shadow-xs hover:opacity-95 transition-opacity cursor-pointer"
              style={{
                backgroundColor: 'var(--d2-tile-gold-bg)',
                border: '1px solid var(--d2-accent-border)',
                color: 'var(--d2-text-main)',
              }}
            >
              <span className="inline-flex items-center gap-2">
                <span>🙏</span>
                <span>Ask AI about this Match</span>
              </span>
              <span>→</span>
            </button>
          </div>
        </section>
      )}

      {/* Pre-Match Clean Overview Strip */}
      {!matchResult && !loading && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div
            className="rounded-2xl p-4"
            style={{
              backgroundColor: 'var(--d2-tile-blush-bg)',
              border: '1px solid var(--d2-coral-border)',
            }}
          >
            <div className="text-xs font-extrabold uppercase tracking-wider mb-1" style={{ color: 'var(--d2-coral-deep)' }}>
              36-Point Ashtakoota
            </div>
            <p className="text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
              Varna, Vashya, Tara, Yoni, Graha Maitri, Gana, Bhakoot &amp; Nadi evaluation.
            </p>
          </div>

          <div
            className="rounded-2xl p-4"
            style={{
              backgroundColor: 'var(--d2-tile-mint-bg)',
              border: '1px solid var(--d2-success-border)',
            }}
          >
            <div className="text-xs font-extrabold uppercase tracking-wider mb-1" style={{ color: 'var(--d2-success)' }}>
              Dosha Verification
            </div>
            <p className="text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
              Manglik alignment, Nadi Dosha cancellation, Bhakoot &amp; Rajju longevity checks.
            </p>
          </div>

          <div
            className="rounded-2xl p-4 flex flex-col justify-between gap-2"
            style={{
              backgroundColor: 'var(--d2-tile-gold-bg)',
              border: '1px solid var(--d2-accent-border)',
            }}
          >
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider mb-1" style={{ color: 'var(--d2-text-main)' }}>
                Marriage Timing &amp; AI
              </div>
              <p className="text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
                Dasha-aligned union windows + interactive Jyotish AI match guidance.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Match Summary / Full AI Report Modal */}
      {showReportModal && matchResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Kundli Match Summary and AI Report"
        >
          <div
            className="w-full max-w-3xl max-h-[85vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--d2-bg-card)',
              border: '1px solid var(--d2-coral-border)',
            }}
          >
            <div
              className="px-6 py-4 flex items-center justify-between gap-3"
              style={{
                background: 'var(--d2-match-hero-bg, linear-gradient(135deg, var(--d2-tile-rose-bg) 0%, var(--d2-coral-deep) 100%))',
                color: 'var(--d2-bg-card)',
              }}
            >
              <div>
                <h3 className="font-display text-xl font-bold text-white">
                  {matchResult.person_a_name} × {matchResult.person_b_name} — Match Report
                </h3>
                <p className="text-xs text-white/80">
                  {totalScore} / 36 Gunas · {matchResult.ashtakoota?.verdict}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="px-3 py-1.5 rounded-full text-xs font-bold bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  className="rounded-2xl p-4"
                  style={{
                    backgroundColor: 'var(--d2-tile-blush-bg)',
                    border: '1px solid var(--d2-coral-border)',
                  }}
                >
                  <div className="text-xs font-extrabold uppercase tracking-wider mb-1" style={{ color: 'var(--d2-coral-deep)' }}>
                    Yoni Pairing
                  </div>
                  <div className="text-base font-bold" style={{ color: 'var(--d2-text-main)' }}>
                    {matchResult.yoni_pairing?.display || 'Evaluated'}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--d2-text-secondary)' }}>
                    {matchResult.yoni_pairing?.relation || 'Compatible pairing'}
                  </div>
                </div>

                <div
                  className="rounded-2xl p-4"
                  style={{
                    backgroundColor: 'var(--d2-tile-mint-bg)',
                    border: '1px solid var(--d2-success-border)',
                  }}
                >
                  <div className="text-xs font-extrabold uppercase tracking-wider mb-1" style={{ color: 'var(--d2-success)' }}>
                    Marriage Timing Estimate
                  </div>
                  <p className="text-xs leading-relaxed font-medium" style={{ color: 'var(--d2-text-main)' }}>
                    {matchResult.marriage_timing || 'Run analysis with complete birth data for timing estimate.'}
                  </p>
                </div>
              </div>

              <div
                className="rounded-2xl p-4 space-y-2"
                style={{
                  backgroundColor: 'var(--d2-bg-subtle)',
                  border: '1px solid var(--d2-border)',
                }}
              >
                <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--d2-text-main)' }}>
                  Detailed Dosha Notes
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <strong>Manglik:</strong> {matchResult.dosha_analysis?.manglik_summary}
                  </div>
                  <div>
                    <strong>Nadi Dosha:</strong> {matchResult.dosha_analysis?.nadi_dosha?.status}
                  </div>
                  <div>
                    <strong>Bhakoot Dosha:</strong> {matchResult.dosha_analysis?.bhakoot_dosha?.status}
                  </div>
                  <div>
                    <strong>Rajju Dosha:</strong> {matchResult.dosha_analysis?.rajju_dosha?.status}
                  </div>
                </div>
              </div>

              {aiReport ? (
                <div className="markdown-container text-sm leading-relaxed" style={{ color: 'var(--d2-text-main)' }}>
                  <ReactMarkdown>{aiReport}</ReactMarkdown>
                </div>
              ) : (
                onGenerateAiReport && (
                  <div
                    className="rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--d2-bg-elevated, var(--d2-bg-page))',
                      border: '1px solid var(--d2-border-subtle)',
                    }}
                  >
                    <div>
                      <p className="text-sm font-bold" style={{ color: 'var(--d2-text-main)' }}>
                        Detailed AI Compatibility Report
                      </p>
                      <p className="text-xs" style={{ color: 'var(--d2-text-secondary)' }}>
                        Generated only when requested to keep Ashtakoota matching instant.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onGenerateAiReport}
                      disabled={loadingAiReport}
                      className="px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      style={{
                        backgroundColor: 'var(--d2-coral-deep)',
                        color: '#FFFFFF',
                      }}
                    >
                      {loadingAiReport ? 'Generating AI Report…' : 'Generate AI Compatibility Report'}
                    </button>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

import React, { useEffect, useRef, useState } from 'react'
import { useDesign } from '../../context/DesignContext'
import { isBentoDesign } from '../../designs/registry'
import type { UserProfile } from '../../types/profile'
import type { LanguageMode, PlaceSuggestion } from './types'

export interface Year2027FormSubmitPayload {
  full_name: string
  dob: string
  tob: string
  unknown_time: boolean
  place_name: string
  latitude: number
  longitude: number
  timezone_offset?: number
  focus_area: string
  email?: string
}

interface Year2027OnboardingFormProps {
  apiBaseUrl: string
  lang: LanguageMode
  onLangChange: (lang: LanguageMode) => void
  onSubmit: (payload: Year2027FormSubmitPayload) => void
  isLoading: boolean
  errorMsg?: string | null
  savedProfiles?: UserProfile[]
  initialValues?: Partial<Year2027FormSubmitPayload> | null
  step?: 1 | 2 | 3
  onStepChange?: (step: 1 | 2 | 3) => void
  onBackToSaved?: () => void
  submitLabel?: string
  onOpenSamplePreview?: () => void
  requireEmail?: boolean
}

const OFFLINE_FALLBACK_PLACES: PlaceSuggestion[] = [
  { display_name: 'New Delhi, Delhi, India', city: 'New Delhi', pincode: '110001', lat: 28.6139, lon: 77.2090, timezone_name: 'Asia/Kolkata', timezone_offset: 5.5 },
  { display_name: 'Mumbai, Maharashtra, India', city: 'Mumbai', pincode: '400001', lat: 19.0760, lon: 72.8777, timezone_name: 'Asia/Kolkata', timezone_offset: 5.5 },
  { display_name: 'Bengaluru, Karnataka, India', city: 'Bengaluru', pincode: '560001', lat: 12.9716, lon: 77.5946, timezone_name: 'Asia/Kolkata', timezone_offset: 5.5 },
  { display_name: 'Jaipur, Rajasthan, India', city: 'Jaipur', pincode: '302001', lat: 26.9124, lon: 75.7873, timezone_name: 'Asia/Kolkata', timezone_offset: 5.5 },
  { display_name: 'Lucknow, Uttar Pradesh, India', city: 'Lucknow', pincode: '226001', lat: 26.8467, lon: 80.9462, timezone_name: 'Asia/Kolkata', timezone_offset: 5.5 },
  { display_name: 'Hyderabad, Telangana, India', city: 'Hyderabad', pincode: '500001', lat: 17.3850, lon: 78.4867, timezone_name: 'Asia/Kolkata', timezone_offset: 5.5 },
  { display_name: 'Pune, Maharashtra, India', city: 'Pune', pincode: '411001', lat: 18.5204, lon: 73.8567, timezone_name: 'Asia/Kolkata', timezone_offset: 5.5 },
]

const FOCUS_OPTIONS = [
  { id: 'all', icon: 'auto_awesome', en: 'Full 2027', hinglish: 'Poora 2027' },
  { id: 'career', icon: 'work_outline', en: 'Career', hinglish: 'Career / Job' },
  { id: 'finance', icon: 'currency_rupee', en: 'Finance', hinglish: 'Paisa / Wealth' },
  { id: 'love', icon: 'favorite_border', en: 'Love', hinglish: 'Love / Shaadi' },
  { id: 'health', icon: 'school', en: 'Health', hinglish: 'Health / Padhai' },
]

function isoToDdmmyyyy(iso: string | undefined): string {
  if (!iso) return ''
  const clean = iso.slice(0, 10)
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(clean)) return clean
  return ''
}

function ddmmyyyyToIso(ddmmyyyy: string): string {
  const m = ddmmyyyy.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : ''
}

function isValidDdmmyyyy(val: string): boolean {
  const m = val.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!m) return false
  const day = Number(m[1])
  const month = Number(m[2])
  const year = Number(m[3])
  if (year < 1920 || year > 2026 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false
  }
  const dt = new Date(year, month - 1, day)
  return dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day
}

function parseTo24Time(timeStr: string | undefined): string {
  if (!timeStr) return ''
  const upper = timeStr.trim().toUpperCase()
  const ampmMatch = upper.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/)
  if (ampmMatch) {
    let h = Number(ampmMatch[1])
    const m = ampmMatch[2]
    if (ampmMatch[3] === 'PM' && h < 12) h += 12
    if (ampmMatch[3] === 'AM' && h === 12) h = 0
    return `${String(h).padStart(2, '0')}:${m}`
  }
  const match24 = upper.match(/^(\d{1,2}):(\d{2})/)
  if (match24) {
    return `${match24[1].padStart(2, '0')}:${match24[2]}`
  }
  return ''
}

function format24To12(time24: string): string {
  if (!time24) return '12:00 PM'
  const [hStr, mStr] = time24.split(':')
  const h24 = Number(hStr)
  const mins = (mStr || '00').padStart(2, '0')
  if (Number.isNaN(h24)) return '12:00 PM'
  const period = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${String(h12).padStart(2, '0')}:${mins} ${period}`
}

export default function Year2027OnboardingForm({
  apiBaseUrl,
  lang,
  onLangChange,
  onSubmit,
  isLoading,
  errorMsg,
  savedProfiles = [],
  initialValues,
  step: controlledStep,
  onStepChange,
  onBackToSaved,
  submitLabel,
  onOpenSamplePreview,
  requireEmail = false,
}: Year2027OnboardingFormProps) {
  const { activeDesign } = useDesign()
  const isBento = isBentoDesign(activeDesign)

  const [internalStep, setInternalStep] = useState<1 | 2 | 3>(1)
  const step = controlledStep ?? internalStep
  const setStep = (next: 1 | 2 | 3 | ((prev: 1 | 2 | 3) => 1 | 2 | 3)) => {
    const resolved = typeof next === 'function' ? next(step) : next
    if (onStepChange) {
      onStepChange(resolved)
    } else {
      setInternalStep(resolved)
    }
  }
  const [fullName, setFullName] = useState(initialValues?.full_name || '')
  const [dobInput, setDobInput] = useState(initialValues?.dob || '')
  const [time24, setTime24] = useState(parseTo24Time(initialValues?.tob))
  const [unknownTime, setUnknownTime] = useState(Boolean(initialValues?.unknown_time))

  const [placeQuery, setPlaceQuery] = useState(initialValues?.place_name || '')
  const [selectedPlace, setSelectedPlace] = useState<PlaceSuggestion | null>(
    initialValues?.place_name
      ? {
          display_name: initialValues.place_name,
          city: initialValues.place_name.split(',')[0].trim(),
          pincode: '',
          lat: initialValues.latitude ?? 28.6139,
          lon: initialValues.longitude ?? 77.209,
          timezone_name: 'Asia/Kolkata',
          timezone_offset: initialValues.timezone_offset ?? 5.5,
        }
      : null
  )
  const [resolvingSubmitPlace, setResolvingSubmitPlace] = useState(false)
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [loadingPlaces, setLoadingPlaces] = useState(false)
  const [focusArea, setFocusArea] = useState(initialValues?.focus_area || 'all')
  const [emailInput, setEmailInput] = useState(initialValues?.email || '')
  const [localError, setLocalError] = useState<string | null>(null)

  const placeContainerRef = useRef<HTMLDivElement | null>(null)
  const skipNextPlaceFetchRef = useRef(Boolean(initialValues?.place_name))

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (placeContainerRef.current && !placeContainerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  const fetchPlaceSuggestions = async (rawQuery: string): Promise<PlaceSuggestion[]> => {
    const q = rawQuery.trim()
    if (q.length < 2) return []

    // 1) Primary: backend places endpoint (curated + Open-Meteo + pincode + Nominatim)
    try {
      const res = await fetch(`${apiBaseUrl}/api/year-2027/places?q=${encodeURIComponent(q)}`)
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data.results) && data.results.length > 0) {
          return data.results
        }
      }
    } catch {
      // Fall through cleanly to direct browser geocoders
    }

    // 2) Browser fallback #1: Open-Meteo Geocoding API (CORS-friendly, works even if backend is waking)
    try {
      const cityTerm = q.split(',')[0].trim() || q
      const omRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityTerm)}&count=6&language=en&format=json`
      )
      if (omRes.ok) {
        const omData = await omRes.json()
        if (Array.isArray(omData?.results) && omData.results.length > 0) {
          return omData.results.map((r: any) => {
            const parts = [r.name, r.admin1, r.country].filter(Boolean)
            const lon = Number(r.longitude)
            const isIndia = r.country_code === 'IN' || r.country === 'India'
            return {
              display_name: Array.from(new Set(parts)).join(', '),
              city: r.name,
              pincode: Array.isArray(r.postcodes) && r.postcodes[0] ? String(r.postcodes[0]) : '',
              lat: Number(r.latitude),
              lon,
              timezone_name: r.timezone || (isIndia ? 'Asia/Kolkata' : 'UTC'),
              timezone_offset: isIndia ? 5.5 : Math.round((lon / 15) * 2) / 2,
            }
          })
        }
      }
    } catch {
      // Fall through to Nominatim
    }

    // 3) Browser fallback #2: OpenStreetMap Nominatim directly from user's browser
    try {
      const nomRes = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=5`
      )
      if (nomRes.ok) {
        const nomData = await nomRes.json()
        if (Array.isArray(nomData) && nomData.length > 0) {
          return nomData.map((row: any) => {
            const lat = Number(row.lat)
            const lon = Number(row.lon)
            const disp = String(row.display_name || q)
            const isIndia = disp.toLowerCase().includes('india')
            return {
              display_name: disp,
              city: disp.split(',')[0].trim(),
              pincode: '',
              lat,
              lon,
              timezone_name: isIndia ? 'Asia/Kolkata' : 'UTC',
              timezone_offset: isIndia ? 5.5 : Math.round((lon / 15) * 2) / 2,
            }
          })
        }
      }
    } catch {
      // Ignore cleanly
    }

    // 4) Offline curated subset match
    const term = q.toLowerCase()
    return OFFLINE_FALLBACK_PLACES.filter(
      (p) => p.display_name.toLowerCase().includes(term) || p.pincode.toLowerCase().includes(term)
    )
  }

  useEffect(() => {
    if (skipNextPlaceFetchRef.current) {
      skipNextPlaceFetchRef.current = false
      return
    }
    const q = placeQuery.trim()
    if (q.length < 2) {
      setSuggestions([])
      setShowSuggestions(false)
      return
    }

    let cancelled = false
    const timer = window.setTimeout(async () => {
      setLoadingPlaces(true)
      try {
        const results = await fetchPlaceSuggestions(q)
        if (!cancelled) {
          setSuggestions(results)
          setShowSuggestions(results.length > 0)
        }
      } finally {
        if (!cancelled) setLoadingPlaces(false)
      }
    }, 260)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [placeQuery, apiBaseUrl])

  const handleDobTextChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 8)
    let formatted = digits
    if (digits.length > 2 && digits.length <= 4) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`
    } else if (digits.length > 4) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
    }
    setDobInput(formatted)
    if (localError) setLocalError(null)
  }

  const handleNextStep = () => {
    setLocalError(null)
    if (step === 1) {
      if (!fullName.trim()) {
        setLocalError(
          lang === 'hinglish'
            ? 'Kripya apna naam likhein.'
            : 'Please enter your name.'
        )
        return
      }
      setStep(2)
      return
    }
    if (step === 2) {
      if (!isValidDdmmyyyy(dobInput.trim())) {
        setLocalError(
          lang === 'hinglish'
            ? 'Taareekh sahi format DD/MM/YYYY mein daalein (e.g. 18/08/1995).'
            : 'Please enter Date in DD/MM/YYYY format (e.g. 18/08/1995).'
        )
        return
      }
      setStep(3)
    }
  }

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (step < 3) {
      handleNextStep()
      return
    }
    setLocalError(null)
    const cleanQuery = placeQuery.trim()
    if (!cleanQuery) {
      setLocalError(
        lang === 'hinglish'
          ? 'Kripya apna janm sthan chunein.'
          : 'Please select or enter your birth city.'
      )
      return
    }

    const cleanEmail = emailInput.trim()
    if (requireEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError(
        lang === 'hinglish'
          ? 'Kripya apna sahi email daalein — report ki permanent link yahin bheji jaayegi.'
          : 'Please enter a valid email address so we can send your direct report link.'
      )
      return
    }

    let resolvedPlace = selectedPlace
    const matchesSelected =
      resolvedPlace &&
      resolvedPlace.display_name.trim().toLowerCase() === cleanQuery.toLowerCase()

    if (!matchesSelected) {
      if (suggestions.length > 0) {
        resolvedPlace = suggestions[0]
      } else {
        setResolvingSubmitPlace(true)
        try {
          const liveMatches = await fetchPlaceSuggestions(cleanQuery)
          if (liveMatches.length > 0) {
            resolvedPlace = liveMatches[0]
          }
        } finally {
          setResolvingSubmitPlace(false)
        }
      }

      if (!resolvedPlace) {
        setLocalError(
          lang === 'hinglish'
            ? `"${cleanQuery}" ke coordinates nahi mile. Kripya sahi shehar ya paas ke bade shehar ka naam chunein.`
            : `Could not locate coordinates for "${cleanQuery}". Please choose a city from suggestions.`
        )
        return
      }
      skipNextPlaceFetchRef.current = true
      setSelectedPlace(resolvedPlace)
      setPlaceQuery(resolvedPlace.display_name)
    }
    if (!resolvedPlace) return

    const effectiveUnknown = unknownTime || !time24.trim()
    onSubmit({
      full_name: fullName.trim(),
      dob: dobInput.trim(),
      tob: effectiveUnknown ? '12:00 PM' : format24To12(time24),
      unknown_time: effectiveUnknown,
      place_name: resolvedPlace.display_name || cleanQuery,
      latitude: resolvedPlace.lat,
      longitude: resolvedPlace.lon,
      timezone_offset: resolvedPlace.timezone_offset,
      focus_area: focusArea,
      email: cleanEmail || undefined,
    })
  }

  const handleApplySavedProfile = (profile: UserProfile) => {
    const bd = profile.birthData || ({} as UserProfile['birthData'])
    setFullName(bd.fullName || profile.name || '')
    const dobFmt = isoToDdmmyyyy(bd.dateOfBirth)
    if (dobFmt) setDobInput(dobFmt)
    if (bd.mode === 'partial' || !bd.timeOfBirth) {
      setUnknownTime(true)
      setTime24('')
    } else {
      setUnknownTime(false)
      setTime24(parseTo24Time(bd.timeOfBirth))
    }
    if (bd.placeName) {
      skipNextPlaceFetchRef.current = true
      setPlaceQuery(bd.placeName)
      setSelectedPlace({
        display_name: bd.placeName,
        city: bd.placeName.split(',')[0].trim(),
        pincode: '',
        lat: bd.latitude ?? 28.6139,
        lon: bd.longitude ?? 77.209,
        timezone_name: 'Asia/Kolkata',
        timezone_offset: 5.5,
      })
    }
  }

  // Adaptive Warm Yellow/Gold Card Theme matching our Design 1 / Design 2 / Design 3 palettes
  const cardBg = isBento ? 'var(--d2-tile-gold-bg)' : '#F5D442'
  const cardBorder = isBento ? 'var(--d2-accent-border)' : '#E5C032'
  const inkColor = isBento ? 'var(--d2-text-main)' : '#2D1E12'
  const subColor = isBento ? 'var(--d2-tile-gold-sub)' : '#5C4024'
  const primaryColor = isBento ? 'var(--d2-primary)' : '#9A3412'
  const progressFill = isBento ? 'var(--d2-primary)' : '#C2410C'

  return (
    <div className="max-w-md mx-auto space-y-3">
      {/* Compact Header Context + EN/Hinglish Toggle */}
      <div className="flex items-center justify-between gap-2 px-1">
        {onBackToSaved ? (
          <button
            type="button"
            onClick={onBackToSaved}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer"
            style={{
              backgroundColor: isBento ? 'var(--d2-bg-card)' : '#FFFFFF',
              borderColor: isBento ? 'var(--d2-border)' : '#E5D3B3',
              color: primaryColor,
            }}
          >
            <span className="material-symbols-outlined text-sm">arrow_back</span>
            <span>{lang === 'hinglish' ? 'Logged-in Profile' : 'Saved Profile'}</span>
          </button>
        ) : (
          <span
            className="text-xs font-extrabold uppercase tracking-wider"
            style={{ color: primaryColor }}
          >
            Know Your Year · 2027
          </span>
        )}

        <div
          className="inline-flex items-center p-0.5 rounded-full border"
          style={{
            backgroundColor: isBento ? 'var(--d2-bg-card)' : '#FFFFFF',
            borderColor: isBento ? 'var(--d2-border)' : '#E5D3B3',
          }}
          role="group"
          aria-label="Language toggle"
        >
          {(['en', 'hinglish'] as LanguageMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onLangChange(mode)}
              className="px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer"
              style={
                lang === mode
                  ? { backgroundColor: primaryColor, color: '#FFFFFF' }
                  : { color: subColor }
              }
            >
              {mode === 'en' ? 'English' : 'Hinglish'}
            </button>
          ))}
        </div>
      </div>

      {/* Main Joyful Rounded Golden Step Card */}
      <form
        onSubmit={handleFormSubmit}
        className="rounded-[2rem] p-6 sm:p-7 border shadow-xl space-y-5 transition-all"
        style={{
          backgroundColor: cardBg,
          borderColor: cardBorder,
          color: inkColor,
        }}
      >
        {/* Top Progress Bar + Step Counter (1 / 3, 2 / 3, 3 / 3) */}
        <div className="flex items-center gap-3">
          <div className="flex-1 h-2 rounded-full bg-white/85 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300 ease-out"
              style={{
                width: `${(step / 3) * 100}%`,
                backgroundColor: progressFill,
              }}
            />
          </div>
          <span className="text-xs font-extrabold tabular-nums shrink-0" style={{ color: inkColor }}>
            {step} / 3
          </span>
        </div>

        {/* STEP 1: Name */}
        {step === 1 && (
          <div className="space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-none" style={{ color: inkColor }}>
              {lang === 'hinglish' ? 'Aapka naam?' : "What's your name?"}
            </h1>

            <div className="space-y-1.5">
              <label htmlFor="y27-full-name" className="block text-sm font-bold" style={{ color: inkColor }}>
                {lang === 'hinglish' ? 'Naam' : 'Full Name'}
              </label>
              <input
                id="y27-full-name"
                type="text"
                autoFocus
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value)
                  if (localError) setLocalError(null)
                }}
                placeholder={lang === 'hinglish' ? 'Jaise: Ananya Sharma' : 'e.g. Ananya Sharma'}
                className="w-full px-4 py-3.5 rounded-2xl bg-white text-sm sm:text-base font-semibold border-2 border-transparent focus:outline-none shadow-xs"
                style={{
                  color: inkColor,
                  borderColor: localError ? '#DC2626' : 'rgba(255,255,255,0.9)',
                }}
              />
            </div>

            <p className="text-xs sm:text-sm font-medium leading-relaxed" style={{ color: subColor }}>
              {lang === 'hinglish'
                ? 'English letters mein. Pehla naam aapke 2027 report par chhapega.'
                : 'Your first name will appear cleanly on your 2027 report & story card.'}
            </p>

            {savedProfiles.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold" style={{ color: subColor }}>
                  {lang === 'hinglish' ? 'Quick fill:' : 'Quick fill:'}
                </span>
                {savedProfiles.slice(0, 2).map((prof) => (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => handleApplySavedProfile(prof)}
                    className="px-2.5 py-1 rounded-full bg-white/85 hover:bg-white text-[11px] font-bold cursor-pointer transition-colors"
                    style={{ color: primaryColor }}
                  >
                    {prof.birthData?.fullName || prof.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STEP 2: Date & Time of Birth */}
        {step === 2 && (
          <div className="space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-none" style={{ color: inkColor }}>
              {lang === 'hinglish' ? 'Janm kab hua?' : 'When were you born?'}
            </h1>

            {/* Taareekh / Date (DD/MM/YYYY + calendar button inside pill) */}
            <div className="space-y-1.5">
              <label htmlFor="y27-dob" className="block text-sm font-bold" style={{ color: inkColor }}>
                {lang === 'hinglish' ? 'Taareekh (DD/MM/YYYY)' : 'Date of Birth (DD/MM/YYYY)'}
              </label>
              <div
                className="relative flex items-center w-full rounded-2xl bg-white border-2 px-4 py-1 shadow-xs"
                style={{ borderColor: primaryColor }}
              >
                <input
                  id="y27-dob"
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  value={dobInput}
                  onChange={(e) => handleDobTextChange(e.target.value)}
                  placeholder="dd/mm/yyyy"
                  maxLength={10}
                  className="flex-1 py-2.5 bg-transparent text-sm sm:text-base font-semibold focus:outline-none"
                  style={{ color: inkColor }}
                />
                <div className="relative w-8 h-8 flex items-center justify-center shrink-0 overflow-hidden">
                  <span className="material-symbols-outlined text-lg pointer-events-none" style={{ color: inkColor }}>
                    calendar_today
                  </span>
                  <input
                    type="date"
                    aria-label="Pick birth date from calendar"
                    value={ddmmyyyyToIso(dobInput)}
                    onChange={(e) => {
                      const fmt = isoToDdmmyyyy(e.target.value)
                      if (fmt) {
                        setDobInput(fmt)
                        if (localError) setLocalError(null)
                      }
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Samay / Time */}
            <div className="space-y-2">
              <label htmlFor="y27-tob" className="block text-sm font-bold" style={{ color: inkColor }}>
                {lang === 'hinglish' ? 'Samay' : 'Exact Time of Birth'}
              </label>

              {unknownTime ? (
                <div className="w-full px-4 py-3.5 rounded-2xl bg-white/85 text-xs sm:text-sm font-bold flex items-center gap-2" style={{ color: inkColor }}>
                  <span className="material-symbols-outlined text-base" style={{ color: primaryColor }}>
                    nights_stay
                  </span>
                  <span>
                    {lang === 'hinglish'
                      ? '12:00 PM Noon (Chandra Rashi se calculation)'
                      : '12:00 PM Noon (Chandra Rashi fallback)'}
                  </span>
                </div>
              ) : (
                <div className="relative flex items-center w-full rounded-2xl bg-white px-4 py-1 shadow-xs">
                  <input
                    id="y27-tob"
                    type="time"
                    value={time24}
                    onChange={(e) => setTime24(e.target.value)}
                    className="flex-1 py-2.5 bg-transparent text-sm sm:text-base font-semibold focus:outline-none"
                    style={{ color: inkColor }}
                  />
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer select-none pt-0.5" style={{ color: inkColor }}>
                <input
                  type="checkbox"
                  checked={unknownTime}
                  onChange={(e) => setUnknownTime(e.target.checked)}
                  className="w-4 h-4 accent-blue-700 rounded cursor-pointer"
                />
                <span>
                  {lang === 'hinglish'
                    ? 'Exact samay nahi pata (Moon Sign use karein)'
                    : "I don't know exact time (use 12:00 PM Moon chart)"}
                </span>
              </label>
            </div>

            <p className="text-xs sm:text-sm font-medium leading-relaxed" style={{ color: subColor }}>
              {lang === 'hinglish'
                ? 'Jitna sahi samay, utni sahi kundli. Janm praman patra dekh lijiye.'
                : 'Accurate birth time sharpens Lagna precision; Moon Sign fallback works anytime.'}
            </p>
          </div>
        )}

        {/* STEP 3: Birth Place + Focus Area */}
        {step === 3 && (
          <div className="space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-none" style={{ color: inkColor }}>
              {lang === 'hinglish' ? 'Janm kahan hua?' : 'Where were you born?'}
            </h1>

            <div ref={placeContainerRef} className="relative space-y-1.5">
              <label htmlFor="y27-place" className="block text-sm font-bold" style={{ color: inkColor }}>
                {lang === 'hinglish' ? 'Shehar ya Pincode' : 'City or Pincode'}
              </label>
              <div className="relative flex items-center w-full rounded-2xl bg-white px-4 py-1 shadow-xs">
                <input
                  id="y27-place"
                  type="text"
                  autoFocus
                  value={placeQuery}
                  onChange={(e) => {
                    setPlaceQuery(e.target.value)
                    setSelectedPlace(null)
                    if (localError) setLocalError(null)
                  }}
                  onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                  placeholder={lang === 'hinglish' ? 'Jaise: Jaipur ya 302001' : 'e.g. Jaipur or 302001'}
                  className="flex-1 py-2.5 bg-transparent text-sm sm:text-base font-semibold focus:outline-none"
                  style={{ color: inkColor }}
                />
                <span className="material-symbols-outlined text-lg shrink-0" style={{ color: primaryColor }}>
                  {loadingPlaces ? 'progress_activity' : 'location_on'}
                </span>
              </div>

              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute z-30 left-0 right-0 mt-1 rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden max-h-52 overflow-y-auto">
                  {suggestions.map((s) => (
                    <button
                      key={`${s.display_name}-${s.lat}-${s.lon}`}
                      type="button"
                      onClick={() => {
                        skipNextPlaceFetchRef.current = true
                        setSelectedPlace(s)
                        setPlaceQuery(s.display_name)
                        setShowSuggestions(false)
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-blue-50 transition-colors cursor-pointer flex items-center justify-between gap-2 border-b last:border-b-0 border-slate-100"
                      style={{ color: inkColor }}
                    >
                      <span className="font-semibold truncate">{s.display_name}</span>
                      <span className="text-[10px] font-mono opacity-75 shrink-0">
                        UTC{s.timezone_offset >= 0 ? `+${s.timezone_offset}` : s.timezone_offset}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="text-[11px] font-bold pt-0.5" style={{ color: subColor }}>
                {selectedPlace
                  ? `Lat ${selectedPlace.lat.toFixed(2)}°, Lon ${selectedPlace.lon.toFixed(2)}° · ${selectedPlace.timezone_name}`
                  : lang === 'hinglish'
                    ? 'Shehar type karein aur dropdown se chunein (sahi lat/lon ke liye)'
                    : 'Type your city & pick from suggestions (auto-resolves exact lat/lon)'}
              </div>
            </div>

            {requireEmail && (
              <div className="space-y-1.5">
                <label htmlFor="y27-email" className="block text-sm font-bold" style={{ color: inkColor }}>
                  {lang === 'hinglish'
                    ? 'Email Address (Direct Report Link Ke Liye)'
                    : 'Email Address (for Direct Report Link)'}
                </label>
                <div className="relative flex items-center w-full rounded-2xl bg-white px-4 py-1 shadow-xs">
                  <input
                    id="y27-email"
                    type="email"
                    value={emailInput}
                    onChange={(e) => {
                      setEmailInput(e.target.value)
                      if (localError) setLocalError(null)
                    }}
                    placeholder="you@example.com"
                    className="flex-1 py-2.5 bg-transparent text-sm sm:text-base font-semibold focus:outline-none"
                    style={{ color: inkColor }}
                  />
                  <span className="material-symbols-outlined text-lg shrink-0" style={{ color: primaryColor }}>
                    mail
                  </span>
                </div>
                <p className="text-[11px] font-semibold" style={{ color: subColor }}>
                  {lang === 'hinglish'
                    ? 'Payment ke baad bina login ke report kholne ki link yahin bheji jaayegi.'
                    : 'We email a permanent link so you can reopen your report & PDF anytime without logging in.'}
                </p>
              </div>
            )}

            {/* Optional Focus Hook Pills */}
            <div className="space-y-1.5">
              <span className="block text-sm font-bold" style={{ color: inkColor }}>
                {lang === 'hinglish' ? '2027 Main Focus (Optional)' : 'Focus Area for 2027 (Optional)'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {FOCUS_OPTIONS.map((opt) => {
                  const selected = focusArea === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFocusArea(opt.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer"
                      style={
                        selected
                          ? { backgroundColor: primaryColor, color: '#FFFFFF' }
                          : { backgroundColor: 'rgba(255,255,255,0.85)', color: inkColor }
                      }
                    >
                      <span className="material-symbols-outlined text-xs">{opt.icon}</span>
                      <span>{opt[lang]}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {(localError || errorMsg) && (
          <div className="px-3.5 py-2.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2">
            <span className="material-symbols-outlined text-base shrink-0">error</span>
            <span>{localError || errorMsg}</span>
          </div>
        )}

        {/* Navigation Action Row (Aage / Peeche) */}
        <div className="flex items-center gap-3 pt-1">
          {step > 1 && (
            <button
              type="button"
              onClick={() => {
                setLocalError(null)
                setStep((prev) => (prev === 3 ? 2 : 1))
              }}
              className="px-6 py-3.5 rounded-2xl bg-white hover:bg-white/95 text-sm font-extrabold transition-all cursor-pointer shadow-xs shrink-0"
              style={{ color: primaryColor }}
            >
              {lang === 'hinglish' ? 'Peeche' : 'Back'}
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={handleNextStep}
              className="flex-1 py-3.5 px-6 rounded-2xl text-sm sm:text-base font-extrabold text-white transition-all cursor-pointer shadow-md hover:opacity-95 text-center"
              style={{ backgroundColor: primaryColor }}
            >
              {lang === 'hinglish' ? 'Aage' : 'Next'}
            </button>
          ) : (
            <button
              type="submit"
              disabled={isLoading || resolvingSubmitPlace}
              className="flex-1 py-3.5 px-6 rounded-2xl text-sm sm:text-base font-extrabold text-white transition-all cursor-pointer shadow-md hover:opacity-95 text-center disabled:opacity-60"
              style={{ backgroundColor: primaryColor }}
            >
              {resolvingSubmitPlace
                ? lang === 'hinglish' ? 'Location check ho rahi hai...' : 'Locating city...'
                : submitLabel || (lang === 'hinglish' ? '2027 Report Dekhein' : 'Reveal My 2027')}
            </button>
          )}
        </div>
      </form>

      {onOpenSamplePreview && (
        <div className="text-center pt-1">
          <button
            type="button"
            onClick={onOpenSamplePreview}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer hover:opacity-90"
            style={{
              backgroundColor: isBento ? 'var(--d2-bg-card)' : '#FFFFFF',
              borderColor: isBento ? 'var(--d2-border)' : '#E5D3B3',
              color: primaryColor,
            }}
          >
            <span className="material-symbols-outlined text-sm">picture_as_pdf</span>
            <span>
              {lang === 'hinglish'
                ? 'Pehle Free Sample 8-Page PDF Dekhein →'
                : 'Preview Free 8-Page Sample Report PDF →'}
            </span>
          </button>
        </div>
      )}
    </div>
  )
}

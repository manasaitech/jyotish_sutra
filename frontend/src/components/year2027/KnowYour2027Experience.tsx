import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useDesign } from '../../context/DesignContext'
import { isAdminEmail, isBentoDesign } from '../../designs/registry'
import { LOGO_BASE64, LOGO_BLUE_BASE64 } from '../../assets/logoBase64'
import { authenticatedFetch } from '../../utils/apiClient'
import {
  YEAR_2027_PRICE_INR,
  isPaidTier,
} from '../../utils/subscriptionManager'
import {
  getActiveProfileId,
  getSavedProfiles,
  saveProfile,
} from '../../utils/profileManager'
import type { UserProfile } from '../../types/profile'
import Year2027OnboardingForm, {
  type Year2027FormSubmitPayload,
} from './Year2027OnboardingForm'
import Year2027ReportView from './Year2027ReportView'
import type {
  CachedYear2027ReportItem,
  LanguageMode,
  Year2027ReportData,
} from './types'

const Y27_GUEST_TOKEN_KEY = 'jyotishasutra_y27_guest_token'

function getY27CacheStorageKey(uid: string): string {
  return `jyotishasutra_y27_cached_reports_${uid}`
}

function readGuestToken(): string {
  try {
    return window.localStorage.getItem(Y27_GUEST_TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

function writeGuestToken(token: string) {
  try {
    if (token) {
      window.localStorage.setItem(Y27_GUEST_TOKEN_KEY, token)
    }
  } catch {
    // Ignore storage failures cleanly
  }
}

function readLocalY27Reports(uid?: string | null): CachedYear2027ReportItem[] {
  if (!uid) return []
  try {
    const raw = window.localStorage.getItem(getY27CacheStorageKey(uid))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeLocalY27Reports(uid: string | null | undefined, items: CachedYear2027ReportItem[]) {
  if (!uid) return
  try {
    window.localStorage.setItem(getY27CacheStorageKey(uid), JSON.stringify(items.slice(0, 12)))
  } catch {
    // Ignore quota errors cleanly
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as any).Razorpay) {
      resolve(true)
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

interface KnowYour2027ExperienceProps {
  apiBaseUrl: string
  dashboardBirthData?: any
  dashboardChartData?: any
  dashboardProfiles?: UserProfile[]
  activeProfileId?: string
  embeddedInDashboard?: boolean
  onCaptureBirthDetails?: (payload: Year2027FormSubmitPayload) => Promise<void> | void
}

const CALC_STEPS = [
  {
    en: 'Computing Lahiri Sidereal Lagna & Chandra Rashi...',
    hinglish: 'Lahiri Sidereal Lagna aur Chandra Rashi calculate ho rahi hai...',
  },
  {
    en: 'Mapping 2027 Vimshottari Dasha & Saturn/Jupiter Gochar...',
    hinglish: '2027 Dasha, Guru aur Shani Gochar check kiye ja rahe hain...',
  },
  {
    en: 'Calculating 2027 Varshaphala (Muntha & Year Lord)...',
    hinglish: '2027 Varshaphala Muntha aur Varshesh (Year Lord) nikal rahe hain...',
  },
  {
    en: 'Weighting Jan–Dec by Bhinna Ashtakavarga & Eclipses...',
    hinglish: 'Bhinna Ashtakavarga aur 2027 Grahan ke hisaab se 12 mahine score ho rahe hain...',
  },
]

const FOCUS_OPTIONS = [
  { id: 'all', icon: 'auto_awesome', en: 'Complete 2027 Overview', hinglish: 'Poora 2027 (All-Round)' },
  { id: 'career', icon: 'work_outline', en: 'Career / Job', hinglish: 'Career / Naukri' },
  { id: 'finance', icon: 'currency_rupee', en: 'Finance / Wealth', hinglish: 'Paisa / Business' },
  { id: 'love', icon: 'favorite_border', en: 'Love / Marriage', hinglish: 'Love / Shaadi' },
  { id: 'health', icon: 'school', en: 'Health / Education', hinglish: 'Health / Padhai' },
]

function formatDisplayDob(raw: string | undefined): string {
  if (!raw) return '—'
  const clean = raw.slice(0, 10)
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  return clean
}

function formatDisplayTime(timeStr: string | undefined, mode?: string): string {
  if (mode === 'partial' || !timeStr) return '12:00 PM (Noon Fallback)'
  const upper = timeStr.trim().toUpperCase()
  if (upper.includes('AM') || upper.includes('PM')) return upper
  const [hStr, mStr] = upper.split(':')
  const h24 = Number(hStr)
  const mins = String(Number(mStr || 0)).padStart(2, '0')
  if (Number.isNaN(h24)) return timeStr
  const period = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${String(h12).padStart(2, '0')}:${mins} ${period}`
}

function profileToSubmitPayload(profile: UserProfile, focusArea: string): Year2027FormSubmitPayload {
  const bd = profile.birthData || ({} as UserProfile['birthData'])
  const unknownTime = bd.mode === 'partial' || !bd.timeOfBirth
  return {
    full_name: bd.fullName || (bd as any).name || profile.name || 'Seeker',
    dob: formatDisplayDob(bd.dateOfBirth || (bd as any).date_of_birth || '1995-01-01'),
    tob: unknownTime ? '12:00 PM' : formatDisplayTime(bd.timeOfBirth || (bd as any).time_of_birth),
    unknown_time: unknownTime,
    place_name: bd.placeName || (bd as any).place_name || (bd as any).location || 'New Delhi, India',
    latitude: bd.latitude ?? 28.6139,
    longitude: bd.longitude ?? 77.209,
    focus_area: focusArea,
  }
}

const EMPTY_PROFILES: UserProfile[] = []

function buildProfilesSignature(
  profiles: UserProfile[],
  birthData: any,
  activeId?: string,
  uid?: string
): string {
  const parts = profiles.map(
    (p) =>
      `${p.id}:${p.birthData?.dateOfBirth || (p.birthData as any)?.date_of_birth || ''}:${
        p.birthData?.fullName || p.name || ''
      }`
  )
  const bDob = birthData?.dateOfBirth || birthData?.date_of_birth || ''
  const bName = birthData?.fullName || birthData?.name || ''
  return `${uid || ''}|${activeId || ''}|${bDob}|${bName}|${parts.join(',')}`
}

export default function KnowYour2027Experience({
  apiBaseUrl,
  dashboardBirthData,
  dashboardChartData,
  dashboardProfiles = EMPTY_PROFILES,
  activeProfileId,
  embeddedInDashboard = false,
  onCaptureBirthDetails,
}: KnowYour2027ExperienceProps) {
  const { user, loading: authLoading, grantYear2027Access } = useAuth()
  const { activeDesign, isAdmin } = useDesign()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const isBento = isBentoDesign(activeDesign)
  const isAdminUser = Boolean(isAdmin || isAdminEmail(user?.email))

  const [hasAccess, setHasAccess] = useState<boolean>(false)
  const [canGenerateNew, setCanGenerateNew] = useState<boolean>(false)
  const [isUnlimitedAccess, setIsUnlimitedAccess] = useState<boolean>(false)
  const [creditsRemaining, setCreditsRemaining] = useState<number>(0)
  const [cachedReports, setCachedReports] = useState<CachedYear2027ReportItem[]>([])
  const [autoOpenStoryOnMount, setAutoOpenStoryOnMount] = useState<boolean>(false)
  const [isAdditionalPaywallOpen, setIsAdditionalPaywallOpen] = useState<boolean>(false)
  const [guestCheckoutPending, setGuestCheckoutPending] = useState<Year2027FormSubmitPayload | null>(null)
  const [guestEmail, setGuestEmail] = useState<string>('')
  const [emailedTo, setEmailedTo] = useState<string | null>(null)
  const [directReportLink, setDirectReportLink] = useState<string | null>(null)
  const [copiedLink, setCopiedLink] = useState<boolean>(false)
  const [isSampleModalOpen, setIsSampleModalOpen] = useState<boolean>(false)
  const [checkingAccess, setCheckingAccess] = useState<boolean>(true)
  const [unlockingPayment, setUnlockingPayment] = useState<boolean>(false)
  const [paymentStatusMsg, setPaymentStatusMsg] = useState<string | null>(null)
  const [lastPendingOrder, setLastPendingOrder] = useState<{
    orderId: string
    passId?: string
    isFamilyAddon?: boolean
    payload?: Year2027FormSubmitPayload
  } | null>(null)
  const [paywallError, setPaywallError] = useState<string | null>(null)
  const [samplePdfUrl, setSamplePdfUrl] = useState<string | null>(null)
  const [samplePdfLoading, setSamplePdfLoading] = useState<boolean>(false)
  const [samplePdfError, setSamplePdfError] = useState<string | null>(null)

  const [lang, setLang] = useState<LanguageMode>('en')
  const [report, setReport] = useState<Year2027ReportData | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [loaderStepIdx, setLoaderStepIdx] = useState(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [savedProfiles, setSavedProfiles] = useState<UserProfile[]>([])
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(activeProfileId || null)
  const [focusArea, setFocusArea] = useState<string>('all')
  const [useCustomForm, setUseCustomForm] = useState(false)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1)
  const [formDraft, setFormDraft] = useState<Year2027FormSubmitPayload | null>(null)
  const [hydratingProfile, setHydratingProfile] = useState(false)

  const lastAppliedSigRef = useRef<string>('')
  const hydratedUidRef = useRef<string | null>(null)
  const syncSignature = useMemo(
    () => buildProfilesSignature(dashboardProfiles, dashboardBirthData, activeProfileId, user?.uid),
    [dashboardProfiles, dashboardBirthData, activeProfileId, user?.uid]
  )

  useEffect(() => {
    if (lastAppliedSigRef.current === syncSignature) {
      return
    }
    lastAppliedSigRef.current = syncSignature

    const localList = getSavedProfiles().filter(
      (p) => p?.birthData?.dateOfBirth || (p?.birthData as any)?.date_of_birth
    )
    const propList = (dashboardProfiles || []).filter(
      (p) => p?.birthData?.dateOfBirth || (p?.birthData as any)?.date_of_birth
    )

    // Build merged list preferring passed dashboard props + active dashboardBirthData if present
    const mergedMap = new Map<string, UserProfile>()
    for (const p of [...propList, ...localList]) {
      mergedMap.set(p.id, p)
    }

    if (
      dashboardBirthData &&
      (dashboardBirthData.dateOfBirth || dashboardBirthData.date_of_birth)
    ) {
      const id = activeProfileId || user?.uid || 'active_dashboard_profile'
      if (!mergedMap.has(id)) {
        mergedMap.set(id, {
          id,
          name: dashboardBirthData.fullName || dashboardBirthData.name || user?.displayName || 'Seeker',
          relationship: dashboardBirthData.relationship || 'Self',
          birthData: {
            ...dashboardBirthData,
            fullName:
              dashboardBirthData.fullName || dashboardBirthData.name || user?.displayName || 'Seeker',
            dateOfBirth: String(
              dashboardBirthData.dateOfBirth || dashboardBirthData.date_of_birth
            ).slice(0, 10),
            timeOfBirth: dashboardBirthData.timeOfBirth || dashboardBirthData.time_of_birth,
            placeName:
              dashboardBirthData.placeName ||
              dashboardBirthData.place_name ||
              dashboardBirthData.location ||
              'New Delhi, India',
          },
          chartData: dashboardChartData || {},
          createdAt: new Date().toISOString(),
        })
      }
    }

    const merged = Array.from(mergedMap.values())
    setSavedProfiles(merged)

    if (merged.length > 0) {
      const storedActiveId = activeProfileId || getActiveProfileId()
      const preferred =
        (storedActiveId && merged.find((p) => p.id === storedActiveId)) ||
        (user?.uid && merged.find((p) => p.id === user.uid)) ||
        merged[0]
      setSelectedProfileId((prev) => (prev && merged.some((p) => p.id === prev) ? prev : preferred.id))
    }
  }, [syncSignature, dashboardProfiles, dashboardBirthData, dashboardChartData, activeProfileId, user?.uid, user?.displayName])

  // Verify server-side entitlement & load persistently cached reports (1 payment = 1 report; supports no-login guests & ?pass= direct URL)
  useEffect(() => {
    if (authLoading) return

    const passFromUrl = (searchParams.get('pass') || '').trim()
    const reportFromUrl = (searchParams.get('report') || '').trim()

    if (!user?.uid) {
      if (passFromUrl) {
        writeGuestToken(passFromUrl)
      }
      const gToken = passFromUrl || readGuestToken()
      const guestLocal = passFromUrl ? [] : readLocalY27Reports('guest')
      if (guestLocal.length > 0) {
        const pickedLocal =
          (reportFromUrl && guestLocal.find((r) => r.profile_key === reportFromUrl)) || guestLocal[0]
        setCachedReports(guestLocal)
        setHasAccess(true)
        setReport((prev) => prev || pickedLocal.report)
        setAutoOpenStoryOnMount(false)
      }

      if (!gToken) {
        setHasAccess(guestLocal.length > 0)
        setCanGenerateNew(false)
        setCreditsRemaining(0)
        setCheckingAccess(false)
        return
      }

      const initialDirect = `https://jyotishasutra.com/know-your-2027?pass=${encodeURIComponent(gToken)}${
        reportFromUrl ? `&report=${encodeURIComponent(reportFromUrl)}` : ''
      }`
      setDirectReportLink(initialDirect)

      let cancelled = false
      const controller = new AbortController()
      const timeoutId = window.setTimeout(() => controller.abort(), 7000)

      fetch(`${apiBaseUrl}/api/year-2027/cached-reports`, {
        headers: { 'X-Year2027-Guest-Token': gToken },
        signal: controller.signal,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (cancelled) return
          if (data && data.access) {
            const srvReports: CachedYear2027ReportItem[] = Array.isArray(data.reports) ? data.reports : []
            if (srvReports.length > 0) {
              const matched =
                (reportFromUrl && srvReports.find((r) => r.profile_key === reportFromUrl)) || srvReports[0]
              setCachedReports(srvReports)
              writeLocalY27Reports('guest', srvReports)
              setReport((prev) => prev || matched.report)
              setAutoOpenStoryOnMount(false)
            }
            setHasAccess(Boolean(data.access.has_access || srvReports.length > 0))
            setCanGenerateNew(Boolean(data.access.can_generate_new))
            setCreditsRemaining(Number(data.access.credits_remaining || 0))
          }
        })
        .catch(() => {
          if (!cancelled && guestLocal.length === 0) {
            setHasAccess(false)
          }
        })
        .finally(() => {
          window.clearTimeout(timeoutId)
          if (!cancelled) setCheckingAccess(false)
        })

      return () => {
        cancelled = true
        window.clearTimeout(timeoutId)
        controller.abort()
      }
    }

    const localCached = readLocalY27Reports(user.uid)
    if (localCached.length > 0) {
      setCachedReports(localCached)
      setHasAccess(true)
      setReport((prev) => prev || localCached[0].report)
      setAutoOpenStoryOnMount(false)
    }

    const optimisticPaid =
      isAdminUser ||
      user.subscriptionTier === 'standard' ||
      user.subscriptionTier === 'pro' ||
      Boolean(user.year2027Unlocked) ||
      isPaidTier()
    if (optimisticPaid) {
      setHasAccess(true)
      if (isAdminUser) {
        setIsUnlimitedAccess(true)
        setCanGenerateNew(true)
        setCreditsRemaining(999999)
      } else if (localCached.length === 0) {
        setCanGenerateNew(true)
      }
    }

    let cancelled = false
    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), 7000)

    authenticatedFetch(`${apiBaseUrl}/api/year-2027/cached-reports`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return
        if (data && data.access) {
          const srvReports: CachedYear2027ReportItem[] = Array.isArray(data.reports) ? data.reports : []
          if (srvReports.length > 0) {
            setCachedReports(srvReports)
            writeLocalY27Reports(user.uid, srvReports)
            setReport((prev) => prev || srvReports[0].report)
            setAutoOpenStoryOnMount(false)
          }
          const unlimited = Boolean(data.access.is_unlimited || data.access.is_admin || isAdminUser)
          setIsUnlimitedAccess(unlimited)
          setHasAccess(Boolean(data.access.has_access || srvReports.length > 0 || unlimited))
          setCanGenerateNew(Boolean(data.access.can_generate_new || unlimited))
          setCreditsRemaining(unlimited ? 999999 : Number(data.access.credits_remaining || 0))
          if (data.access.has_access && data.access.reason === 'year_2027_pass') {
            grantYear2027Access()
          }
        } else if (!optimisticPaid && localCached.length === 0) {
          setHasAccess(false)
        }
      })
      .catch(() => {
        if (!cancelled && !optimisticPaid && localCached.length === 0) {
          setHasAccess(false)
        }
      })
      .finally(() => {
        window.clearTimeout(timeoutId)
        if (!cancelled) setCheckingAccess(false)
      })

    return () => {
      cancelled = true
      window.clearTimeout(timeoutId)
      controller.abort()
    }
  }, [apiBaseUrl, authLoading, user?.uid, user?.subscriptionTier, user?.year2027Unlocked, isAdminUser, searchParams])

  // Hydrate from backend profile store once per signed-in uid (with timeout so it can never hang)
  useEffect(() => {
    if (embeddedInDashboard || authLoading || !user?.uid) return
    if (hydratedUidRef.current === user.uid) return
    hydratedUidRef.current = user.uid

    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), 8000)
    let cancelled = false

    setHydratingProfile(true)
    authenticatedFetch(`${apiBaseUrl}/api/profile/${user.uid}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return
        if (data && data.exists && data.birth_details) {
          const bd = data.birth_details
          const dobVal = bd.dateOfBirth || bd.date_of_birth
          if (!dobVal) return
          const fullName = bd.fullName || bd.name || user.displayName || 'Seeker'
          const hydrated: UserProfile = {
            id: user.uid,
            name: fullName,
            relationship: 'Self',
            birthData: {
              ...bd,
              fullName,
              dateOfBirth: String(dobVal).slice(0, 10),
              timeOfBirth:
                bd.timeOfBirth ||
                (bd.time_of_birth ? String(bd.time_of_birth).slice(0, 5) : undefined),
              placeName: bd.placeName || bd.place_name || bd.location || 'New Delhi, India',
              latitude: bd.latitude ?? 28.6139,
              longitude: bd.longitude ?? 77.209,
            },
            chartData: data.chart_summary || data.natal_chart || {},
            computed: data.computed,
            createdAt: new Date().toISOString(),
          }
          const updated = saveProfile(hydrated)
          setSavedProfiles(updated.filter((p) => p?.birthData?.dateOfBirth))
          setSelectedProfileId((prev) => prev || hydrated.id)
        }
      })
      .catch(() => {
        // Safe fallback to local profiles
      })
      .finally(() => {
        window.clearTimeout(timeoutId)
        if (!cancelled) setHydratingProfile(false)
      })

    return () => {
      cancelled = true
      window.clearTimeout(timeoutId)
      controller.abort()
    }
  }, [apiBaseUrl, embeddedInDashboard, authLoading, user?.uid, user?.displayName])

  useEffect(() => {
    if (!isLoading) return
    setLoaderStepIdx(0)
    const timer = window.setInterval(() => {
      setLoaderStepIdx((prev) => (prev + 1) % CALC_STEPS.length)
    }, 650)
    return () => window.clearInterval(timer)
  }, [isLoading])

  // Load inline Sample 8-page PDF directly for unpaid logged-in users or when guest opens sample preview
  useEffect(() => {
    if (checkingAccess || ((hasAccess || !user) && !isSampleModalOpen)) return

    let active = true
    let objectUrl: string | null = null
    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), 30000)

    setSamplePdfLoading(true)
    setSamplePdfError(null)
    fetch(`${apiBaseUrl}/api/year-2027/sample-pdf?lang=${encodeURIComponent(lang)}&inline=1`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load sample PDF preview.')
        return res.blob()
      })
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setSamplePdfUrl(objectUrl)
      })
      .catch((err: any) => {
        if (!active || err?.name === 'AbortError') return
        setSamplePdfError(err?.message || 'Unable to load sample PDF preview.')
      })
      .finally(() => {
        window.clearTimeout(timeoutId)
        if (active) setSamplePdfLoading(false)
      })

    return () => {
      active = false
      window.clearTimeout(timeoutId)
      controller.abort()
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [apiBaseUrl, checkingAccess, hasAccess, user, isSampleModalOpen, lang])

  useEffect(() => {
    if (!checkingAccess && !hasAccess && searchParams.get('sample') === '1') {
      const el = document.getElementById('y27-sample-frame')
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [checkingAccess, hasAccess, searchParams])

  const handleDownloadSamplePdf = async () => {
    setPaywallError(null)
    try {
      let urlToUse = samplePdfUrl
      let createdTempUrl = false
      if (!urlToUse) {
        const res = await fetch(`${apiBaseUrl}/api/year-2027/sample-pdf?lang=${encodeURIComponent(lang)}`)
        if (!res.ok) throw new Error('Unable to download sample PDF.')
        const blob = await res.blob()
        urlToUse = URL.createObjectURL(blob)
        createdTempUrl = true
      }
      const a = document.createElement('a')
      a.href = urlToUse
      a.download = `JyotishaSutra-2027-Sample-Report-${lang}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      if (createdTempUrl) {
        URL.revokeObjectURL(urlToUse)
      }
    } catch (err: any) {
      setPaywallError(err?.message || 'Unable to download sample PDF right now.')
    }
  }

  const executeReportRequest = async (
    payload: Year2027FormSubmitPayload,
    guestTokenOverride?: string
  ) => {
    setErrorMsg(null)
    setFormDraft(payload)
    setIsLoading(true)

    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), 45000)

    try {
      const gToken = guestTokenOverride || readGuestToken()
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (!user && gToken) {
        headers['X-Year2027-Guest-Token'] = gToken
      }
      const res = await authenticatedFetch(`${apiBaseUrl}/api/year-2027/report`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
      const data = await res.json().catch(() => ({}))
      if (res.status === 402 || res.status === 401) {
        const errCode = typeof data?.detail === 'object' ? data.detail.code : ''
        const payMsg =
          typeof data?.detail === 'object' ? data.detail.message : data?.detail
        setPaywallError(payMsg || 'Unlock Know Your Year 2027 for ₹89.')
        if (errCode === 'PAYMENT_REQUIRED_FOR_ADDITIONAL' && cachedReports.length > 0) {
          setCanGenerateNew(false)
          setCreditsRemaining(0)
          setUseCustomForm(false)
          setReport(cachedReports[0].report)
          setIsAdditionalPaywallOpen(true)
        } else if (!user) {
          setGuestCheckoutPending(payload)
          setHasAccess(false)
          setReport(null)
        } else {
          setHasAccess(false)
          setReport(null)
        }
        return
      }
      if (!res.ok) {
        const errText = typeof data?.detail === 'object' ? data.detail.message : data?.detail
        throw new Error(errText || 'Could not calculate 2027 forecast.')
      }

      const pKey = String(data.profile_key || `${payload.full_name}_${payload.dob}`)
      const entry: CachedYear2027ReportItem = {
        report_id: `Y27R-${Date.now().toString(36).toUpperCase()}`,
        profile_key: pKey,
        full_name: data.natal?.full_name || payload.full_name,
        dob: data.natal?.dob || payload.dob,
        tob: data.natal?.tob || payload.tob || '12:00 PM',
        place_name: data.natal?.place_name || payload.place_name,
        created_at: new Date().toISOString(),
        report: data,
      }
      const nextList = [entry, ...cachedReports.filter((r) => r.profile_key !== pKey)]
      setCachedReports(nextList)
      writeLocalY27Reports(user?.uid || 'guest', nextList)

      const unlimited = Boolean(data.is_unlimited || isUnlimitedAccess || isAdminUser)
      if (unlimited) {
        setIsUnlimitedAccess(true)
        setCreditsRemaining(999999)
        setCanGenerateNew(true)
      } else if (typeof data.credits_remaining === 'number') {
        setCreditsRemaining(data.credits_remaining)
        setCanGenerateNew(data.credits_remaining > 0)
      } else if (!data.from_cache) {
        const nextCredits = Math.max(0, creditsRemaining - 1)
        setCreditsRemaining(nextCredits)
        setCanGenerateNew(nextCredits > 0)
      }

      if (!user && gToken) {
        try {
          const nextUrl = `${window.location.pathname}?pass=${encodeURIComponent(gToken)}&report=${encodeURIComponent(pKey)}`
          window.history.replaceState(null, '', nextUrl)
        } catch {
          // Ignore cleanly
        }
        setDirectReportLink(
          data.direct_link ||
            `https://jyotishasutra.com/know-your-2027?pass=${encodeURIComponent(gToken)}&report=${encodeURIComponent(pKey)}`
        )
        if (data.emailed_to) {
          setEmailedTo(String(data.emailed_to))
        }
      }

      setGuestCheckoutPending(null)
      setUseCustomForm(false)
      setAutoOpenStoryOnMount(!data.from_cache)
      setReport(data)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setErrorMsg(
          lang === 'hinglish'
            ? 'Server response slow hai. Kripya dobara try karein.'
            : 'Calculation timed out. Please try again.'
        )
      } else {
        setErrorMsg(err.message || 'Unable to connect to the calculation engine. Please try again.')
      }
    } finally {
      window.clearTimeout(timeoutId)
      setIsLoading(false)
    }
  }

  const formatGatewayError = (rawMsg?: string | null) => {
    const msg = (rawMsg || '').trim()
    if (!msg) return 'Payment was not completed at Razorpay.'
    if (msg.toLowerCase().includes('registered website')) {
      return `Razorpay blocked checkout on this domain (${window.location.hostname}): "${msg}". Add ${window.location.origin} under Razorpay Dashboard -> Settings -> Website & App Details.`
    }
    return msg
  }

  const reconcileGuestOrder = async (
    orderId: string,
    passId: string,
    payloadForReport?: Year2027FormSubmitPayload,
    showPendingNotice = false
  ): Promise<boolean> => {
    const gToken = readGuestToken()
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (gToken) headers['X-Year2027-Guest-Token'] = gToken

    try {
      const recRes = await fetch(`${apiBaseUrl}/api/billing/reconcile-year2027-guest-order`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          order_id: orderId,
          pass_id: passId,
          full_name: payloadForReport?.full_name || formDraft?.full_name || '',
          email: (payloadForReport?.email || guestEmail || formDraft?.email || '').trim(),
        }),
      })
      const recData = await recRes.json().catch(() => ({}))
      if (recRes.ok && recData.paid && recData.guest_token) {
        writeGuestToken(recData.guest_token)
        try {
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}?pass=${encodeURIComponent(recData.guest_token)}`
          )
        } catch {
          // Ignore cleanly
        }
        setDirectReportLink(
          recData.direct_link ||
            `https://jyotishasutra.com/know-your-2027?pass=${encodeURIComponent(recData.guest_token)}`
        )
        if (recData.emailed_to) {
          setGuestEmail((prev) => prev || String(recData.emailed_to))
        }
        setLastPendingOrder(null)
        setPaywallError(null)
        setPaymentStatusMsg(
          lang === 'hinglish'
            ? 'Payment Confirm Ho Gayi! Aapka 2027 report ban raha hai...'
            : 'Payment confirmed! Generating your personalized 2027 report...'
        )
        setHasAccess(true)
        setCanGenerateNew(true)
        setCreditsRemaining(Number(recData.credits_remaining ?? 1))
        if (payloadForReport) {
          await executeReportRequest(payloadForReport, recData.guest_token)
        }
        return true
      }

      if (recData?.status === 'failed' && recData?.error_description) {
        setPaywallError(formatGatewayError(recData.error_description))
      } else if (showPendingNotice && recRes.ok && recData?.paid === false) {
        setPaywallError(
          lang === 'hinglish'
            ? 'Payment abhi complete nahi hui hai. Agar paise kat gaye hain to kuch second baad dobara Verify par click karein.'
            : 'Payment is not completed yet. If your account was debited, click Verify Status again in a moment.'
        )
      }
    } catch {
      // Ignore network hiccups during reconciliation cleanly
    }
    return false
  }

  const reconcileLoggedInOrder = async (
    orderId: string,
    payloadForReport?: Year2027FormSubmitPayload,
    isFamilyAddon = false,
    showPendingNotice = false
  ): Promise<boolean> => {
    try {
      const recRes = await authenticatedFetch(`${apiBaseUrl}/api/billing/reconcile-year2027-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: orderId }),
      })
      const recData = await recRes.json().catch(() => ({}))
      if (recRes.ok && recData.paid) {
        setLastPendingOrder(null)
        setPaywallError(null)
        setPaymentStatusMsg(
          lang === 'hinglish'
            ? 'Payment Confirm Ho Gayi! Aapka 2027 report taiyaar ho raha hai...'
            : 'Payment confirmed! Preparing your personalized 2027 report...'
        )
        grantYear2027Access()
        setHasAccess(true)
        setCanGenerateNew(true)
        if (typeof recData.credits_remaining === 'number') {
          setCreditsRemaining(Number(recData.credits_remaining))
        }
        const payloadToRun: Year2027FormSubmitPayload | null =
          payloadForReport || (!isFamilyAddon ? formDraft : null)
        if (payloadToRun) {
          await executeReportRequest(payloadToRun)
          return true
        }
        if (isFamilyAddon) {
          setIsAdditionalPaywallOpen(false)
          setUseCustomForm(true)
          setReport(null)
          setFormDraft(null)
          setWizardStep(1)
        }
        setPaymentStatusMsg(null)
        return true
      }

      if (recData?.status === 'failed' && recData?.error_description) {
        setPaywallError(formatGatewayError(recData.error_description))
      } else if (showPendingNotice && recRes.ok && recData?.paid === false) {
        setPaywallError(
          lang === 'hinglish'
            ? 'Payment abhi complete nahi hui hai. Agar paise kat gaye hain to kuch second baad dobara Verify par click karein.'
            : 'Payment is not completed yet. If your account was debited, click Verify Status again in a moment.'
        )
      }
    } catch {
      // Ignore network hiccups during reconciliation cleanly
    }
    return false
  }

  const handleUnlockYear2027 = async (
    openFamilyFormOnSuccess = false,
    guestPayloadOnSuccess?: Year2027FormSubmitPayload
  ) => {
    setPaywallError(null)
    setPaymentStatusMsg(null)
    setUnlockingPayment(true)
    const isGuestFlow = !user

    try {
      const existingGuestToken = isGuestFlow ? readGuestToken() : ''
      const guestHeaders: Record<string, string> = { 'Content-Type': 'application/json' }
      if (existingGuestToken) {
        guestHeaders['X-Year2027-Guest-Token'] = existingGuestToken
      }
      const checkoutEmail = (
        guestPayloadOnSuccess?.email ||
        guestEmail ||
        formDraft?.email ||
        user?.email ||
        ''
      ).trim()

      const orderRes = isGuestFlow
        ? await fetch(`${apiBaseUrl}/api/billing/create-year2027-guest-order`, {
            method: 'POST',
            headers: guestHeaders,
            body: JSON.stringify({
              full_name: guestPayloadOnSuccess?.full_name || formDraft?.full_name || '',
              email: checkoutEmail,
            }),
          })
        : await authenticatedFetch(`${apiBaseUrl}/api/billing/create-year2027-order`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
          })
      const orderData = await orderRes.json().catch(() => ({}))
      if (!orderRes.ok) {
        const msg =
          typeof orderData?.detail === 'object' ? orderData.detail.message : orderData?.detail
        throw new Error(msg || 'Could not initiate ₹89 checkout.')
      }

      if (orderData.already_unlocked && orderData.can_generate_new) {
        if (!isGuestFlow) grantYear2027Access()
        if (orderData.guest_token) writeGuestToken(orderData.guest_token)
        setHasAccess(true)
        setCanGenerateNew(true)
        setCreditsRemaining(Number(orderData.credits_remaining ?? 1))
        setUnlockingPayment(false)
        const payloadToRun: Year2027FormSubmitPayload | null =
          guestPayloadOnSuccess || (!openFamilyFormOnSuccess ? formDraft : null)
        if (payloadToRun) {
          await executeReportRequest(payloadToRun, orderData.guest_token || existingGuestToken)
          return
        }
        if (openFamilyFormOnSuccess) {
          setIsAdditionalPaywallOpen(false)
          setUseCustomForm(true)
          setReport(null)
          setFormDraft(null)
          setWizardStep(1)
        }
        return
      }

      if (orderData.order_id) {
        setLastPendingOrder({
          orderId: String(orderData.order_id),
          passId: isGuestFlow && orderData.pass_id ? String(orderData.pass_id) : undefined,
          isFamilyAddon: Boolean(openFamilyFormOnSuccess),
          payload: guestPayloadOnSuccess || (!openFamilyFormOnSuccess ? formDraft || undefined : undefined),
        })
      }

      const loaded = await loadRazorpayCheckoutScript()
      if (!loaded) {
        throw new Error('Unable to load Razorpay Checkout. Please check your connection.')
      }

      const brandLogo = isBento ? LOGO_BLUE_BASE64 : LOGO_BASE64
      let handlerTriggered = false
      const rzp = new (window as any).Razorpay({
        key: orderData.key_id,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: 'JyotishaSutra AI',
        description: openFamilyFormOnSuccess
          ? `Additional Family/Friend 2027 Report (₹${YEAR_2027_PRICE_INR})`
          : `Know Your Year: 2027 Full Report + PDF (₹${YEAR_2027_PRICE_INR})`,
        image: brandLogo,
        order_id: orderData.order_id,
        prefill: {
          name: orderData.user?.name || guestPayloadOnSuccess?.full_name || user?.displayName || 'Seeker',
          email: orderData.user?.email || checkoutEmail || user?.email || '',
          contact: orderData.user?.phone || '',
        },
        theme: {
          color: isBento ? '#1D4ED8' : '#C2410C',
        },
        modal: {
          ondismiss: async () => {
            if (!handlerTriggered && orderData.order_id) {
              setPaymentStatusMsg(
                lang === 'hinglish' ? 'Payment status check ho raha hai...' : 'Verifying payment status...'
              )
              if (isGuestFlow && orderData.pass_id) {
                await reconcileGuestOrder(
                  String(orderData.order_id),
                  String(orderData.pass_id),
                  guestPayloadOnSuccess,
                  false
                )
              } else if (!isGuestFlow) {
                await reconcileLoggedInOrder(
                  String(orderData.order_id),
                  !openFamilyFormOnSuccess ? formDraft || undefined : undefined,
                  openFamilyFormOnSuccess,
                  false
                )
              }
              setPaymentStatusMsg(null)
            }
            setUnlockingPayment(false)
          },
        },
        handler: async (response: any) => {
          handlerTriggered = true
          setPaymentStatusMsg(
            lang === 'hinglish'
              ? 'Payment Confirm Ho Gayi! Aapka 2027 report verify & generate ho raha hai...'
              : 'Payment confirmed! Verifying & generating your 2027 report...'
          )
          try {
            const verifyRes = isGuestFlow
              ? await fetch(`${apiBaseUrl}/api/billing/verify-year2027-guest-payment`, {
                  method: 'POST',
                  headers: guestHeaders,
                  body: JSON.stringify({
                    razorpay_payment_id: response.razorpay_payment_id,
                    razorpay_order_id: response.razorpay_order_id,
                    razorpay_signature: response.razorpay_signature,
                    pass_id: orderData.pass_id,
                    full_name: guestPayloadOnSuccess?.full_name || formDraft?.full_name || '',
                    email: checkoutEmail,
                    frontend_origin: window.location.origin,
                  }),
                })
              : await authenticatedFetch(
                  `${apiBaseUrl}/api/billing/verify-year2027-payment`,
                  {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      razorpay_payment_id: response.razorpay_payment_id,
                      razorpay_order_id: response.razorpay_order_id,
                      razorpay_signature: response.razorpay_signature,
                    }),
                  }
                )
            const verifyData = await verifyRes.json().catch(() => ({}))
            if (!verifyRes.ok || !verifyData.success) {
              throw new Error(verifyData.detail || 'Payment verification failed.')
            }
            setLastPendingOrder(null)
            if (isGuestFlow && verifyData.guest_token) {
              writeGuestToken(verifyData.guest_token)
              try {
                const nextUrl = `${window.location.pathname}?pass=${encodeURIComponent(verifyData.guest_token)}`
                window.history.replaceState(null, '', nextUrl)
              } catch {
                // Ignore history API restrictions cleanly
              }
              setDirectReportLink(
                verifyData.direct_link ||
                  `https://jyotishasutra.com/know-your-2027?pass=${encodeURIComponent(verifyData.guest_token)}`
              )
              if (verifyData.emailed_to) {
                setGuestEmail((prev) => prev || String(verifyData.emailed_to))
              }
            } else {
              grantYear2027Access()
            }
            setHasAccess(true)
            setCanGenerateNew(true)
            setCreditsRemaining(Number(verifyData.credits_remaining ?? 1))
            const payloadToRun: Year2027FormSubmitPayload | null =
              guestPayloadOnSuccess || (!openFamilyFormOnSuccess ? formDraft : null)
            if (payloadToRun) {
              await executeReportRequest(payloadToRun, verifyData.guest_token)
              return
            }
            if (openFamilyFormOnSuccess) {
              setIsAdditionalPaywallOpen(false)
              setUseCustomForm(true)
              setReport(null)
              setFormDraft(null)
              setWizardStep(1)
            }
          } catch (verErr: any) {
            setPaymentStatusMsg(null)
            setPaywallError(formatGatewayError(verErr?.message || 'Payment verification failed.'))
          } finally {
            setUnlockingPayment(false)
          }
        },
      })
      rzp.on?.('payment.failed', (failResp: any) => {
        const desc = failResp?.error?.description || failResp?.error?.reason || 'Payment failed at Razorpay.'
        setPaymentStatusMsg(null)
        setPaywallError(formatGatewayError(desc))
        setUnlockingPayment(false)
      })
      rzp.open()
    } catch (err: any) {
      setPaymentStatusMsg(null)
      setPaywallError(formatGatewayError(err?.message || 'Unable to start checkout.'))
      setUnlockingPayment(false)
    }
  }

  const handleSubmit = async (payload: Year2027FormSubmitPayload) => {
    setFormDraft(payload)
    setUseCustomForm(false)
    if (payload.email) {
      setGuestEmail(payload.email)
    }
    if (onCaptureBirthDetails) {
      await onCaptureBirthDetails(payload)
    }
    if (!hasAccess && !canGenerateNew) {
      if (!user) {
        setGuestCheckoutPending(payload)
        await handleUnlockYear2027(false, payload)
      }
      return
    }
    await executeReportRequest(payload)
  }

  const handleAddFamilyOrFriendReport = () => {
    setPaywallError(null)
    if (canGenerateNew) {
      setErrorMsg(null)
      setFormDraft(null)
      setWizardStep(1)
      setUseCustomForm(true)
      setReport(null)
      return
    }
    setIsAdditionalPaywallOpen(true)
  }

  const activeSavedProfile =
    savedProfiles.find((p) => p.id === selectedProfileId) || savedProfiles[0] || null

  const cardCls = isBento
    ? 'd2-card'
    : 'bg-surface border border-outline-variant rounded-3xl shadow-xl'
  const primaryColor = isBento ? 'var(--d2-primary)' : 'var(--color-primary)'

  if (checkingAccess) {
    return (
      <div className={`max-w-lg mx-auto p-8 text-center space-y-3 ${cardCls}`} role="status">
        <span
          className="material-symbols-outlined text-3xl animate-spin inline-block"
          style={{ color: primaryColor }}
        >
          progress_activity
        </span>
        <p className="text-sm font-bold" style={{ color: isBento ? 'var(--d2-text-main)' : 'var(--color-on-surface)' }}>
          {lang === 'hinglish' ? 'Aapka 2027 access check ho raha hai...' : 'Checking your 2027 report access...'}
        </p>
      </div>
    )
  }

  if (!hasAccess && !user && guestCheckoutPending) {
    const firstName = (guestCheckoutPending.full_name || 'Your').split(' ')[0]
    const payCardBg = isBento ? 'var(--d2-tile-gold-bg)' : '#FFFBEB'
    const payBorder = isBento ? 'var(--d2-accent-border)' : '#F59E0B'
    const payInk = isBento ? 'var(--d2-text-main)' : '#1E293B'
    const paySub = isBento ? 'var(--d2-text-secondary)' : '#475569'
    const payBtnBg = isBento ? 'var(--d2-primary)' : '#C2410C'

    return (
      <div className="max-w-md mx-auto space-y-4">
        <div
          className="rounded-[2rem] p-6 sm:p-7 border-2 shadow-xl space-y-5"
          style={{ backgroundColor: payCardBg, borderColor: payBorder, color: payInk }}
          aria-label="Guest ₹89 Checkout Confirmation"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider text-white"
              style={{ backgroundColor: payBtnBg }}
            >
              <span className="material-symbols-outlined text-xs">bolt</span>
              <span>One-Time ₹{YEAR_2027_PRICE_INR} · No Login</span>
            </span>

            <button
              type="button"
              onClick={() => setGuestCheckoutPending(null)}
              className="text-xs font-extrabold underline cursor-pointer"
              style={{ color: payBtnBg }}
            >
              {lang === 'hinglish' ? 'Edit Karein' : 'Edit Details'}
            </button>
          </div>

          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
              {lang === 'hinglish'
                ? `${firstName} ka 2027 Report Taiyar Hai`
                : `Ready to Unlock ${firstName}'s 2027`}
            </h1>
            <p className="text-xs font-medium leading-relaxed" style={{ color: paySub }}>
              {lang === 'hinglish'
                ? `Sirf ₹${YEAR_2027_PRICE_INR} pay karte hi aapke interactive 2027 Story Cards aur 8-Page PDF turant khul jaayenge — bina kisi login ke.`
                : `Complete a one-time ₹${YEAR_2027_PRICE_INR} payment to unlock your personalized interactive Story Cards & 8-page PDF immediately — no sign-up needed.`}
            </p>
          </div>

          <div className="bg-white rounded-2xl p-4 space-y-2 shadow-xs border border-black/5">
            <div className="text-sm font-extrabold" style={{ color: payInk }}>
              {guestCheckoutPending.full_name}
            </div>
            <div className="text-xs font-semibold opacity-80 flex flex-wrap gap-x-2.5 gap-y-1">
              <span>{guestCheckoutPending.dob}</span>
              <span>·</span>
              <span>{guestCheckoutPending.tob}</span>
              <span>·</span>
              <span>{guestCheckoutPending.place_name}</span>
            </div>
            <div className="pt-2 border-t border-slate-100 space-y-1">
              <label htmlFor="y27-checkout-email" className="block text-[11px] font-bold text-slate-600">
                {lang === 'hinglish'
                  ? 'Email (Direct Report Link Yahin Bheji Jaayegi)'
                  : 'Email for Direct Permanent Report Link'}
              </label>
              <input
                id="y27-checkout-email"
                type="email"
                value={guestCheckoutPending.email ?? guestEmail}
                onChange={(e) => {
                  const val = e.target.value
                  setGuestEmail(val)
                  setGuestCheckoutPending((prev) => (prev ? { ...prev, email: val } : prev))
                }}
                placeholder="you@example.com"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          {paymentStatusMsg && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
              <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
              <span>{paymentStatusMsg}</span>
            </div>
          )}

          {paywallError && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
              {paywallError}
            </div>
          )}

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => handleUnlockYear2027(false, guestCheckoutPending)}
              disabled={unlockingPayment}
              className="w-full py-3.5 px-5 rounded-2xl text-sm font-extrabold text-white transition-all cursor-pointer shadow-md hover:opacity-95 flex items-center justify-center gap-2 disabled:opacity-60"
              style={{ backgroundColor: payBtnBg }}
            >
              <span className="material-symbols-outlined text-lg">
                {unlockingPayment ? 'hourglass_top' : 'payments'}
              </span>
              <span>
                {unlockingPayment
                  ? lang === 'hinglish' ? 'Checkout Open Ho Raha Hai...' : 'Opening Checkout...'
                  : lang === 'hinglish'
                    ? `₹${YEAR_2027_PRICE_INR} Pay Karein & Report Dekhein →`
                    : `Pay ₹${YEAR_2027_PRICE_INR} & Unlock Report →`}
              </span>
            </button>

            {lastPendingOrder?.passId && (
              <button
                type="button"
                onClick={() =>
                  reconcileGuestOrder(
                    lastPendingOrder.orderId,
                    lastPendingOrder.passId!,
                    lastPendingOrder.payload || guestCheckoutPending,
                    true
                  )
                }
                className="w-full py-2.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-all cursor-pointer shadow-xs text-center"
              >
                {lang === 'hinglish'
                  ? 'Payment Ho Gayi? Status Check Karein & Report Kholen'
                  : 'Already Paid? Verify Status & Open Report'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsSampleModalOpen(true)}
              className="w-full py-2.5 px-4 rounded-2xl bg-white hover:bg-white/95 text-xs font-extrabold transition-all cursor-pointer shadow-xs text-center"
              style={{ color: payBtnBg }}
            >
              {lang === 'hinglish'
                ? 'Pehle Free 8-Page Sample PDF Dekhein →'
                : 'Preview Free 8-Page Sample PDF First →'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!hasAccess && user && (Boolean(activeSavedProfile) || Boolean(formDraft)) && !useCustomForm) {
    const payCardBg = isBento ? 'var(--d2-tile-gold-bg)' : '#FFFBEB'
    const payBorder = isBento ? 'var(--d2-accent-border)' : '#F59E0B'
    const payInk = isBento ? 'var(--d2-text-main)' : '#1E293B'
    const paySub = isBento ? 'var(--d2-text-secondary)' : '#475569'
    const payBtnBg = isBento ? 'var(--d2-primary)' : '#C2410C'

    const perks = lang === 'hinglish'
      ? [
          'Kundli-specific AI reading: Overview, Career, Rishte, Paisa, Sehat & Conclusion',
          '8-Page Downloadable A4 PDF — har topic alag page par + Vector Graphs',
          'Jan–Dec 2027 Monthly Timeline, Golden Month, Sade Sati & Varshaphala',
          '1080×1920 Shareable 2027 Vibe Story Card + Monthly Alert Opt-in',
        ]
      : [
          'Kundli-specific 2027 reading across Overview, Career, Love, Finance, Health & Conclusion',
          '8-Page Downloadable A4 PDF — dedicated page per topic + native vector graphs',
          'Jan–Dec 2027 Monthly Timeline, Golden & Caution Months, Sade Sati & Varshaphala',
          '1080×1920 Shareable Vibe Story Card + monthly transit alert opt-in',
        ]

    return (
      <div className="max-w-6xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: payBtnBg }}>
            Know Your Year · 2027
          </span>
          <div
            className="inline-flex items-center p-0.5 rounded-full border"
            style={{
              backgroundColor: isBento ? 'var(--d2-bg-card)' : '#FFFFFF',
              borderColor: isBento ? 'var(--d2-border)' : '#E5D3B3',
            }}
            role="group"
            aria-label="Paywall language toggle"
          >
            {(['en', 'hinglish'] as LanguageMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setLang(mode)}
                className="px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer"
                style={
                  lang === mode
                    ? { backgroundColor: payBtnBg, color: '#FFFFFF' }
                    : { color: paySub }
                }
              >
                {mode === 'en' ? 'English' : 'Hinglish'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: ₹89 Paywall Checkout Card */}
          <div
            className="lg:col-span-5 rounded-[28px] p-5 sm:p-6 shadow-md space-y-4 border-2"
            style={{ backgroundColor: payCardBg, borderColor: payBorder }}
            aria-label="Know Your Year 2027 Paywall"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider text-white"
                style={{ backgroundColor: payBtnBg }}
              >
                <span className="material-symbols-outlined text-xs">lock</span>
                <span>
                  {lang === 'hinglish'
                    ? `Unlock · Sirf ₹${YEAR_2027_PRICE_INR}`
                    : `Unlock Access · ₹${YEAR_2027_PRICE_INR}`}
                </span>
              </span>

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                <span className="material-symbols-outlined text-xs">verified</span>
                <span>
                  {lang === 'hinglish'
                    ? 'Paid Plans Ke Liye Free'
                    : 'Open for Paid Users'}
                </span>
              </span>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold leading-tight" style={{ color: payInk }}>
                {lang === 'hinglish'
                  ? 'Know Your Year: Aapka 2027 Kaisa Rahega'
                  : 'Know Your Year: Your Complete 2027 Roadmap'}
              </h2>
              <p className="text-xs sm:text-[13px] font-medium leading-relaxed" style={{ color: paySub }}>
                {lang === 'hinglish'
                  ? `Free users ke liye yeh personalized 2027 report & PDF sirf ₹${YEAR_2027_PRICE_INR} (one-time) mein unlock hota hai. Right side mein Free Sample PDF dekh ya download kar sakte hain.`
                  : `Unlock your personalized 2027 Kundli forecast & 8-page PDF for a one-time ₹${YEAR_2027_PRICE_INR} pass (open free for Standard & Pro plans). Inspect or download the free sample PDF right beside this card.`}
              </p>
            </div>

            {(formDraft?.full_name || activeSavedProfile?.birthData?.dateOfBirth) && (
              <div className="bg-white/95 rounded-2xl px-3.5 py-2.5 border border-black/5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-extrabold truncate" style={{ color: payInk }}>
                    {formDraft?.full_name || activeSavedProfile?.birthData?.fullName || activeSavedProfile?.name}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500 truncate">
                    {(formDraft?.dob || activeSavedProfile?.birthData?.dateOfBirth)} ·{' '}
                    {(formDraft?.tob || activeSavedProfile?.birthData?.timeOfBirth || '12:00')} ·{' '}
                    {(formDraft?.place_name || activeSavedProfile?.birthData?.placeName || 'Saved Location')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUseCustomForm(true)
                    setWizardStep(1)
                  }}
                  className="text-[11px] font-extrabold underline shrink-0 cursor-pointer"
                  style={{ color: payBtnBg }}
                >
                  {lang === 'hinglish' ? 'Edit' : 'Edit'}
                </button>
              </div>
            )}

            <div className="bg-white/95 rounded-2xl p-4 border border-black/5 space-y-2.5">
              <div className="flex items-baseline justify-between border-b border-slate-100 pb-2.5">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    {lang === 'hinglish' ? 'One-Time 2027 Pass' : '2027 Annual Report Pass'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {lang === 'hinglish' ? 'Instant unlock · 8-Page PDF included' : 'Instant unlock · 8-Page PDF included'}
                  </div>
                </div>
                <div className="text-right">
                  <span className="font-display text-3xl font-extrabold" style={{ color: payBtnBg }}>
                    ₹{YEAR_2027_PRICE_INR}
                  </span>
                  <div className="text-[10px] font-bold text-emerald-700">
                    {lang === 'hinglish' ? 'One-time' : 'No auto-renewal'}
                  </div>
                </div>
              </div>

              <ul className="space-y-1.5 pt-0.5">
                {perks.map((item, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs font-medium text-slate-700 leading-snug">
                    <span className="material-symbols-outlined text-base shrink-0 mt-0.5 text-emerald-600">
                      check_circle
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {paymentStatusMsg && (
              <div className="px-3.5 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
                <span>{paymentStatusMsg}</span>
              </div>
            )}

            {paywallError && (
              <div className="px-3.5 py-2.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                {paywallError}
              </div>
            )}

            <div className="space-y-2 pt-0.5">
              <button
                type="button"
                onClick={() => handleUnlockYear2027(false)}
                disabled={unlockingPayment}
                className="w-full py-3.5 px-5 rounded-2xl text-sm font-extrabold text-white transition-all cursor-pointer shadow-md hover:opacity-95 text-center flex items-center justify-center gap-2 disabled:opacity-60"
                style={{ backgroundColor: payBtnBg }}
              >
                <span className="material-symbols-outlined text-lg">
                  {unlockingPayment ? 'hourglass_top' : user ? 'bolt' : 'login'}
                </span>
                <span>
                  {unlockingPayment
                    ? lang === 'hinglish' ? 'Payment Open Ho Raha Hai...' : 'Opening Checkout...'
                    : !user
                      ? lang === 'hinglish'
                        ? `Sign In & Unlock for ₹${YEAR_2027_PRICE_INR}`
                        : `Sign In & Unlock for ₹${YEAR_2027_PRICE_INR}`
                      : lang === 'hinglish'
                        ? `₹${YEAR_2027_PRICE_INR} Mein Unlock Karein`
                        : `Unlock Full 2027 Report — ₹${YEAR_2027_PRICE_INR}`}
                </span>
              </button>

              {user && lastPendingOrder && !lastPendingOrder.passId && (
                <button
                  type="button"
                  onClick={() =>
                    reconcileLoggedInOrder(
                      lastPendingOrder.orderId,
                      lastPendingOrder.payload,
                      Boolean(lastPendingOrder.isFamilyAddon),
                      true
                    )
                  }
                  className="w-full py-2.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-all cursor-pointer shadow-xs text-center"
                >
                  {lang === 'hinglish'
                    ? 'Payment Ho Gayi? Status Check Karein & Report Kholen'
                    : 'Already Paid? Verify Status & Open Report'}
                </button>
              )}

              <button
                type="button"
                onClick={() => navigate('/pricing')}
                className="w-full py-2.5 px-4 rounded-2xl bg-white hover:bg-white/95 text-xs font-extrabold transition-all cursor-pointer shadow-xs text-center"
                style={{ color: payBtnBg }}
              >
                {lang === 'hinglish'
                  ? 'Ya Standard / Pro Plan Lein (2027 Included Free) →'
                  : 'Or Upgrade to Standard / Pro (2027 Included) →'}
              </button>
            </div>
          </div>

          {/* RIGHT: Inline Free Sample 8-Page PDF Frame (Stays on Same Page) */}
          <div
            id="y27-sample-frame"
            aria-label="Free Sample 2027 Report Frame"
            className={`lg:col-span-7 p-4 sm:p-5 space-y-3 border ${cardCls}`}
            style={{
              backgroundColor: isBento ? 'var(--d2-bg-card)' : '#FFFFFF',
              borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-slate-100">
              <div className="space-y-0.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold" style={{ color: payBtnBg }}>
                  <span className="material-symbols-outlined text-base">picture_as_pdf</span>
                  <span>
                    {lang === 'hinglish'
                      ? 'Free Sample 8-Page PDF Preview (Aanya Sharma)'
                      : 'Free Sample 8-Page PDF Preview (Aanya Sharma)'}
                  </span>
                </div>
                <p className="text-[11px] font-medium text-slate-500">
                  {lang === 'hinglish'
                    ? 'Payment se pehle poora 8-page report format & graphs yahin dekhein ya download karein.'
                    : 'Scroll through all 8 sample pages & vector graphs right here or download free before paying.'}
                </p>
              </div>

              <button
                type="button"
                onClick={handleDownloadSamplePdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold text-white transition-all cursor-pointer shadow-sm hover:opacity-95 shrink-0"
                style={{ backgroundColor: '#059669' }}
              >
                <span className="material-symbols-outlined text-sm">download</span>
                <span>
                  {lang === 'hinglish' ? 'Free Sample PDF Download' : 'Download Sample PDF (Free)'}
                </span>
              </button>
            </div>

            {samplePdfLoading ? (
              <div className="w-full h-[540px] sm:h-[620px] rounded-2xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center gap-2.5 text-center p-6">
                <span
                  className="material-symbols-outlined text-3xl animate-spin"
                  style={{ color: payBtnBg }}
                >
                  progress_activity
                </span>
                <p className="text-xs font-bold text-slate-600">
                  {lang === 'hinglish'
                    ? 'Free Sample 8-Page PDF load ho raha hai...'
                    : 'Loading Free 8-Page Sample PDF preview...'}
                </p>
              </div>
            ) : samplePdfUrl ? (
              <iframe
                title="Sample 2027 Forecast PDF"
                src={`${samplePdfUrl}#toolbar=1&navpanes=0&view=FitH`}
                className="w-full h-[540px] sm:h-[620px] rounded-2xl border border-slate-200 bg-white"
              />
            ) : (
              <div className="w-full h-[360px] rounded-2xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center gap-3 text-center p-6">
                <span className="material-symbols-outlined text-4xl text-slate-400">picture_as_pdf</span>
                <p className="text-xs font-semibold text-slate-600 max-w-sm">
                  {samplePdfError ||
                    (lang === 'hinglish'
                      ? 'Inline preview load nahi ho paaya — neeche button se seedha Free Sample PDF download karein.'
                      : 'Inline preview unavailable here — click below to open/download the Free Sample 8-Page PDF directly.')}
                </p>
                <button
                  type="button"
                  onClick={handleDownloadSamplePdf}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold text-white cursor-pointer"
                  style={{ backgroundColor: '#059669' }}
                >
                  <span className="material-symbols-outlined text-sm">download</span>
                  <span>Download Free Sample PDF</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div
        className={`max-w-xl mx-auto p-8 sm:p-10 text-center space-y-6 ${cardCls}`}
        role="status"
        aria-live="polite"
      >
        <div className="relative w-32 h-32 mx-auto flex items-center justify-center">
          <div
            className="absolute inset-0 rounded-full border-2 border-dashed animate-spin"
            style={{
              borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
              animationDuration: '10s',
            }}
          />
          <div
            className="absolute inset-3 rounded-full border-2 animate-spin"
            style={{
              borderColor: `${primaryColor} transparent transparent transparent`,
              animationDuration: '1.8s',
            }}
          />
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center shadow-md"
            style={{
              backgroundColor: isBento ? 'var(--d2-bg-subtle)' : 'var(--color-surface-variant)',
              color: primaryColor,
            }}
          >
            <span className="material-symbols-outlined text-3xl">wb_sunny</span>
          </div>
        </div>

        <div className="space-y-2">
          <h2
            className="font-display text-2xl sm:text-3xl font-bold"
            style={{ color: isBento ? 'var(--d2-text-main)' : 'var(--color-on-surface)' }}
          >
            {lang === 'hinglish'
              ? 'Aapka 2027 Blueprint Taiyar Ho Raha Hai...'
              : 'Calculating Your 2027 Cosmic Blueprint...'}
          </h2>
          <p className="text-sm font-semibold min-h-[2.5rem]" style={{ color: primaryColor }}>
            {CALC_STEPS[loaderStepIdx][lang]}
          </p>
        </div>

        <div className="grid grid-cols-4 gap-2 max-w-sm mx-auto pt-1">
          {CALC_STEPS.map((_, idx) => (
            <div
              key={idx}
              className="h-1.5 rounded-full transition-all duration-300"
              style={{
                backgroundColor:
                  idx <= loaderStepIdx
                    ? primaryColor
                    : isBento
                      ? 'var(--d2-border-subtle)'
                      : 'var(--color-outline-variant)',
              }}
            />
          ))}
        </div>
      </div>
    )
  }

  if (report) {
    return (
      <>
        {!user && (emailedTo || directReportLink) && (
          <div className="max-w-5xl mx-auto mb-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-900 font-semibold min-w-0">
              <span className="material-symbols-outlined text-base text-emerald-700 shrink-0">mark_email_read</span>
              <span className="truncate">
                {emailedTo
                  ? lang === 'hinglish'
                    ? `Direct report link ${emailedTo} par email kar di gayi hai (Refresh/reload par bhi report yahin milegi).`
                    : `Direct permanent report link emailed to ${emailedTo} — bookmark or reopen anytime without login.`
                  : lang === 'hinglish'
                    ? 'Aapka 2027 report link is browser & URL mein save hai.'
                    : 'Your direct report link is saved in this URL & browser — refresh anytime without logging in.'}
              </span>
            </div>
            {directReportLink && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(directReportLink)
                  setCopiedLink(true)
                  window.setTimeout(() => setCopiedLink(false), 2000)
                }}
                className="px-3 py-1 rounded-full bg-white border border-emerald-300 text-emerald-800 font-bold text-[11px] cursor-pointer hover:bg-emerald-100 shrink-0"
              >
                {copiedLink ? 'Copied!' : 'Copy Direct Link'}
              </button>
            )}
          </div>
        )}

        <Year2027ReportView
          report={report}
          lang={lang}
          onLangChange={setLang}
          onReset={() => {
            handleAddFamilyOrFriendReport()
          }}
          apiBaseUrl={apiBaseUrl}
          cachedReports={cachedReports}
          activeProfileKey={report.profile_key}
          onSelectCachedReport={(item) => {
            setAutoOpenStoryOnMount(false)
            setReport(item.report)
            if (!user) {
              const gToken = readGuestToken()
              if (gToken && item.profile_key) {
                try {
                  window.history.replaceState(
                    null,
                    '',
                    `${window.location.pathname}?pass=${encodeURIComponent(gToken)}&report=${encodeURIComponent(item.profile_key)}`
                  )
                } catch {
                  // Ignore cleanly
                }
                setDirectReportLink(
                  `https://jyotishasutra.com/know-your-2027?pass=${encodeURIComponent(gToken)}&report=${encodeURIComponent(item.profile_key)}`
                )
              }
            }
          }}
          canGenerateNew={canGenerateNew || isUnlimitedAccess || isAdminUser}
          creditsRemaining={creditsRemaining}
          isUnlimited={isUnlimitedAccess || isAdminUser}
          onAddAnotherReport={handleAddFamilyOrFriendReport}
          autoOpenStoryModal={autoOpenStoryOnMount}
        />

        {/* Additional Family / Friend ₹89 Checkout Modal (1 Payment = 1 Report) */}
        {isAdditionalPaywallOpen && (
          <div
            className="fixed inset-0 z-[9995] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Unlock Family or Friend 2027 Report"
          >
            <div
              className="max-w-md w-full rounded-3xl border p-6 space-y-4 shadow-2xl"
              style={{
                backgroundColor: isBento ? 'var(--d2-bg-card)' : '#FFFFFF',
                borderColor: isBento ? 'var(--d2-border)' : '#E2E8F0',
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <span className="material-symbols-outlined text-xs">group_add</span>
                    <span>₹{YEAR_2027_PRICE_INR} · 1 New Report</span>
                  </span>
                  <h3 className="font-display text-2xl font-bold text-slate-900">
                    {lang === 'hinglish'
                      ? 'Family ya Friend Ke Liye Naya 2027 Report'
                      : 'Add a 2027 Report for Family or Friend'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAdditionalPaywallOpen(false)}
                  aria-label="Close Family Report Checkout"
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg">close</span>
                </button>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {lang === 'hinglish'
                  ? `Ek ₹${YEAR_2027_PRICE_INR} payment se ek poori personalized 2027 Kundli report aur 8-page PDF banti hai. Aapki purani saved report hamesha free mein yahin rahegi.`
                  : `Each ₹${YEAR_2027_PRICE_INR} pass generates 1 complete personalized 2027 report & 8-page PDF for a new person. Your previously saved report remains permanently accessible here.`}
              </p>

              {paymentStatusMsg && (
                <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                  <span className="material-symbols-outlined text-base animate-spin">progress_activity</span>
                  <span>{paymentStatusMsg}</span>
                </div>
              )}

              {paywallError && (
                <div className="px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                  {paywallError}
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => handleUnlockYear2027(true)}
                  disabled={unlockingPayment}
                  className="w-full py-3.5 px-5 rounded-full text-sm font-extrabold text-white cursor-pointer shadow-md hover:opacity-95 flex items-center justify-center gap-2 disabled:opacity-60"
                  style={{ backgroundColor: primaryColor }}
                >
                  <span className="material-symbols-outlined text-lg">
                    {unlockingPayment ? 'hourglass_top' : 'bolt'}
                  </span>
                  <span>
                    {unlockingPayment
                      ? lang === 'hinglish' ? 'Checkout Open Ho Raha Hai...' : 'Opening Checkout...'
                      : lang === 'hinglish'
                        ? `Pay ₹${YEAR_2027_PRICE_INR} & Birth Details Daalein →`
                        : `Pay ₹${YEAR_2027_PRICE_INR} & Enter Details →`}
                  </span>
                </button>
                {user && lastPendingOrder && !lastPendingOrder.passId && (
                  <button
                    type="button"
                    onClick={() =>
                      reconcileLoggedInOrder(
                        lastPendingOrder.orderId,
                        lastPendingOrder.payload,
                        true,
                        true
                      )
                    }
                    className="w-full py-2.5 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shadow-xs text-center"
                  >
                    {lang === 'hinglish'
                      ? 'Payment Ho Gayi? Status Check Karein →'
                      : 'Already Paid? Verify Status →'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsAdditionalPaywallOpen(false)}
                  className="w-full py-2 rounded-full text-xs font-bold text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  {lang === 'hinglish' ? 'Abhi Nahi · Saved Report Par Wapas Jaayein' : 'Cancel · Back to My Saved Report'}
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    )
  }

  if (activeSavedProfile && !useCustomForm) {
    const payload = profileToSubmitPayload(activeSavedProfile, focusArea)
    const chart = activeSavedProfile.chartData || {}
    const firstName = (payload.full_name || 'Saved').split(' ')[0]
    const stepCardBg = isBento ? 'var(--d2-tile-gold-bg)' : '#F5D442'
    const stepCardBorder = isBento ? 'var(--d2-accent-border)' : '#E5C032'
    const stepInk = isBento ? 'var(--d2-text-main)' : '#2D1E12'
    const stepSub = isBento ? 'var(--d2-tile-gold-sub)' : '#5C4024'
    const stepBtn = isBento ? 'var(--d2-primary)' : '#9A3412'

    return (
      <div className="max-w-md mx-auto space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: stepBtn }}>
            Know Your Year · 2027
          </span>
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
                onClick={() => setLang(mode)}
                className="px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer"
                style={
                  lang === mode
                    ? { backgroundColor: stepBtn, color: '#FFFFFF' }
                    : { color: stepSub }
                }
              >
                {mode === 'en' ? 'English' : 'Hinglish'}
              </button>
            ))}
          </div>
        </div>

        <div
          className="rounded-[2rem] p-6 sm:p-7 border shadow-xl space-y-5"
          style={{
            backgroundColor: stepCardBg,
            borderColor: stepCardBorder,
            color: stepInk,
          }}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: stepBtn }}>
                {lang === 'hinglish' ? 'Saved Profile Mila' : 'Logged-in Profile Ready'}
              </span>
              {hydratingProfile && (
                <span className="text-[11px] font-bold opacity-75">Syncing...</span>
              )}
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-none" style={{ color: stepInk }}>
              {lang === 'hinglish'
                ? `${firstName} ka 2027 dekhein?`
                : `Check 2027 for ${firstName}?`}
            </h1>
          </div>

          {savedProfiles.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {savedProfiles.map((prof) => {
                const selected = prof.id === activeSavedProfile.id
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => setSelectedProfileId(prof.id)}
                    className="px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer"
                    style={
                      selected
                        ? { backgroundColor: stepBtn, color: '#FFFFFF' }
                        : { backgroundColor: 'rgba(255,255,255,0.85)', color: stepInk }
                    }
                  >
                    {prof.birthData?.fullName || prof.name}
                  </button>
                )
              })}
            </div>
          )}

          <div className="bg-white rounded-2xl p-4 space-y-2 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-base font-extrabold" style={{ color: stepInk }}>
                {payload.full_name}
              </span>
              {(chart.moon_sign || chart.ascendant_sign) && (
                <span
                  className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                  style={{
                    backgroundColor: isBento ? 'var(--d2-bg-subtle)' : '#FEF3C7',
                    color: stepBtn,
                  }}
                >
                  {chart.ascendant_sign || chart.moon_sign}
                </span>
              )}
            </div>
            <div className="text-xs font-semibold flex flex-wrap items-center gap-x-3 gap-y-1 opacity-80" style={{ color: stepInk }}>
              <span>{payload.dob}</span>
              <span>·</span>
              <span>{payload.tob}</span>
              <span>·</span>
              <span className="truncate max-w-[220px]">{payload.place_name}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-extrabold uppercase tracking-wider" style={{ color: stepSub }}>
              {lang === 'hinglish' ? '2027 Focus (Optional)' : 'Focus Area (Optional)'}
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
                        ? { backgroundColor: stepBtn, color: '#FFFFFF' }
                        : { backgroundColor: 'rgba(255,255,255,0.85)', color: stepInk }
                    }
                  >
                    <span className="material-symbols-outlined text-xs">{opt.icon}</span>
                    <span>{opt[lang]}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
              {errorMsg}
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => handleSubmit(payload)}
              className="w-full py-3.5 px-6 rounded-2xl text-sm sm:text-base font-extrabold text-white transition-all cursor-pointer shadow-md hover:opacity-95 text-center"
              style={{ backgroundColor: stepBtn }}
            >
              {lang === 'hinglish'
                ? `${firstName} Ke Details Se Continue Karein`
                : `Continue with ${firstName}'s Details`}
            </button>
            <button
              type="button"
              onClick={() => setUseCustomForm(true)}
              className="w-full py-3 px-5 rounded-2xl bg-white hover:bg-white/95 text-xs sm:text-sm font-extrabold transition-all cursor-pointer shadow-xs text-center"
              style={{ color: stepBtn }}
            >
              {lang === 'hinglish'
                ? '+ Kisi Aur Ki Details Daalein'
                : '+ Add Other Birth Details'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      <Year2027OnboardingForm
        apiBaseUrl={apiBaseUrl}
        lang={lang}
        onLangChange={setLang}
        onSubmit={handleSubmit}
        isLoading={isLoading}
        errorMsg={errorMsg}
        savedProfiles={savedProfiles}
        initialValues={formDraft || (guestEmail ? { email: guestEmail } : null)}
        step={wizardStep}
        onStepChange={setWizardStep}
        requireEmail={!user && !canGenerateNew}
        submitLabel={
          !hasAccess && !canGenerateNew
            ? user
              ? lang === 'hinglish'
                ? 'Aage Badhein (2027 Report Unlock / Sample) →'
                : 'Continue to 2027 Forecast →'
              : lang === 'hinglish'
                ? `₹${YEAR_2027_PRICE_INR} Pay Karein & Report Dekhein →`
                : `Proceed to Pay ₹${YEAR_2027_PRICE_INR} & See Report →`
            : undefined
        }
        onOpenSamplePreview={!hasAccess ? () => setIsSampleModalOpen(true) : undefined}
        onBackToSaved={
          cachedReports.length > 0
            ? () => {
                setErrorMsg(null)
                setUseCustomForm(false)
                setReport(cachedReports[0].report)
              }
            : activeSavedProfile
              ? () => {
                  setErrorMsg(null)
                  setUseCustomForm(false)
                }
              : undefined
        }
      />

      {isSampleModalOpen && (
        <div
          className="fixed inset-0 z-[9995] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Free Sample 2027 PDF Modal"
        >
          <div className="max-w-3xl w-full rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold" style={{ color: primaryColor }}>
                <span className="material-symbols-outlined text-base">picture_as_pdf</span>
                <span>Free Sample 8-Page 2027 PDF Preview</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadSamplePdf}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-extrabold text-white cursor-pointer"
                  style={{ backgroundColor: '#059669' }}
                >
                  <span className="material-symbols-outlined text-sm">download</span>
                  <span>Download Free</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsSampleModalOpen(false)}
                  aria-label="Close Sample Preview"
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <span className="material-symbols-outlined text-lg">close</span>
                </button>
              </div>
            </div>

            {samplePdfLoading ? (
              <div className="w-full h-[65vh] rounded-2xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center gap-2">
                <span className="material-symbols-outlined text-3xl animate-spin" style={{ color: primaryColor }}>
                  progress_activity
                </span>
                <p className="text-xs font-bold text-slate-600">Loading 8-Page Sample PDF...</p>
              </div>
            ) : samplePdfUrl ? (
              <iframe
                title="Free Sample 2027 Forecast PDF"
                src={`${samplePdfUrl}#toolbar=1&navpanes=0&view=FitH`}
                className="w-full h-[65vh] rounded-2xl border border-slate-200 bg-white"
              />
            ) : (
              <div className="w-full h-[40vh] rounded-2xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <p className="text-xs font-semibold text-slate-600">
                  {samplePdfError || 'Preview unavailable — click Download Free above to inspect the full 8-page PDF.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}

import { useState, useEffect } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import Navbar from '../components/layout/Navbar'
import Footer from '../components/layout/Footer'
import WebinarBannerStrip from '../components/layout/WebinarBannerStrip'
import BirthDetailsForm, { type BirthData } from '../components/chat/BirthDetailsForm'
import ComputingCard from '../components/chat/ComputingCard'
import KnowYour2027Experience from '../components/year2027/KnowYour2027Experience'
import type { Year2027FormSubmitPayload } from '../components/year2027/Year2027OnboardingForm'

import AssistantMessage from '../components/chat/AssistantMessage'
import DashboardPage from './DashboardPage'
import ProfilePage from './ProfilePage'

import type { UserProfile } from '../types/profile'
import {
  getSavedProfiles,
  getActiveProfileId,
  setActiveProfileId,
  saveProfile,
  deleteProfile,
} from '../utils/profileManager'
import { useAuth } from '../context/AuthContext'
import { useDesign } from '../context/DesignContext'
import { isBentoDesign } from '../designs/registry'
import { authenticatedFetch } from '../utils/apiClient'

type ChatStep = 'loading' | 'welcome' | 'birthplace' | 'computing' | 'ready'

const PENDING_FREE_KUNDLI_KEY = 'jyotishasutra_pending_free_kundli'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000'
    : 'https://jyotishasutrabackend.onrender.com')


export default function ChatPage() {
  const navigate = useNavigate()
  const { tab } = useParams<{ tab?: string }>()
  const is2027Route = ['2027', 'year-2027', 'year_2027'].includes((tab || '').toLowerCase())
  const { user, loading: authLoading } = useAuth()
  const { activeDesign } = useDesign()
  const isBento = isBentoDesign(activeDesign)
  const [sessionId] = useState(() => {
    const saved = localStorage.getItem('jyotishasutra_persistent_session')
    if (saved) return saved
    const newId = Math.random().toString(36).substring(7)
    localStorage.setItem('jyotishasutra_persistent_session', newId)
    return newId
  })
  const [step, setStep] = useState<ChatStep>('loading')
  const [showProfile, setShowProfile] = useState(false)
  const [stayIn2027Wizard, setStayIn2027Wizard] = useState(false)

  // Multi-profile state
  const [profiles, setProfiles] = useState<UserProfile[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [editProfileId, setEditProfileId] = useState<string | null>(null)

  // Current active profile's chart and birth data
  const [birthData, setBirthData] = useState<BirthData | null>(null)
  const [chartData, setChartData] = useState<any>(null)

  // -----------------------------------------------------------------------
  // On Mount & User Change — Load saved profiles / hydrate from backend for active User
  // -----------------------------------------------------------------------
  useEffect(() => {
    const controller = new AbortController()
    const fetchTimeout = window.setTimeout(() => controller.abort(), 8000)
    let cancelled = false

    const saved = getSavedProfiles()
    const savedActiveId = getActiveProfileId()

    setProfiles(saved)

    if (user?.uid) {
      // Check if visitor filled Free Kundli details right before signing in
      const pendingGuestId = sessionStorage.getItem(PENDING_FREE_KUNDLI_KEY)
      const pendingGuestProfile = pendingGuestId
        ? saved.find((p) => p.id === pendingGuestId && p.birthData)
        : null

      // Check if we have an active local profile (either matching user.uid or a guest profile)
      const localProfile = saved.find((p) => p.id === user.uid)
      const guestProfile = saved.find((p) => p.id === savedActiveId || p.id.startsWith('prof_'))
      const activeLocal = pendingGuestProfile || localProfile || guestProfile

      if (activeLocal && activeLocal.chartData) {
        setActiveId(activeLocal.id)
        setActiveProfileId(activeLocal.id)
        const normalizedLocalBirth = activeLocal.birthData ? {
          ...activeLocal.birthData,
          fullName: activeLocal.birthData.fullName || (activeLocal.birthData as any).name || activeLocal.name || user?.displayName || 'Seeker'
        } : null
        setBirthData(normalizedLocalBirth)
        setChartData(activeLocal.chartData)
        setStep('ready')
      }

      if (pendingGuestProfile?.birthData) {
        sessionStorage.removeItem(PENDING_FREE_KUNDLI_KEY)
        if (pendingGuestProfile.id && pendingGuestProfile.id !== user.uid) {
          deleteProfile(pendingGuestProfile.id)
        }
        handleBirthSubmit(pendingGuestProfile.birthData, user.uid)
        return () => {
          cancelled = true
          window.clearTimeout(fetchTimeout)
          controller.abort()
        }
      }

      // 1. Authenticated User flow: Always prioritize checking database profile
      authenticatedFetch(`${API_BASE_URL}/api/profile/${user.uid}`, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (cancelled) return
          if (data && data.exists && (data.chart_summary || data.natal_chart)) {
            if (data.retail_question_balance !== undefined) {
              localStorage.setItem('jyotishasutra_retail_question_balance', String(data.retail_question_balance))
            }
            const chart = data.chart_summary || data.natal_chart
            const nameFromBackend = data.birth_details?.fullName || data.birth_details?.name || user.displayName || 'Seeker'
            const normalizedBirthData = data.birth_details ? {
              ...data.birth_details,
              fullName: nameFromBackend,
              dateOfBirth:
                data.birth_details.dateOfBirth ||
                (data.birth_details.date_of_birth
                  ? String(data.birth_details.date_of_birth).slice(0, 10)
                  : undefined),
              timeOfBirth:
                data.birth_details.timeOfBirth ||
                (data.birth_details.time_of_birth
                  ? String(data.birth_details.time_of_birth).slice(0, 5)
                  : undefined),
              placeName:
                data.birth_details.placeName ||
                data.birth_details.place_name ||
                data.birth_details.location,
            } : null

            const restoredProfile: UserProfile = {
              id: user.uid,
              name: nameFromBackend,
              relationship: 'Self',
              birthData: normalizedBirthData,
              chartData: chart,
              computed: data.computed,
              createdAt: new Date().toISOString(),
            }

            // Clean up the guest profile to avoid duplicates in localStorage
            if (activeLocal && activeLocal.id && activeLocal.id !== user.uid) {
              deleteProfile(activeLocal.id)
            }
            saveProfile(restoredProfile)

            // Keep local profiles updated with the resolved database profile
            const updatedSaved = getSavedProfiles()
            setProfiles(updatedSaved)

            setActiveId(user.uid)
            setActiveProfileId(user.uid)
            setChartData(chart)
            setBirthData(normalizedBirthData)
            setStep('ready')
          } else {
            // New user, or database details are missing -> check if we have a local profile to sync
            if (activeLocal && activeLocal.birthData) {
              console.log("Migrating and syncing local profile to database for authenticated user:", user.uid)
              if (activeLocal.id && activeLocal.id !== user.uid) {
                deleteProfile(activeLocal.id)
              }
              handleBirthSubmit(activeLocal.birthData, user.uid)
            } else {
              setStep('welcome')
            }
          }
        })
        .catch((err) => {
          if (cancelled) return
          console.error("Failed to fetch database profile, falling back to local profile:", err)
          if (activeLocal && activeLocal.chartData) {
            setStep('ready')
          } else {
            setStep('welcome')
          }
        })
        .finally(() => {
          window.clearTimeout(fetchTimeout)
        })
    } else {
      // 2. Anonymous/Guest User flow: Use localStorage
      if (saved.length > 0) {
        const active = saved.find((p) => p.id === savedActiveId) || saved[0]
        setActiveId(active.id)
        setActiveProfileId(active.id)
        setBirthData(active.birthData || null)

        if (active.chartData && active.chartData.ascendant_sign) {
          setChartData(active.chartData)
          setStep('ready')
          window.clearTimeout(fetchTimeout)
        } else if (active.id) {
          // Fallback check profile store for active id
          authenticatedFetch(`${API_BASE_URL}/api/profile/${active.id}`, { signal: controller.signal })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
              if (cancelled) return
              if (data && data.exists && data.chart_summary) {
                if (data.retail_question_balance !== undefined) {
                  localStorage.setItem('jyotishasutra_retail_question_balance', String(data.retail_question_balance))
                }
                setChartData(data.chart_summary)
                setStep('ready')
              } else if (active.birthData) {
                handleBirthSubmit(active.birthData, active.id)
              } else {
                setStep('welcome')
              }
            })
            .catch(() => {
              if (!cancelled) setStep('welcome')
            })
            .finally(() => {
              window.clearTimeout(fetchTimeout)
            })
        } else {
          setStep('ready')
          window.clearTimeout(fetchTimeout)
        }
      } else {
        setStep('welcome')
        window.clearTimeout(fetchTimeout)
      }
    }

    return () => {
      cancelled = true
      window.clearTimeout(fetchTimeout)
      controller.abort()
    }
  }, [user?.uid])

  // -----------------------------------------------------------------------
  // Switch active profile
  // -----------------------------------------------------------------------
  const handleSelectProfile = (profileId: string) => {
    const selected = profiles.find((p) => p.id === profileId)
    if (!selected) return

    setActiveId(selected.id)
    setActiveProfileId(selected.id)
    const normalizedSelectedBirth = selected.birthData ? {
      ...selected.birthData,
      fullName: selected.birthData.fullName || (selected.birthData as any).name || selected.name || user?.displayName || 'Seeker'
    } : null
    setBirthData(normalizedSelectedBirth)

    if (selected.chartData && selected.chartData.ascendant_sign) {
      setChartData(selected.chartData)
      setStep('ready')
    } else {
      if (selected.birthData) handleBirthSubmit(selected.birthData, selected.id)
    }
  }

  // -----------------------------------------------------------------------
  // Add new profile (triggers welcome form)
  // -----------------------------------------------------------------------
  const handleAddNewProfile = () => {
    setActiveId(null)
    setEditProfileId(null)
    setBirthData(null)
    setChartData(null)
    setStep('welcome')
  }

  // -----------------------------------------------------------------------
  // Delete profile
  // -----------------------------------------------------------------------
  const handleDeleteProfile = (profileId: string) => {
    const updated = deleteProfile(profileId)
    setProfiles(updated)

    if (updated.length === 0) {
      setActiveId(null)
      setBirthData(null)
      setChartData(null)
      setStep('welcome')
    } else if (activeId === profileId) {
      handleSelectProfile(updated[0].id)
    }
  }

  // -----------------------------------------------------------------------
  // Form submission -> Calculate Kundli chart & save user profile
  // -----------------------------------------------------------------------
  const handleBirthSubmit = async (data: BirthData, targetProfileId?: string) => {
    setBirthData(data)
    setStep('computing')

    const userProfileId = editProfileId || targetProfileId ||
      ((user?.uid && profiles.length === 0) ? user.uid : `prof_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`)

    try {
      let chart: any = null
      let resData: any = null

      if (editProfileId) {
        // Edit Mode: PUT /api/profile/{profile_id}
        const updatePayload = {
          name: data.fullName || user?.displayName || 'Seeker',
          date_of_birth: data.dateOfBirth,
          time_of_birth: data.timeOfBirth,
          latitude: data.latitude || 28.6139,
          longitude: data.longitude || 77.209,
          timezone_offset: data.timezone_offset || 5.5,
          gender: data.gender || 'male',
          relationship_type: data.relationship || 'Self'
        }

        const response = await authenticatedFetch(`${API_BASE_URL}/api/profile/${editProfileId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatePayload),
        })

        if (!response.ok) {
          throw new Error('Failed to update profile')
        }

        resData = await response.json()
        chart = resData.natal || resData
      } else {
        // Create Mode: POST /api/chart
        const payload: any = {
          name: data.fullName || user?.displayName || 'Seeker',
          latitude: data.latitude || 28.6139,
          longitude: data.longitude || 77.209,
          session_id: sessionId,
          user_id: userProfileId,
          mode: data.mode || 'exact',
          time_slot: data.timeSlot || 'unknown',
          question: data.question || null,
          category: data.category || 'general',
        }

        if (data.dateOfBirth) payload.date_str = data.dateOfBirth
        if (data.timeOfBirth) payload.time_str = data.timeOfBirth

        const response = await authenticatedFetch(`${API_BASE_URL}/api/chart`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })

        if (!response.ok) {
          throw new Error('Failed to calculate birth chart')
        }

        resData = await response.json()
        chart = resData.natal || resData
      }

      setBirthData(data)
      setChartData(chart)

      // Save to multi-profile storage linked to user account
      const newProfile: UserProfile = {
        id: userProfileId,
        name: data.fullName || user?.displayName || 'Seeker',
        relationship: data.relationship || 'Self',
        birthData: data,
        chartData: chart,
        computed: resData.computed || chart.computed,
        createdAt: new Date().toISOString(),
      }

      const updated = saveProfile(newProfile)
      if (!user?.uid) {
        sessionStorage.setItem(PENDING_FREE_KUNDLI_KEY, userProfileId)
      } else {
        sessionStorage.removeItem(PENDING_FREE_KUNDLI_KEY)
      }
      setProfiles(updated)
      setActiveId(userProfileId)
      setActiveProfileId(userProfileId)
      setEditProfileId(null) // clear edit target!
      setStep('ready')
    } catch (err) {
      console.error('Error computing/updating chart:', err)
      alert('Failed to compute or update birth chart. Please check your network or backend server.')
      setStep('welcome')
    }
  }

  useEffect(() => {
    if (!is2027Route && stayIn2027Wizard) {
      setStayIn2027Wizard(false)
    }
  }, [is2027Route, stayIn2027Wizard])

  // Save birth details collected from the 3-step 2027 onboarding wizard into the user's Kundli profile without unmounting the 2027 view
  const handleSave2027BirthProfile = async (payload: Year2027FormSubmitPayload) => {
    if (!user?.uid) return
    setStayIn2027Wizard(true)

    const birthInfo: BirthData = {
      fullName: payload.full_name,
      dateOfBirth: payload.dob,
      timeOfBirth: payload.tob,
      placeName: payload.place_name,
      latitude: payload.latitude,
      longitude: payload.longitude,
      gender: 'male',
      mode: payload.unknown_time ? 'partial' : 'exact',
      timeSlot: payload.unknown_time ? 'unknown' : 'exact',
    }

    try {
      const chartRes = await authenticatedFetch(`${API_BASE_URL}/api/chart`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: payload.full_name,
          date_str: payload.dob,
          time_str: payload.tob,
          latitude: payload.latitude,
          longitude: payload.longitude,
          session_id: sessionId,
          user_id: user.uid,
          mode: payload.unknown_time ? 'partial' : 'exact',
          time_slot: payload.unknown_time ? 'unknown' : 'exact',
        }),
      })

      if (chartRes.ok) {
        const resData = await chartRes.json()
        const chart = resData.natal || resData
        const newProfile: UserProfile = {
          id: user.uid,
          name: payload.full_name,
          relationship: 'Self',
          birthData: birthInfo,
          chartData: chart,
          computed: resData.computed || chart?.computed,
          createdAt: new Date().toISOString(),
        }
        const updated = saveProfile(newProfile)
        setProfiles(updated)
        setActiveId(user.uid)
        setActiveProfileId(user.uid)
        setBirthData(birthInfo)
        setChartData(chart)
      }
    } catch (err) {
      console.warn('[ChatPage] Background profile save from 2027 onboarding failed:', err)
    }
  }

  // Enforce real sign-in first when someone visits /dashboard/2027 directly without signing in
  if (!authLoading && is2027Route && !user) {
    return <Navigate to="/login?redirect=%2Fdashboard%2F2027" replace />
  }

  // Render Profile Page if user clicked Profile
  // -----------------------------------------------------------------------
  if (showProfile) {
    return (
      <ProfilePage
        profiles={profiles}
        activeProfileId={activeId || undefined}
        onSelectProfile={(id) => {
          handleSelectProfile(id)
          setShowProfile(false)
        }}
        onAddNewProfile={() => {
          handleAddNewProfile()
          setShowProfile(false)
        }}
        onDeleteProfile={handleDeleteProfile}
        onOpenPricing={() => {
          setShowProfile(false)
          navigate('/pricing')
        }}
        onNavigateBack={() => setShowProfile(false)}
        onEditProfileDetails={(id) => {
          setEditProfileId(id)
          setStep('welcome')
          setShowProfile(false)
        }}
      />
    )
  }

  // -----------------------------------------------------------------------
  // Render Dashboard Page if Chart Ready (unless user is mid-onboarding on /dashboard/2027)
  // -----------------------------------------------------------------------
  if (step === 'ready' && chartData && activeId && !(is2027Route && stayIn2027Wizard)) {
    return (
      <DashboardPage
        key={activeId}
        chartData={chartData}
        computed={chartData.computed}
        birthData={birthData}
        sessionId={sessionId}
        userId={activeId}
        apiBaseUrl={API_BASE_URL}
        profiles={profiles}
        activeProfileId={activeId}
        onOpenProfile={() => setShowProfile(true)}
        onOpenPricing={() => navigate('/pricing')}
      />
    )
  }

  if (step !== 'loading' && is2027Route && (step === 'welcome' || stayIn2027Wizard)) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <WebinarBannerStrip />
        <Navbar
          profiles={profiles}
          activeProfileId={activeId || undefined}
          onOpenProfile={() => setShowProfile(true)}
          onOpenPricing={() => navigate('/pricing')}
        />
        <main className="flex-1 py-6 sm:py-10 px-4 sm:px-6">
          <div className="max-w-6xl mx-auto mb-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setStayIn2027Wizard(false)
                navigate('/dashboard')
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">arrow_back</span>
              <span>Back to Dashboard</span>
            </button>
          </div>
          <KnowYour2027Experience
            apiBaseUrl={API_BASE_URL}
            onCaptureBirthDetails={handleSave2027BirthProfile}
          />
        </main>
        <Footer />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <WebinarBannerStrip />
      <Navbar
        profiles={profiles}
        activeProfileId={activeId || undefined}
        onOpenProfile={() => setShowProfile(true)}
        onOpenPricing={() => navigate('/pricing')}
      />

      <main className="relative z-10 max-w-[800px] mx-auto px-4 pt-12 pb-[180px]">
        <div className="space-y-6">
          {/* Loading State */}
          {step === 'loading' && (
            <AssistantMessage icon="hourglass_top">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 bg-primary rounded-full animate-bounce" />
                <div className="w-2 h-2 bg-primary rounded-full animate-bounce delay-100" />
                <div className="w-2 h-2 bg-primary rounded-full animate-bounce delay-200" />
                <span className="text-on-surface-variant ml-2">Checking saved horoscope profiles…</span>
              </div>
            </AssistantMessage>
          )}

          {/* Welcome Message (Design 1 only — Design 2/3 shows streamlined onboarding directly) */}
          {step !== 'loading' && !isBento && (
            <AssistantMessage icon="star">
              {profiles.length > 0
                ? '🙏 Namaste! Add a new profile for a family member or friend to analyze their Vedic birth chart.'
                : '🙏 Namaste! Welcome to JyotishaSutra AI. I will calculate your personalized Vedic birth chart and store up to 5 profiles for you and your loved ones.'}
            </AssistantMessage>
          )}

          {/* Birth Details & Location Form (Single Page) */}
          {step === 'welcome' && (
            <BirthDetailsForm
              onSubmit={handleBirthSubmit}
              initialData={editProfileId ? (profiles.find(p => p.id === editProfileId)?.birthData || undefined) : undefined}
              onCancel={activeId ? () => {
                setEditProfileId(null)
                setStep('ready')
              } : undefined}
            />
          )}

          {/* Computing State */}
          {step === 'computing' && (
            <ComputingCard
              steps={[
                { label: 'Finding Sidereal Planetary Positions', status: 'active', progress: 45 },
                { label: 'Calculating Houses & Lagna', status: 'waiting' },
                { label: 'Computing Nakshatras & Yogas', status: 'waiting' },
              ]}
            />
          )}

        </div>
      </main>
      <Footer />
    </div>
  )
}

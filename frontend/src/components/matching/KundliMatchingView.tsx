import { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import type { UserProfile } from '../../types/profile'
import TabChat, { type Message } from '../dashboard/TabChat'
import { authenticatedFetch } from '../../utils/apiClient'
import { readMatchingCache, writeMatchingCache } from '../../utils/matchingCache'
import { useDesign } from '../../context/DesignContext'
import { isBentoDesign } from '../../designs/registry'
import KundliMatchingV2 from '../../designs/design_2/KundliMatchingV2'

interface KundliMatchingViewProps {
  profiles: UserProfile[]
  apiBaseUrl: string
  sessionId: string
}

interface PersonFormState {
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

interface PlaceSuggestion {
  place_id: number
  display_name: string
  lat: string
  lon: string
}

const DEFAULT_PERSON_A: PersonFormState = {
  mode: 'manual',
  profileId: '',
  fullName: 'Partner A',
  dateOfBirth: '1998-05-15',
  timeOfBirth: '10:30',
  placeName: 'New Delhi, India',
  latitude: 28.6139,
  longitude: 77.209,
  placeNeedsResolve: false,
}

const DEFAULT_PERSON_B: PersonFormState = {
  mode: 'manual',
  profileId: '',
  fullName: 'Partner B',
  dateOfBirth: '2000-08-20',
  timeOfBirth: '14:15',
  placeName: 'Mumbai, India',
  latitude: 19.076,
  longitude: 72.8777,
  placeNeedsResolve: false,
}

function buildStateFromProfile(
  profile: UserProfile | undefined,
  baseDefault: PersonFormState,
  modeOverride?: 'profile' | 'manual'
): PersonFormState {
  if (!profile) {
    return {
      ...baseDefault,
      mode: modeOverride ?? baseDefault.mode,
    }
  }
  const rawBd: any = profile.birthData || {}
  const chartBd: any = profile.chartData?.birth_details || {}
  const dobRaw = rawBd.dateOfBirth || rawBd.date_of_birth || chartBd.dateOfBirth || chartBd.date_of_birth
  const tobRaw = rawBd.timeOfBirth || rawBd.time_of_birth || chartBd.timeOfBirth || chartBd.time_of_birth
  const latRaw = rawBd.latitude ?? chartBd.latitude
  const lonRaw = rawBd.longitude ?? chartBd.longitude
  const lat = typeof latRaw === 'number' && Number.isFinite(latRaw) ? latRaw : baseDefault.latitude
  const lon = typeof lonRaw === 'number' && Number.isFinite(lonRaw) ? lonRaw : baseDefault.longitude
  const rawPlace =
    rawBd.placeName ||
    rawBd.place_name ||
    rawBd.location ||
    chartBd.placeName ||
    chartBd.place_name
  const hasExplicitCoords = typeof latRaw === 'number' && typeof lonRaw === 'number'
  const placeName = rawPlace
    ? String(rawPlace)
    : hasExplicitCoords
      ? `${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E`
      : baseDefault.placeName

  return {
    mode: modeOverride ?? 'profile',
    profileId: profile.id,
    fullName: rawBd.fullName || rawBd.name || profile.name || baseDefault.fullName,
    dateOfBirth: dobRaw ? String(dobRaw).slice(0, 10) : baseDefault.dateOfBirth,
    timeOfBirth: tobRaw ? String(tobRaw).slice(0, 5) : baseDefault.timeOfBirth,
    placeName,
    latitude: lat,
    longitude: lon,
    placeNeedsResolve: false,
  }
}

async function resolvePlaceCoordinates(query: string): Promise<{ lat: number; lon: number; displayName: string } | null> {
  if (!query || query.trim().length < 2) return null
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query.trim())}&limit=1&addressdetails=1`,
      { headers: { 'User-Agent': 'JyotishasutraAI-VedicAstrology-Assistant' } }
    )
    if (!res.ok) return null
    const items: PlaceSuggestion[] = await res.json()
    if (!items || items.length === 0) return null
    return {
      lat: parseFloat(items[0].lat),
      lon: parseFloat(items[0].lon),
      displayName: items[0].display_name,
    }
  } catch {
    return null
  }
}

export default function KundliMatchingView({
  profiles = [],
  apiBaseUrl,
  sessionId,
}: KundliMatchingViewProps) {
  const initialCache = readMatchingCache<PersonFormState, Message>(sessionId)

  // Person A state (restored from valid session cache or first profile)
  const [personA, setPersonA] = useState<PersonFormState>(() => {
    if (initialCache?.personA) return initialCache.personA
    return buildStateFromProfile(profiles[0], DEFAULT_PERSON_A, profiles.length > 0 ? 'profile' : 'manual')
  })

  // Person B state (restored from valid session cache or second profile)
  const [personB, setPersonB] = useState<PersonFormState>(() => {
    if (initialCache?.personB) return initialCache.personB
    const secondProfile = profiles[1] || profiles[0]
    return buildStateFromProfile(secondProfile, DEFAULT_PERSON_B, profiles.length > 0 ? 'profile' : 'manual')
  })

  const [loading, setLoading] = useState(false)
  const [loadingAiReport, setLoadingAiReport] = useState(false)
  const [matchResult, setMatchResult] = useState<any>(() => initialCache?.matchResult || null)
  const [aiReport, setAiReport] = useState<string>(() => initialCache?.aiReport || '')

  // Chat State
  const [messages, setMessages] = useState<Message[]>(() => initialCache?.messages || [])
  const [loadingChat, setLoadingChat] = useState(false)

  // Re-hydrate when sessionId changes or expires
  useEffect(() => {
    const cached = readMatchingCache<PersonFormState, Message>(sessionId)
    if (cached) {
      setPersonA(cached.personA)
      setPersonB(cached.personB)
      setMatchResult(cached.matchResult)
      setAiReport(cached.aiReport || '')
      setMessages(cached.messages || [])
    } else {
      setMatchResult(null)
      setAiReport('')
      setMessages([])
    }
  }, [sessionId])

  // Sync newly loaded profiles independently for Partner A & B when no session cache exists
  useEffect(() => {
    if (profiles.length === 0) return
    const hasCached = Boolean(readMatchingCache<PersonFormState, Message>(sessionId))
    if (hasCached) return

    setPersonA((prev) => {
      if (prev.mode === 'manual' && prev.profileId === '') {
        return buildStateFromProfile(profiles[0], DEFAULT_PERSON_A, 'profile')
      }
      if (prev.mode === 'profile') {
        const matched = profiles.find((p) => p.id === prev.profileId) || profiles[0]
        return buildStateFromProfile(matched, DEFAULT_PERSON_A, 'profile')
      }
      return prev
    })

    setPersonB((prev) => {
      const targetDefault = profiles[1] || profiles[0]
      if (prev.mode === 'manual' && prev.profileId === '') {
        return buildStateFromProfile(targetDefault, DEFAULT_PERSON_B, 'profile')
      }
      if (prev.mode === 'profile') {
        const matched = profiles.find((p) => p.id === prev.profileId) || targetDefault
        return buildStateFromProfile(matched, DEFAULT_PERSON_B, 'profile')
      }
      return prev
    })
  }, [profiles, sessionId])

  const handleSendMessage = async (text: string) => {
    const userMsg: Message = {
      id: Math.random().toString(),
      sender: 'user',
      role: 'user',
      content: text,
      text: text,
    }

    const updatedMessages = [...messages, userMsg]
    setMessages(updatedMessages)
    setLoadingChat(true)

    try {
      const res = await authenticatedFetch(`${apiBaseUrl}/api/tab-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          message: text,
          tab: 'matching',
          is_initial: false,
          birth_details: {
            person_a: {
              profile_id: personA.mode === 'profile' ? personA.profileId : null,
              name: personA.fullName,
              date_str: personA.dateOfBirth,
              time_str: personA.timeOfBirth,
              latitude: personA.latitude,
              longitude: personA.longitude,
            },
            person_b: {
              profile_id: personB.mode === 'profile' ? personB.profileId : null,
              name: personB.fullName,
              date_str: personB.dateOfBirth,
              time_str: personB.timeOfBirth,
              latitude: personB.latitude,
              longitude: personB.longitude,
            }
          }
        }),
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || 'Failed to send message')
      }
      const data = await res.json()

      const assistantMsg: Message = {
        id: Math.random().toString(),
        sender: 'assistant',
        role: 'assistant',
        content: data.response,
        text: data.response,
      }

      const nextMessages = [...updatedMessages, assistantMsg]
      setMessages(nextMessages)
      if (matchResult) {
        writeMatchingCache({
          sessionId,
          personA,
          personB,
          matchResult,
          aiReport,
          messages: nextMessages,
          cachedAt: Date.now(),
        })
      }
    } catch (err: any) {
      console.error('Chat error:', err)
      const errorMsg: Message = {
        id: Math.random().toString(),
        sender: 'assistant',
        role: 'assistant',
        content: err.message || '🙏 I encountered an error while analyzing your question. Please try again.',
        text: err.message || '🙏 I encountered an error while analyzing your question. Please try again.',
      }
      setMessages((prev) => [...prev, errorMsg])
    } finally {
      setLoadingChat(false)
    }
  }

  const handleMatch = async () => {
    setLoading(true)
    setLoadingAiReport(false)
    try {
      let resolvedA = personA
      let resolvedB = personB

      if (resolvedA.mode === 'manual' && resolvedA.placeNeedsResolve) {
        const geo = await resolvePlaceCoordinates(resolvedA.placeName)
        if (geo) {
          resolvedA = { ...resolvedA, latitude: geo.lat, longitude: geo.lon, placeNeedsResolve: false }
          setPersonA(resolvedA)
        }
      }
      if (resolvedB.mode === 'manual' && resolvedB.placeNeedsResolve) {
        const geo = await resolvePlaceCoordinates(resolvedB.placeName)
        if (geo) {
          resolvedB = { ...resolvedB, latitude: geo.lat, longitude: geo.lon, placeNeedsResolve: false }
          setPersonB(resolvedB)
        }
      }

      const payload = {
        session_id: sessionId,
        include_ai_report: false,
        person_a: {
          profile_id: resolvedA.mode === 'profile' ? resolvedA.profileId : null,
          name: resolvedA.fullName || 'Partner A',
          date_str: resolvedA.dateOfBirth,
          time_str: resolvedA.timeOfBirth,
          latitude: resolvedA.latitude,
          longitude: resolvedA.longitude,
        },
        person_b: {
          profile_id: resolvedB.mode === 'profile' ? resolvedB.profileId : null,
          name: resolvedB.fullName || 'Partner B',
          date_str: resolvedB.dateOfBirth,
          time_str: resolvedB.timeOfBirth,
          latitude: resolvedB.latitude,
          longitude: resolvedB.longitude,
        },
      }

      const res = await authenticatedFetch(`${apiBaseUrl}/api/match-kundli`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        const data = await res.json()
        const nextReport = data.ai_report || ''
        setMatchResult(data.matching)
        setAiReport(nextReport)
        setMessages([])
        writeMatchingCache({
          sessionId,
          personA: resolvedA,
          personB: resolvedB,
          matchResult: data.matching,
          aiReport: nextReport,
          messages: [],
          cachedAt: Date.now(),
        })
      } else {
        const errData = await res.json().catch(() => ({}))
        alert(errData.detail || 'Failed to compute Kundli Matching. Please check your backend connection.')
      }
    } catch (err) {
      console.error('Kundli matching failed:', err)
      alert('Error connecting to Kundli Matching server.')
    } finally {
      setLoading(false)
    }
  }

  const handleGenerateAiReport = async () => {
    if (!matchResult || loadingAiReport) return
    setLoadingAiReport(true)
    try {
      const res = await authenticatedFetch(`${apiBaseUrl}/api/match-kundli/ai-report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          matching: matchResult,
        }),
      })

      if (res.ok) {
        const data = await res.json()
        const generatedReport = data.ai_report || ''
        setAiReport(generatedReport)
        writeMatchingCache({
          sessionId,
          personA,
          personB,
          matchResult,
          aiReport: generatedReport,
          messages,
          cachedAt: Date.now(),
        })
      } else {
        const errData = await res.json().catch(() => ({}))
        alert(errData.detail || 'Failed to generate AI Compatibility Report. Please try again.')
      }
    } catch (err) {
      console.error('AI Compatibility Report generation failed:', err)
      alert('Error connecting to Kundli Matching AI server.')
    } finally {
      setLoadingAiReport(false)
    }
  }

  const { activeDesign } = useDesign()
  const factors = matchResult?.ashtakoota?.factors || {}
  const totalScore = matchResult?.ashtakoota?.total_score || 0

  const handleSelectProfile = (side: 'a' | 'b', profileId: string) => {
    const chosen = profiles.find((p) => p.id === profileId)
    if (side === 'a') {
      setPersonA(buildStateFromProfile(chosen, DEFAULT_PERSON_A, 'profile'))
    } else {
      setPersonB(buildStateFromProfile(chosen, DEFAULT_PERSON_B, 'profile'))
    }
  }

  const handleSwapPartners = () => {
    const prevA = personA
    const prevB = personB
    setPersonA(prevB)
    setPersonB(prevA)
  }

  if (isBentoDesign(activeDesign)) {
    return (
      <>
        <KundliMatchingV2
          profiles={profiles}
          personA={personA}
          personB={personB}
          onChangePersonA={setPersonA}
          onChangePersonB={setPersonB}
          onSelectProfile={handleSelectProfile}
          onSwapPartners={handleSwapPartners}
          onMatch={handleMatch}
          loading={loading}
          matchResult={matchResult}
          aiReport={aiReport}
          loadingAiReport={loadingAiReport}
          onGenerateAiReport={handleGenerateAiReport}
          renderPlaceField={(side) => {
            const target = side === 'a' ? personA : personB
            const setter = side === 'a' ? setPersonA : setPersonB
            return (
              <BirthPlaceAutocompleteField
                value={target.placeName}
                latitude={target.latitude}
                longitude={target.longitude}
                placeholder={side === 'a' ? 'e.g., New Delhi, India' : 'e.g., Mumbai, India'}
                onChangeText={(text) =>
                  setter((prev) => ({
                    ...prev,
                    placeName: text,
                    placeNeedsResolve: text.trim().length > 0,
                  }))
                }
                onSelectPlace={(placeName, lat, lon) =>
                  setter((prev) => ({
                    ...prev,
                    placeName,
                    latitude: lat,
                    longitude: lon,
                    placeNeedsResolve: false,
                  }))
                }
              />
            )
          }}
        />
        <TabChat
          tab="matching"
          tabName="Kundli Matching"
          sessionId={sessionId}
          messages={messages}
          loading={loadingChat}
          onSendMessage={handleSendMessage}
        />
      </>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Header Banner */}
      <div className="celestial-card p-6 rounded-3xl bg-surface border border-outline-variant/60 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-primary-fixed rounded-2xl flex items-center justify-center text-primary font-bold shadow-xs shrink-0">
            <span className="material-symbols-outlined text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>
              diversity_2
            </span>
          </div>
          <div>
            <h2 className="font-display text-3xl font-bold text-primary">
              Vedic Kundli Matching (Gun Milan)
            </h2>
            <p className="text-xs text-on-surface-variant font-medium mt-0.5">
              Ashtakoota 36 Guna Milan · Manglik Alignment · Nadi/Bhakoot/Rajju Doshas · Yoni Compatibility & AI Synthesis
            </p>
          </div>
        </div>
      </div>

      {/* Dual Partner Selection Form */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Person A Selector Card */}
        <div className="bg-surface p-6 rounded-3xl border border-outline-variant/60 shadow-xs">
          <div className="flex items-center justify-between mb-4 border-b border-outline-variant/40 pb-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-xl">person</span>
              <h3 className="font-display text-xl font-bold text-primary">Partner A (Boy / Primary)</h3>
            </div>
            {profiles.length > 0 && (
              <div className="flex bg-surface-variant/40 p-1 rounded-xl text-xs font-semibold">
                <button
                  onClick={() =>
                    setPersonA((prev) => {
                      const matched = profiles.find((item) => item.id === prev.profileId) || profiles[0]
                      return buildStateFromProfile(matched, DEFAULT_PERSON_A, 'profile')
                    })
                  }
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    personA.mode === 'profile' ? 'bg-primary text-white shadow-xs' : 'text-on-surface-variant'
                  }`}
                >
                  Saved Profile
                </button>
                <button
                  onClick={() =>
                    setPersonA((prev) => {
                      if (prev.mode === 'profile') {
                        const matched = profiles.find((item) => item.id === prev.profileId) || profiles[0]
                        return buildStateFromProfile(matched, DEFAULT_PERSON_A, 'manual')
                      }
                      return { ...prev, mode: 'manual' }
                    })
                  }
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    personA.mode === 'manual' ? 'bg-primary text-white shadow-xs' : 'text-on-surface-variant'
                  }`}
                >
                  Enter Details
                </button>
              </div>
            )}
          </div>

          {personA.mode === 'profile' && profiles.length > 0 ? (
            <div className="space-y-2">
              <label className="text-xs font-bold text-on-surface-variant block mb-1.5">Select Profile</label>
              <select
                value={personA.profileId}
                onChange={(e) => {
                  const id = e.target.value
                  const p = profiles.find((item) => item.id === id)
                  setPersonA(buildStateFromProfile(p, DEFAULT_PERSON_A, 'profile'))
                }}
                className="w-full bg-background border border-outline-variant/80 rounded-2xl px-4 py-2.5 text-sm font-medium text-on-surface focus:outline-none focus:border-primary"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.relationship || 'Self'})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-on-surface-variant px-1 truncate">
                {personA.fullName} · {personA.dateOfBirth} · {personA.timeOfBirth} · {personA.placeName}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-on-surface-variant block mb-1">Full Name</label>
                <input
                  type="text"
                  value={personA.fullName}
                  onChange={(e) => setPersonA((prev) => ({ ...prev, fullName: e.target.value }))}
                  className="w-full bg-background border border-outline-variant/80 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
                  placeholder="Enter full name"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-on-surface-variant block mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={personA.dateOfBirth}
                    onChange={(e) => setPersonA((prev) => ({ ...prev, dateOfBirth: e.target.value }))}
                    className="w-full bg-background border border-outline-variant/80 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-on-surface-variant block mb-1">Time of Birth</label>
                  <input
                    type="time"
                    value={personA.timeOfBirth}
                    onChange={(e) => setPersonA((prev) => ({ ...prev, timeOfBirth: e.target.value }))}
                    className="w-full bg-background border border-outline-variant/80 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
              <BirthPlaceAutocompleteField
                value={personA.placeName}
                latitude={personA.latitude}
                longitude={personA.longitude}
                placeholder="e.g. New Delhi, India"
                onChangeText={(text) =>
                  setPersonA((prev) => ({ ...prev, placeName: text, placeNeedsResolve: true }))
                }
                onSelectPlace={(name, lat, lon) =>
                  setPersonA((prev) => ({ ...prev, placeName: name, latitude: lat, longitude: lon, placeNeedsResolve: false }))
                }
              />
            </div>
          )}
        </div>

        {/* Person B Selector Card */}
        <div className="bg-surface p-6 rounded-3xl border border-outline-variant/60 shadow-xs">
          <div className="flex items-center justify-between mb-4 border-b border-outline-variant/40 pb-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-xl">person_3</span>
              <h3 className="font-display text-xl font-bold text-primary">Partner B (Girl / Secondary)</h3>
            </div>
            {profiles.length > 0 && (
              <div className="flex bg-surface-variant/40 p-1 rounded-xl text-xs font-semibold">
                <button
                  onClick={() =>
                    setPersonB((prev) => {
                      const matched =
                        profiles.find((item) => item.id === prev.profileId) || profiles[1] || profiles[0]
                      return buildStateFromProfile(matched, DEFAULT_PERSON_B, 'profile')
                    })
                  }
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    personB.mode === 'profile' ? 'bg-primary text-white shadow-xs' : 'text-on-surface-variant'
                  }`}
                >
                  Saved Profile
                </button>
                <button
                  onClick={() =>
                    setPersonB((prev) => {
                      if (prev.mode === 'profile') {
                        const matched =
                          profiles.find((item) => item.id === prev.profileId) || profiles[1] || profiles[0]
                        return buildStateFromProfile(matched, DEFAULT_PERSON_B, 'manual')
                      }
                      return { ...prev, mode: 'manual' }
                    })
                  }
                  className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                    personB.mode === 'manual' ? 'bg-primary text-white shadow-xs' : 'text-on-surface-variant'
                  }`}
                >
                  Enter Details
                </button>
              </div>
            )}
          </div>

          {personB.mode === 'profile' && profiles.length > 0 ? (
            <div className="space-y-2">
              <label className="text-xs font-bold text-on-surface-variant block mb-1.5">Select Profile</label>
              <select
                value={personB.profileId}
                onChange={(e) => {
                  const id = e.target.value
                  const p = profiles.find((item) => item.id === id)
                  setPersonB(buildStateFromProfile(p, DEFAULT_PERSON_B, 'profile'))
                }}
                className="w-full bg-background border border-outline-variant/80 rounded-2xl px-4 py-2.5 text-sm font-medium text-on-surface focus:outline-none focus:border-primary"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.relationship || 'Self'})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-on-surface-variant px-1 truncate">
                {personB.fullName} · {personB.dateOfBirth} · {personB.timeOfBirth} · {personB.placeName}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-on-surface-variant block mb-1">Full Name</label>
                <input
                  type="text"
                  value={personB.fullName}
                  onChange={(e) => setPersonB((prev) => ({ ...prev, fullName: e.target.value }))}
                  className="w-full bg-background border border-outline-variant/80 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
                  placeholder="Enter full name"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-on-surface-variant block mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={personB.dateOfBirth}
                    onChange={(e) => setPersonB((prev) => ({ ...prev, dateOfBirth: e.target.value }))}
                    className="w-full bg-background border border-outline-variant/80 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-on-surface-variant block mb-1">Time of Birth</label>
                  <input
                    type="time"
                    value={personB.timeOfBirth}
                    onChange={(e) => setPersonB((prev) => ({ ...prev, timeOfBirth: e.target.value }))}
                    className="w-full bg-background border border-outline-variant/80 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
              <BirthPlaceAutocompleteField
                value={personB.placeName}
                latitude={personB.latitude}
                longitude={personB.longitude}
                placeholder="e.g. Mumbai, India"
                onChangeText={(text) =>
                  setPersonB((prev) => ({ ...prev, placeName: text, placeNeedsResolve: true }))
                }
                onSelectPlace={(name, lat, lon) =>
                  setPersonB((prev) => ({ ...prev, placeName: name, latitude: lat, longitude: lon, placeNeedsResolve: false }))
                }
              />
            </div>
          )}
        </div>
      </div>

      {/* Match Button */}
      <div className="text-center">
        <button
          onClick={handleMatch}
          disabled={loading}
          className="px-8 py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-2xl text-base font-bold shadow-lg shadow-orange-500/25 transition-all hover:scale-105 disabled:opacity-50 cursor-pointer inline-flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-xl" style={{ fontVariationSettings: "'FILL' 1" }}>
            favorite
          </span>
          {loading ? 'Calculating Ashtakoota Gunas…' : 'Match Kundli (Gun Milan)'}
        </button>
      </div>

      {/* Loading Spinner */}
      {loading && (
        <div className="py-12 text-center space-y-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-on-surface-variant font-medium animate-pulse">
            Calculating Ashtakoota 36 Gunas & Manglik Alignment…
          </p>
        </div>
      )}

      {/* Results Section */}
      {matchResult && !loading && (
        <div className="space-y-6 animate-fade-in-up">
          {/* Ashtakoota Score Gauge Card */}
          <div className="celestial-card p-6 sm:p-8 rounded-3xl bg-surface border border-outline-variant/60 shadow-xs flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-6">
              {/* Score Donut / Badge */}
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-amber-500 to-orange-500 text-white flex flex-col items-center justify-center shadow-lg shrink-0">
                <span className="text-3xl font-bold font-display leading-none">{totalScore}</span>
                <span className="text-[11px] font-medium opacity-90">/ 36 Gunas</span>
              </div>
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-primary-fixed text-primary border border-primary/20">
                  {matchResult.ashtakoota?.verdict}
                </span>
                <h3 className="font-display text-2xl font-bold text-primary mt-2">
                  {matchResult.person_a_name} & {matchResult.person_b_name}
                </h3>
                <p className="text-xs text-on-surface-variant mt-1 max-w-md">
                  {matchResult.ashtakoota?.recommendation}
                </p>
              </div>
            </div>

            {/* Yoni Symbol Compatibility Display */}
            <div className="bg-primary-fixed/40 p-4 rounded-2xl border border-primary/20 text-center shrink-0">
              <span className="text-xs font-bold text-primary block mb-1 uppercase tracking-wider">Yoni Animal Pairing</span>
              <span className="text-xl font-bold text-on-background block">
                {matchResult.yoni_pairing?.display}
              </span>
              <span className="text-[11px] font-semibold text-on-surface-variant">
                {matchResult.yoni_pairing?.relation}
              </span>
            </div>
          </div>

          {/* 8 Ashtakoota Factors Grid */}
          <div className="bg-surface p-6 rounded-3xl border border-outline-variant/60 shadow-xs">
            <h4 className="font-display text-xl font-bold text-primary mb-4 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-xl">fact_check</span>
              Ashtakoota 8 Compatibility Factors (36 Points)
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <FactorCard title="1. Varna (Spiritual)" pts={factors.varna?.obtained} max={1} desc={`${factors.varna?.boy_varna} & ${factors.varna?.girl_varna}`} />
              <FactorCard title="2. Vashya (Attraction)" pts={factors.vashya?.obtained} max={2} desc={`${factors.vashya?.boy_vashya} & ${factors.vashya?.girl_vashya}`} />
              <FactorCard title="3. Tara (Destiny)" pts={factors.tara?.obtained} max={3} desc="Nakshatra Distance" />
              <FactorCard title="4. Yoni (Physical)" pts={factors.yoni?.obtained} max={4} desc={matchResult.yoni_pairing?.relation} />
              <FactorCard title="5. Graha Maitri (Mental)" pts={factors.graha_maitri?.obtained} max={5} desc={factors.graha_maitri?.relation} />
              <FactorCard title="6. Gana (Temperament)" pts={factors.gana?.obtained} max={6} desc={factors.gana?.relation} />
              <FactorCard title="7. Bhakoot (Prosperity)" pts={factors.bhakoot?.obtained} max={7} desc={factors.bhakoot?.status} />
              <FactorCard title="8. Nadi (Progeny/Health)" pts={factors.nadi?.obtained} max={8} desc={factors.nadi?.status} />
            </div>
          </div>

          {/* Doshas & Marriage Timing Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Dosha Analysis Card */}
            <div className="bg-surface p-6 rounded-3xl border border-outline-variant/60 shadow-xs">
              <h4 className="font-display text-xl font-bold text-primary mb-3 flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-xl">shield</span>
                Vedic Dosha & Longevity Checks
              </h4>
              <ul className="space-y-2.5 text-xs text-on-surface font-medium">
                <li className="flex items-center justify-between p-2.5 rounded-xl bg-background border border-outline-variant/40">
                  <span>🔥 Manglik Compatibility:</span>
                  <span className="font-bold text-primary">{matchResult.dosha_analysis?.manglik_summary}</span>
                </li>
                <li className="flex items-center justify-between p-2.5 rounded-xl bg-background border border-outline-variant/40">
                  <span>🧬 Nadi Dosha:</span>
                  <span className="font-bold text-primary">{matchResult.dosha_analysis?.nadi_dosha?.status}</span>
                </li>
                <li className="flex items-center justify-between p-2.5 rounded-xl bg-background border border-outline-variant/40">
                  <span>💰 Bhakoot Dosha:</span>
                  <span className="font-bold text-primary">{matchResult.dosha_analysis?.bhakoot_dosha?.status}</span>
                </li>
                <li className="flex items-center justify-between p-2.5 rounded-xl bg-background border border-outline-variant/40">
                  <span>👑 Rajju Dosha (Longevity):</span>
                  <span className="font-bold text-primary">{matchResult.dosha_analysis?.rajju_dosha?.status}</span>
                </li>
              </ul>
            </div>

            {/* Marriage Timing Card */}
            <div className="bg-surface p-6 rounded-3xl border border-outline-variant/60 shadow-xs">
              <h4 className="font-display text-xl font-bold text-primary mb-3 flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-xl">event_available</span>
                Marriage Timing Estimate
              </h4>
              <div className="bg-primary-fixed/40 p-4 rounded-2xl border border-primary/20 text-xs leading-relaxed text-on-background font-medium">
                {matchResult.marriage_timing}
              </div>
            </div>
          </div>

          {/* AI Compatibility Report (on-demand) */}
          {aiReport ? (
            <div className="celestial-card p-6 sm:p-8 rounded-3xl bg-surface border border-outline-variant/60 shadow-xs">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-primary-fixed rounded-2xl flex items-center justify-center text-primary font-bold shadow-xs">
                  <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>
                    auto_awesome
                  </span>
                </div>
                <div>
                  <h3 className="font-display text-2xl font-bold text-primary">
                    AI Master Compatibility Report
                  </h3>
                  <p className="text-xs text-on-surface-variant">Empathetic Synthesis & Remedial Guidance</p>
                </div>
              </div>

              <div className="markdown-container text-sm leading-relaxed text-on-background">
                <ReactMarkdown>{aiReport}</ReactMarkdown>
              </div>
            </div>
          ) : (
            <div className="celestial-card p-6 sm:p-8 rounded-3xl bg-surface border border-outline-variant/60 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-primary-fixed rounded-2xl flex items-center justify-center text-primary font-bold shadow-xs shrink-0">
                  <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>
                    auto_awesome
                  </span>
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-primary">
                    AI Master Compatibility Report
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Want deeper planetary synthesis, relationship dynamics, and personalized remedies?
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGenerateAiReport}
                disabled={loadingAiReport}
                className="px-5 py-2.5 rounded-2xl bg-primary text-on-primary text-xs font-bold shadow-xs hover:opacity-95 disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
              >
                {loadingAiReport ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    <span>Generating AI Report…</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1" }}>
                      auto_awesome
                    </span>
                    <span>Generate AI Compatibility Report</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Tab Dedicated Chat Section */}
          <TabChat
            tab="matching"
            tabName="Kundli Matching"
            sessionId={sessionId}
            messages={messages}
            loading={loadingChat}
            onSendMessage={handleSendMessage}
          />
        </div>
      )}
    </div>
  )
}

function BirthPlaceAutocompleteField({
  value,
  latitude,
  longitude,
  placeholder,
  onChangeText,
  onSelectPlace,
}: {
  value: string
  latitude: number
  longitude: number
  placeholder: string
  onChangeText: (text: string) => void
  onSelectPlace: (placeName: string, lat: number, lon: number) => void
}) {
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([])
  const [showDropdown, setShowDropdown] = useState(false)
  const [loadingGeo, setLoadingGeo] = useState(false)

  useEffect(() => {
    const trimmed = value.trim()
    if (!trimmed || trimmed.length < 3) {
      setSuggestions([])
      setShowDropdown(false)
      return
    }
    const timer = setTimeout(async () => {
      setLoadingGeo(true)
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(trimmed)}&limit=5&addressdetails=1`,
          { headers: { 'User-Agent': 'JyotishasutraAI-VedicAstrology-Assistant' } }
        )
        if (res.ok) {
          const data: PlaceSuggestion[] = await res.json()
          setSuggestions(data)
        }
      } catch {
        // Silent fallback — coordinates remain intact or resolve on submit
      } finally {
        setLoadingGeo(false)
      }
    }, 350)
    return () => clearTimeout(timer)
  }, [value])

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-1">
        <label className="text-[11px] font-bold text-on-surface-variant">Birth Place</label>
        <span className="text-[10px] text-on-surface-variant/80">
          {loadingGeo ? 'Searching…' : `${latitude.toFixed(2)}°N, ${longitude.toFixed(2)}°E`}
        </span>
      </div>
      <input
        type="text"
        value={value}
        onFocus={() => suggestions.length > 0 && setShowDropdown(true)}
        onBlur={() => setTimeout(() => setShowDropdown(false), 180)}
        onChange={(e) => {
          onChangeText(e.target.value)
          setShowDropdown(true)
        }}
        className="w-full bg-background border border-outline-variant/80 rounded-xl px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
        placeholder={placeholder}
      />
      {showDropdown && suggestions.length > 0 && (
        <div className="absolute z-20 left-0 right-0 mt-1 max-h-44 overflow-y-auto bg-surface border border-outline-variant rounded-xl shadow-lg">
          {suggestions.map((item) => (
            <button
              key={item.place_id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                onSelectPlace(item.display_name, parseFloat(item.lat), parseFloat(item.lon))
                setShowDropdown(false)
              }}
              className="w-full text-left px-3 py-2 text-xs text-on-surface hover:bg-primary-fixed/40 border-b border-outline-variant/30 last:border-b-0 cursor-pointer"
            >
              {item.display_name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function FactorCard({ title, pts, max, desc }: { title: string; pts: number; max: number; desc: string }) {
  const percent = Math.min(100, Math.max(0, (pts / max) * 100))
  return (
    <div className="bg-background p-3.5 rounded-2xl border border-outline-variant/50">
      <div className="flex items-center justify-between text-xs font-bold text-on-surface mb-1">
        <span>{title}</span>
        <span className="text-primary">{pts} / {max}</span>
      </div>
      <div className="w-full h-1.5 bg-surface-variant rounded-full overflow-hidden mb-2">
        <div
          className="h-full bg-primary rounded-full transition-all"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="text-[10px] text-on-surface-variant truncate font-medium">{desc}</p>
    </div>
  )
}

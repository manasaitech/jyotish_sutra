/**
 * ProfilePage — Full-page settings & profile management view for JyotishaSutra AI.
 * Replaces the old Navbar dropdown with a premium, feature-rich profile section.
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { UserProfile } from '../types/profile'
import { useAuth } from '../context/AuthContext'
import { useDesign } from '../context/DesignContext'
import { getBrandLogoSrc, isBentoDesign } from '../designs/registry'
import { getCurrentTier } from '../utils/subscriptionManager'
import { TIER_CONFIG, getMaxProfilesForTier } from '../config/subscriptionConfig'
import { useTheme } from '../hooks/useTheme'

interface ProfilePageProps {
  profiles: UserProfile[]
  activeProfileId?: string
  onSelectProfile: (profileId: string) => void
  onAddNewProfile: () => void
  onDeleteProfile: (profileId: string) => void
  onOpenPricing: () => void
  onNavigateBack: () => void
  onEditProfileDetails: (profileId: string) => void
}

export default function ProfilePage({
  profiles,
  activeProfileId,
  onSelectProfile,
  onAddNewProfile,
  onDeleteProfile,
  onOpenPricing,
  onNavigateBack,
  onEditProfileDetails,
}: ProfilePageProps) {
  const navigate = useNavigate()
  const { user, logout, exitGuestMode, updateAccountProfile } = useAuth()
  const { activeDesign } = useDesign()
  const isDesign2 = isBentoDesign(activeDesign)
  const { theme, toggleTheme } = useTheme()

  const [isEditingName, setIsEditingName] = useState(false)
  const [editNameValue, setEditNameValue] = useState('')
  const [isSavingName, setIsSavingName] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)

  const handleSignOut = async () => {
    if (isSigningOut) return
    setIsSigningOut(true)
    try {
      await logout()
    } finally {
      onNavigateBack()
      navigate('/', { replace: true })
    }
  }

  const handleExitGuest = () => {
    exitGuestMode()
    onNavigateBack()
    navigate('/', { replace: true })
  }

  const handleSaveName = async () => {
    if (!editNameValue.trim()) return
    setIsSavingName(true)
    try {
      await updateAccountProfile(editNameValue.trim())
      setIsEditingName(false)
    } catch (error) {
      console.error("Failed to update profile name:", error)
      alert("Failed to update name. Please try again.")
    } finally {
      setIsSavingName(false)
    }
  }

  const currentTier = getCurrentTier()
  const tierConfig = TIER_CONFIG[currentTier]
  const resolvedTierColor = isDesign2
    ? currentTier === 'pro'
      ? '#1D4ED8'
      : currentTier === 'standard'
        ? '#2563EB'
        : '#475569'
    : tierConfig.color
  const maxProfiles = getMaxProfilesForTier(currentTier)
  const activeProfile = profiles.find((p) => p.id === activeProfileId) || profiles[0]


  // Get initials for avatar
  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((w) => w.charAt(0))
      .slice(0, 1)
      .join('')
      .toUpperCase()
  }

  return (
    <div className="min-h-screen bg-background transition-colors duration-300">
      {/* Header */}
      <nav className="glass border-b border-outline-variant/50 min-h-[64px] py-3 sticky top-0 z-50 flex items-center justify-between px-4 sm:px-6 md:px-10">
        <button
          onClick={onNavigateBack}
          className="flex items-center gap-2 text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-xl">arrow_back</span>
          <span className="text-sm font-medium">Back</span>
        </button>
        <div className="flex items-center gap-3">
          <img src={getBrandLogoSrc(activeDesign)} alt="JyotishaSutra AI Logo" className="w-8 h-8 object-contain rounded-xl" />
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-primary">
            Profile & Settings
          </h1>
        </div>
        <div className="w-20" /> {/* Spacer for centering */}
      </nav>

      {/* Main Content */}
      <main className="max-w-2xl mx-auto px-4 py-8 space-y-6">

        {/* ─── User Details Card ─── */}
        <section className="bg-surface border border-outline-variant/60 rounded-3xl p-6 shadow-xs animate-fade-in-up">
          <div className="flex items-start gap-5">
            {/* Avatar */}
            <div className="shrink-0">
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-white text-3xl font-bold shadow-md">
                {getInitials(user?.displayName || user?.email || 'Free')}
              </div>
            </div>

            {/* User Info */}
            <div className="flex-1 min-w-0 space-y-2">
              {/* Name (Editable for signed-in users) */}
              {isEditingName && user ? (
                <div className="flex items-center gap-1.5 max-w-full">
                  <input
                    type="text"
                    value={editNameValue}
                    onChange={(e) => setEditNameValue(e.target.value)}
                    className="px-2 py-1 rounded-xl border border-slate-300 text-sm font-semibold focus:ring-2 focus:ring-amber-500 focus:outline-none bg-surface text-on-surface w-full max-w-[200px]"
                    placeholder="Enter name"
                    autoFocus
                    disabled={isSavingName}
                  />
                  <button
                    onClick={handleSaveName}
                    disabled={isSavingName || !editNameValue.trim()}
                    className="p-1.5 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 transition-colors shadow-sm cursor-pointer disabled:opacity-50 flex items-center justify-center shrink-0"
                    title="Save name"
                  >
                    <span className="material-symbols-outlined text-sm block">check</span>
                  </button>
                  <button
                    onClick={() => setIsEditingName(false)}
                    disabled={isSavingName}
                    className="p-1.5 bg-surface-variant text-on-surface-variant rounded-lg hover:bg-outline-variant transition-colors shadow-xs cursor-pointer flex items-center justify-center shrink-0"
                    title="Cancel"
                  >
                    <span className="material-symbols-outlined text-sm block">close</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-bold text-on-surface truncate">
                    {user?.displayName || 'Free Kundli Explorer'}
                  </h2>
                  {!user && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                      Guest Mode
                    </span>
                  )}
                  {user && (
                    <button
                      onClick={() => {
                        setEditNameValue(user.displayName || 'Seeker')
                        setIsEditingName(true)
                      }}
                      className="text-on-surface-variant/60 hover:text-primary transition-colors cursor-pointer flex items-center justify-center shrink-0 p-1 rounded-lg hover:bg-surface-variant/40"
                      title="Edit display name"
                    >
                      <span className="material-symbols-outlined text-base">edit</span>
                    </button>
                  )}
                </div>
              )}

              {/* Email */}
              <div className="flex items-center gap-2 text-on-surface-variant">
                <span className="material-symbols-outlined text-sm">mail</span>
                <span className="text-sm truncate">
                  {user?.email || (!user ? 'Guest session · Saved on this browser' : 'Not available')}
                </span>
              </div>

              {!user && (
                <button
                  type="button"
                  onClick={() => navigate('/login?redirect=/dashboard')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-colors shadow-xs cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">login</span>
                  <span>Sign In to Save Permanently</span>
                </button>
              )}

              {/* Member Since */}
              <div className="flex items-center gap-2 text-on-surface-variant">
                <span className="material-symbols-outlined text-sm">calendar_today</span>
                <span className="text-xs">Member since {new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</span>
              </div>

              {/* Active Profile Birth Details */}
              {activeProfile?.birthData && (
                <div className="mt-3.5 pt-3.5 border-t border-outline-variant/60 space-y-2">
                  <p className="text-[10px] uppercase font-extrabold tracking-wider text-primary">Active Birth Chart Details</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs text-on-surface-variant">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-sm shrink-0">cake</span>
                      <span>DOB: <strong className="text-on-surface font-bold">{activeProfile.birthData.dateOfBirth}</strong></span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-sm shrink-0">schedule</span>
                      <span>TOB: <strong className="text-on-surface font-bold">{activeProfile.birthData.timeOfBirth || 'Unknown'}</strong></span>
                    </div>
                    <div className="flex items-center gap-2 sm:col-span-2">
                      <span className="material-symbols-outlined text-sm shrink-0">location_on</span>
                      <span className="truncate">POB: <strong className="text-on-surface font-bold">{activeProfile.birthData.placeName || 'Unknown'}</strong></span>
                    </div>
                  </div>

                  <button
                    onClick={() => onEditProfileDetails(activeProfile.id)}
                    className="mt-1 flex items-center gap-1 text-[11px] font-bold text-primary hover:text-amber-600 transition-colors cursor-pointer w-fit"
                  >
                    <span className="material-symbols-outlined text-xs">edit</span>
                    Edit Birth Details
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ─── Appearance / Theme Toggle ─── */}
        <section className="bg-surface border border-outline-variant/60 rounded-3xl p-6 shadow-xs animate-fade-in-up delay-100 space-y-4">
          <h3 className="font-display text-lg font-semibold text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-xl" style={{ fontVariationSettings: "'FILL' 1" }}>palette</span>
            Appearance
          </h3>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-on-surface">Theme Mode</p>
              <p className="text-xs text-on-surface-variant mt-0.5">
                {theme === 'light' ? 'Light mode is active' : 'Dark mode is active'}
              </p>
            </div>

            {/* Segmented Toggle */}
            <button
              onClick={toggleTheme}
              className="relative flex items-center w-[140px] h-10 bg-surface-variant/60 border border-outline-variant rounded-2xl p-1 cursor-pointer transition-all"
            >
              {/* Sliding indicator */}
              <div
                className={`absolute top-1 h-8 w-[66px] bg-primary rounded-xl shadow-md transition-all duration-300 ease-in-out ${theme === 'dark' ? 'left-[70px]' : 'left-1'
                  }`}
              />
              {/* Light label */}
              <span
                className={`relative z-10 flex-1 flex items-center justify-center gap-1 text-xs font-bold transition-colors duration-300 ${theme === 'light' ? 'text-on-primary' : 'text-on-surface-variant'
                  }`}
              >
                <span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>light_mode</span>
                Light
              </span>
              {/* Dark label */}
              <span
                className={`relative z-10 flex-1 flex items-center justify-center gap-1 text-xs font-bold transition-colors duration-300 ${theme === 'dark' ? 'text-on-primary' : 'text-on-surface-variant'
                  }`}
              >
                <span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>dark_mode</span>
                Dark
              </span>
            </button>
          </div>

          <hr className="border-outline-variant/40" />

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-on-surface">Guided Tour</p>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Learn how to navigate your Vedic astrology space
              </p>
            </div>
            <button
              onClick={() => {
                if (user?.uid) {
                  localStorage.removeItem(`jyotishasutra_onboarding_completed_${user.uid}`)
                }
                onNavigateBack()
                setTimeout(() => {
                  window.dispatchEvent(new Event('jyotishasutra_restart_tour'))
                }, 300)
              }}
              className="px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-sm">explore</span>
              Restart Tour
            </button>
          </div>
        </section>

        {/* ─── Subscription Plan Card ─── */}
        <section className="bg-surface border border-outline-variant/60 rounded-3xl p-6 shadow-xs animate-fade-in-up delay-200">
          <h3 className="font-display text-lg font-semibold text-on-surface mb-4 flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-xl" style={{ fontVariationSettings: "'FILL' 1" }}>workspace_premium</span>
            Subscription
          </h3>

          <div className="flex items-center justify-between p-4 rounded-2xl border border-outline-variant/40" style={{ background: tierConfig.bgGradient }}>
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center text-white text-xl shadow-md"
                style={{ backgroundColor: resolvedTierColor }}
              >
                <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>
                  {tierConfig.icon}
                </span>
              </div>
              <div>
                <p className="text-base font-bold text-on-surface">{tierConfig.label} Plan</p>
                <p className="text-xs text-on-surface-variant">
                  {tierConfig.price}{tierConfig.priceSubtext} · {tierConfig.dailyChatLimit === Infinity ? 'Unlimited' : tierConfig.dailyChatLimit} chats/day
                </p>
              </div>
            </div>

            <button
              onClick={onOpenPricing}
              className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
            >
              {currentTier === 'pro' ? 'Manage' : 'Upgrade'}
            </button>
          </div>

          {/* Feature highlights */}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {tierConfig.features.slice(0, 4).map((feature, i) => (
              <div key={i} className="flex items-start gap-1.5 text-xs text-on-surface-variant">
                <span className="material-symbols-outlined text-primary text-sm mt-0.5" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                <span className="leading-snug">{feature}</span>
              </div>
            ))}
          </div>
        </section>

        {/* ─── Saved Chart Profiles ─── */}
        <section className="bg-surface border border-outline-variant/60 rounded-3xl p-6 shadow-xs animate-fade-in-up delay-300">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-lg font-semibold text-on-surface flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-xl" style={{ fontVariationSettings: "'FILL' 1" }}>group</span>
              Chart Profiles
            </h3>
            <span className="text-xs font-semibold text-primary bg-primary-fixed px-2.5 py-1 rounded-full border border-primary/20">
              {profiles.length}/{maxProfiles}
            </span>
          </div>

          <div className="space-y-2">
            {profiles.map((profile) => {
              const isActive = profile.id === activeProfileId
              return (
                <div
                  key={profile.id}
                  className={`flex items-center justify-between p-3 rounded-2xl border transition-all ${isActive
                    ? 'bg-primary-fixed/40 border-primary/30'
                    : 'border-outline-variant/40 hover:bg-surface-variant/30'
                    }`}
                >
                  <button
                    onClick={() => {
                      onSelectProfile(profile.id)
                    }}
                    className="flex-1 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 ${isActive
                        ? 'bg-primary text-white shadow-md'
                        : 'bg-surface-variant text-on-surface-variant'
                        }`}
                    >
                      {profile.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-on-surface truncate flex items-center gap-1.5">
                        {profile.name}
                        {isActive && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-primary bg-primary-fixed px-1.5 py-0.5 rounded-full">
                            Active
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-on-surface-variant">
                        {profile.relationship || 'Self'}
                        {profile.chartData?.metadata?.ascendant_sign && (
                          <> · {profile.chartData.metadata.ascendant_sign} Asc</>
                        )}
                      </p>
                    </div>
                  </button>

                  {/* Action buttons (Edit & Delete) */}
                  <div className="flex items-center gap-1 shrink-0 ml-2">
                    {/* Edit button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        onEditProfileDetails(profile.id)
                      }}
                      title="Edit birth details"
                      className="text-on-surface-variant/50 hover:text-primary p-2 rounded-xl hover:bg-primary/10 transition-all cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-base">edit</span>
                    </button>

                    {/* Delete button */}
                    {profiles.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          if (confirm(`Remove profile for ${profile.name}?`)) {
                            onDeleteProfile(profile.id)
                          }
                        }}
                        title="Remove profile"
                        className="text-on-surface-variant/50 hover:text-red-500 p-2 rounded-xl hover:bg-red-500/10 transition-all cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-base">delete_outline</span>
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Add Profile Button */}
          <button
            onClick={onAddNewProfile}
            disabled={profiles.length >= maxProfiles}
            className="w-full mt-4 flex items-center justify-center gap-2 py-3 px-4 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-2xl text-sm font-bold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-lg">person_add</span>
            {profiles.length >= maxProfiles
              ? `Profile Limit Reached (${maxProfiles})`
              : 'Add Profile (Family / Friend)'}
          </button>
        </section>

        {/* ─── Sign Out / Exit Guest Mode ─── */}
        <section className="animate-fade-in-up delay-500">
          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
              className="w-full flex items-center justify-center gap-2.5 py-3.5 px-4 bg-surface border border-red-200 hover:border-red-400 hover:bg-red-50 text-red-600 rounded-2xl text-sm font-bold transition-all cursor-pointer shadow-xs disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-lg">logout</span>
              {isSigningOut
                ? 'Signing Out...'
                : `Sign Out${user?.displayName ? ` (${user.displayName})` : ''}`}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleExitGuest}
              className="w-full flex items-center justify-center gap-2.5 py-3.5 px-4 bg-surface border border-red-200 hover:border-red-400 hover:bg-red-50 text-red-600 rounded-2xl text-sm font-bold transition-all cursor-pointer shadow-xs"
            >
              <span className="material-symbols-outlined text-lg">logout</span>
              Exit Guest Mode
            </button>
          )}
        </section>

        {/* Bottom Spacer */}
        <div className="h-8" />
      </main>
    </div>
  )
}

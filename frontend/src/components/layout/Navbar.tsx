import { useState } from 'react'
import type { UserProfile } from '../../types/profile'
import { getCurrentTier } from '../../utils/subscriptionManager'
import { TIER_CONFIG } from '../../config/subscriptionConfig'
import { Link } from 'react-router-dom'
import ExpertConsultationModal from '../expert/ExpertConsultationModal'
import { useAuth } from '../../context/AuthContext'
import { getBrandLogoSrc, isAdminEmail, isBentoDesign } from '../../designs/registry'
import { useDesign } from '../../context/DesignContext'

interface NavbarProps {
  profiles?: UserProfile[]
  activeProfileId?: string
  onOpenProfile?: () => void
  onOpenPricing?: () => void
}

export default function Navbar({
  profiles = [],
  activeProfileId,
  onOpenProfile,
  onOpenPricing,
}: NavbarProps) {
  const { user, isGuest } = useAuth()
  const { activeDesign } = useDesign()
  const isDesign2 = isBentoDesign(activeDesign)
  const [isExpertModalOpen, setIsExpertModalOpen] = useState(false)
  const currentTier = getCurrentTier()
  const tierConfig = TIER_CONFIG[currentTier]
  const resolvedTierColor = isDesign2
    ? currentTier === 'pro'
      ? '#1D4ED8'
      : currentTier === 'standard'
        ? '#2563EB'
        : '#475569'
    : tierConfig.color

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || profiles[0]

  return (
    <>
      <nav className="glass border-b border-outline-variant/50 min-h-[56px] sm:min-h-[64px] py-1.5 sm:py-2 sticky top-0 z-50 flex items-center justify-between px-2 sm:px-6 md:px-10 gap-1 overflow-x-hidden">
        {/* Clickable Logo Link */}
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 shrink">
          <Link to="/" className="flex items-center gap-1.5 min-w-0 hover:opacity-90 transition-opacity no-underline cursor-pointer">
            <img src={getBrandLogoSrc(activeDesign)} alt="JyotishaSutra AI Logo" className="w-7 h-7 sm:w-10 sm:h-10 object-contain rounded-xl shrink-0" />
            <div className="min-w-0 text-left">
              <h1 className="font-display text-[13px] xs:text-[15px] sm:text-[22px] md:text-[26px] leading-tight font-bold text-primary truncate">
                JyotishaSutra AI
              </h1>
              <p className="text-[10px] sm:text-[12px] leading-none font-semibold text-on-surface-variant hidden sm:block">
                Modular AI Astrology Platform
              </p>
            </div>
          </Link>
          {/* Subscription Tier Badge */}
          <button
            onClick={onOpenPricing}
            title="Click to view subscription plans"
            className="text-[8px] sm:text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-full text-white shadow-xs transition-all hover:scale-105 cursor-pointer shrink-0 hidden xs:inline-block"
            style={{ backgroundColor: resolvedTierColor }}
          >
            {tierConfig.label}
          </button>
        </div>

        {/* Navigation & Profile Section Trigger */}
        <div className="flex items-center gap-1 sm:gap-3 shrink-0">
          {/* Admin Panel Button */}
          {user && isAdminEmail(user.email) && (
            <Link
              to="/admin/campaigns"
              className={`flex items-center gap-1 px-1.5 py-1 sm:px-3 sm:py-1.5 ${
                isDesign2
                  ? 'rounded-full border border-primary/40 text-primary hover:bg-primary/10'
                  : 'rounded-lg sm:rounded-2xl border border-amber-500/40 text-amber-500 hover:bg-amber-500/10'
              } font-bold text-[10px] sm:text-xs shadow-xs transition-all cursor-pointer shrink-0 no-underline`}
            >
              <span className="material-symbols-outlined text-xs sm:text-base">
                settings_suggest
              </span>
              <span className="hidden sm:inline">Admin Panel</span>
              <span className="sm:hidden">Admin</span>
            </Link>
          )}

          {/* Guest Sign-In Button */}
          {!user && isGuest && (
            <Link
              to="/login?redirect=/dashboard"
              className={`flex items-center gap-1 px-2 py-1 sm:px-3 sm:py-1.5 ${
                isDesign2
                  ? 'rounded-full border border-primary/40 text-primary hover:bg-primary/10'
                  : 'rounded-lg sm:rounded-2xl border border-primary/40 text-primary hover:bg-primary/10'
              } font-bold text-[10px] sm:text-xs shadow-xs transition-all cursor-pointer shrink-0 no-underline`}
            >
              <span className="material-symbols-outlined text-xs sm:text-base">login</span>
              <span>Sign In</span>
            </Link>
          )}

          {/* Talk to Expert Button */}
          <button
            onClick={() => setIsExpertModalOpen(true)}
            className={`flex items-center gap-1 px-2 py-1 sm:px-3 sm:py-1.5 ${
              isDesign2
                ? 'rounded-full bg-[var(--d2-accent)] hover:opacity-95 text-[var(--d2-text-main)] border border-[var(--d2-accent-border)]'
                : 'rounded-lg sm:rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 border border-amber-300'
            } font-extrabold text-[10px] sm:text-xs shadow-md transition-all cursor-pointer shrink-0`}
          >
            <span className="material-symbols-outlined text-xs sm:text-base" style={{ fontVariationSettings: "'FILL' 1" }}>
              support_agent
            </span>
            <span className="hidden sm:inline">Talk to Expert</span>
            <span className="sm:hidden">Expert</span>
          </button>

          {/* Upgrade / Pricing Button */}
          <button
            onClick={onOpenPricing}
            className={`flex items-center gap-1 px-2 py-1 sm:px-3 sm:py-1.5 ${
              isDesign2
                ? 'rounded-full bg-primary hover:bg-primary-container shadow-primary/20'
                : 'rounded-lg sm:rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 shadow-orange-500/20'
            } text-white font-bold text-[10px] sm:text-xs shadow-md transition-all cursor-pointer shrink-0`}
          >
            <span className="material-symbols-outlined text-xs sm:text-base" style={{ fontVariationSettings: "'FILL' 1" }}>
              workspace_premium
            </span>
            <span className="hidden sm:inline">Pricing & Plans</span>
            <span className="sm:hidden">Plans</span>
          </button>

          {/* Profile Section Trigger Button */}
          {activeProfile ? (
            <button
              onClick={onOpenProfile}
              data-tour="profile-trigger"
              className="flex items-center gap-1 bg-surface border border-outline-variant hover:border-primary/50 p-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-2xl shadow-xs transition-all cursor-pointer hover:bg-surface-variant/30 shrink-0"
            >
              <div className="w-6 h-6 sm:w-7 sm:h-7 bg-primary-fixed rounded-full flex items-center justify-center text-primary text-xs font-bold shrink-0">
                {activeProfile.name.charAt(0).toUpperCase()}
              </div>
              <div className="text-left hidden md:block">
                <p className="text-xs font-bold text-on-surface leading-tight truncate max-w-[100px]">
                  {activeProfile.name}
                </p>
                <p className="text-[10px] text-primary font-semibold leading-none">
                  {activeProfile.relationship || 'Self'}
                </p>
              </div>
            </button>
          ) : null}
        </div>
      </nav>

      {/* Expert Consultation Booking Modal */}
      <ExpertConsultationModal
        isOpen={isExpertModalOpen}
        onClose={() => setIsExpertModalOpen(false)}
      />
    </>
  )
}

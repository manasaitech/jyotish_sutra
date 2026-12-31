import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useDesign } from '../context/DesignContext'
import { getBrandLogoSrc } from '../designs/registry'
import usePageSEO from '../hooks/usePageSEO'
import WebinarBannerStrip from '../components/layout/WebinarBannerStrip'

interface LoginPageProps {
  onSuccess?: () => void
  onClose?: () => void
}

export default function LoginPage({ onSuccess, onClose }: LoginPageProps) {
  usePageSEO()
  const { loginWithGoogle, user } = useAuth()
  const { activeDesign } = useDesign()

  const isReturningUser =
    localStorage.getItem('astro_has_signed_up') === 'true' ||
    localStorage.getItem('astro_accepted_terms') === 'true' ||
    localStorage.getItem('astro_is_logged_in') === 'true'

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [agreeToPolicies, setAgreeToPolicies] = useState(isReturningUser)

  const handleGoogleLogin = async () => {
    if (!agreeToPolicies && !isReturningUser) {
      setError('Please agree to the Terms & Conditions and Privacy Policy to proceed.')
      return
    }

    try {
      setLoading(true)
      setError(null)
      await loginWithGoogle()
      localStorage.setItem('astro_has_signed_up', 'true')
      localStorage.setItem('astro_accepted_terms', 'true')
      if (onSuccess) onSuccess()
    } catch (err: any) {
      console.error('Google login error:', err)
      let msg = err.message || 'Google sign-in failed. Please try again.'
      if (msg.includes('auth/api-key-not-valid') || msg.includes('api-key-not-valid')) {
        msg = 'Firebase configuration missing on host. Please add VITE_FIREBASE_* environment variables in your Render Dashboard.'
      }
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col font-sans relative overflow-x-hidden">
      {/* WEBINAR BANNER STRIP */}
      <WebinarBannerStrip />

      <div className="flex-1 flex items-center justify-center p-3 sm:p-6 py-6 relative">
        {/* BACKGROUND CELESTIAL BLURS */}
        <div className="absolute top-10 left-1/4 w-72 sm:w-96 h-72 sm:h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-10 right-1/4 w-72 sm:w-96 h-72 sm:h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

        {/* LOGIN CARD */}
        <div className="w-full max-w-md bg-surface/95 sm:backdrop-blur-xl border border-outline-variant/60 rounded-3xl p-4 sm:p-8 shadow-xl relative z-10 space-y-5 sm:space-y-6 mx-auto my-auto">
          
          {/* CLOSE BUTTON (IF MODAL) */}
          {onClose && (
            <button
              onClick={onClose}
              className="absolute top-3.5 right-3.5 text-on-surface-variant hover:text-on-surface p-2 rounded-full hover:bg-surface-variant/40 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-xl">close</span>
            </button>
          )}

          {/* LOGO & HEADER */}
          <div className="text-center space-y-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-800 text-[11px] sm:text-xs font-bold uppercase tracking-wider">
              <img src={getBrandLogoSrc(activeDesign)} alt="Logo" className="w-4 h-4 object-contain rounded-xs" />
              JyotishaSutra AI Auth
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-on-surface font-serif leading-tight">
              Welcome to JyotishaSutra AI
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant max-w-xs mx-auto leading-relaxed">
              Access your personalized horoscopes, Dasha timelines, & AI predictions instantly with your Google Account.
            </p>
          </div>

          {/* ERROR ALERT */}
          {error && (
            <div className="p-3.5 bg-error-container/20 border border-error/30 text-error rounded-2xl text-xs flex items-center gap-2">
              <span className="material-symbols-outlined text-base shrink-0">error</span>
              <span className="leading-snug">{error}</span>
            </div>
          )}

          {/* ALREADY LOGGED IN STATE */}
          {user ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/20 mx-auto flex items-center justify-center text-primary text-2xl font-bold overflow-hidden">
                {user.photoURL ? (
                  <img src={user.photoURL} alt={user.displayName || ''} className="w-full h-full rounded-full object-cover" />
                ) : (
                  user.displayName?.charAt(0).toUpperCase()
                )}
              </div>
              <div>
                <div className="text-base font-bold text-on-surface">{user.displayName}</div>
                <div className="text-xs text-on-surface-variant truncate max-w-xs mx-auto">{user.email}</div>
              </div>
              <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 text-xs font-bold rounded-xl">
                ✓ Logged in & Authenticated
              </div>
              {onSuccess && (
                <button
                  onClick={onSuccess}
                  className="w-full py-3.5 sm:py-3 min-h-[48px] bg-primary text-white font-bold text-base sm:text-sm rounded-2xl hover:bg-primary/90 transition-colors shadow-md cursor-pointer"
                >
                  Continue to Dashboard
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4 pt-1">
              {/* TERMS & PRIVACY CHECKBOX (FOR SIGN UP / FIRST TIME USERS) */}
              {!isReturningUser && (
                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-on-surface-variant leading-relaxed select-none p-1.5 rounded-xl hover:bg-surface-variant/20 transition-colors">
                  <input
                    type="checkbox"
                    checked={agreeToPolicies}
                    onChange={(e) => {
                      setAgreeToPolicies(e.target.checked)
                      if (e.target.checked && error?.includes('agree to the Terms')) {
                        setError(null)
                      }
                    }}
                    className="mt-0.5 w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary accent-primary shrink-0 cursor-pointer"
                  />
                  <span>
                    I agree to the{' '}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-primary font-bold hover:underline"
                    >
                      Terms & Conditions
                    </a>{' '}
                    and{' '}
                    <a
                      href="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-primary font-bold hover:underline"
                    >
                      Privacy Policy
                    </a>
                  </span>
                </label>
              )}

              {/* GOOGLE LOGIN BUTTON */}
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading}
                className="w-full py-3.5 sm:py-4 px-5 min-h-[52px] bg-surface border border-outline-variant/80 hover:border-primary/60 text-on-surface font-semibold text-base sm:text-sm rounded-2xl transition-all shadow-sm hover:shadow-md flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50 active:scale-[0.99]"
              >
                {loading ? (
                  <span className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span className="font-semibold text-on-surface">Sign in with Google</span>
                  </>
                )}
              </button>

              <div className="text-center text-[11px] text-on-surface-variant/70 pt-1">
                🔒 Fast, 1-Click Secure Authentication via Google OAuth
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

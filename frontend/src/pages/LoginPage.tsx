import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { useDesign } from '../context/DesignContext'
import { getBrandLogoSrc } from '../designs/registry'
import usePageSEO from '../hooks/usePageSEO'
import WebinarBannerStrip from '../components/layout/WebinarBannerStrip'

interface LoginPageProps {
  onSuccess?: () => void
  onClose?: () => void
}

type AuthMode = 'signin' | 'signup' | 'forgot'
type OtpPurpose = 'signup' | 'login' | 'set_password' | 'reset_password'

const STRICT_EMAIL_REGEX = /^[A-Za-z0-9.!#$%&*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/
const SQLI_EMAIL_PATTERN = /['";\\/\x00]|--/

function evaluatePasswordRules(pw: string) {
  return {
    lengthOk: pw.length >= 8 && pw.length <= 16,
    hasUpper: /[A-Z]/.test(pw),
    hasLower: /[a-z]/.test(pw),
    hasNumber: /[0-9]/.test(pw),
    hasSymbol: /[^A-Za-z0-9\s]/.test(pw),
    noSpaces: !/\s/.test(pw),
  }
}

function validateStrongPassword(pw: string, label = 'Password'): string | null {
  const c = evaluatePasswordRules(pw)
  if (!c.lengthOk) {
    return `${label} must be 8 to 16 characters long.`
  }
  if (!c.noSpaces) {
    return `${label} cannot contain spaces.`
  }
  if (!c.hasUpper || !c.hasLower || !c.hasNumber || !c.hasSymbol) {
    return `${label} must include uppercase, lowercase, a number, and a special symbol.`
  }
  return null
}

function PasswordStrengthChecklist({ password }: { password: string }) {
  const checks = evaluatePasswordRules(password)
  const items = [
    { ok: checks.lengthOk, label: '8–16 chars' },
    { ok: checks.hasUpper, label: 'Uppercase (A-Z)' },
    { ok: checks.hasLower, label: 'Lowercase (a-z)' },
    { ok: checks.hasNumber, label: 'Number (0-9)' },
    { ok: checks.hasSymbol, label: 'Symbol (!@#$...)' },
  ]
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1" aria-label="Password strength requirements">
      {items.map((item) => (
        <div
          key={item.label}
          className={`flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md border transition-colors ${
            password.length === 0
              ? 'text-on-surface-variant/75 border-outline-variant/40 bg-surface-variant/20'
              : item.ok
              ? 'text-emerald-700 border-emerald-300 bg-emerald-50'
              : 'text-amber-700 border-amber-200 bg-amber-50/70'
          }`}
        >
          <span className="material-symbols-outlined text-[12px]">
            {password.length === 0 ? 'radio_button_unchecked' : item.ok ? 'check_circle' : 'cancel'}
          </span>
          <span>{item.label}</span>
        </div>
      ))}
    </div>
  )
}

function getBackendUrl(): string {
  return (
    import.meta.env.VITE_BACKEND_URL ||
    (typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
      ? 'http://localhost:8000'
      : 'https://jyotishasutrabackend.onrender.com')
  )
}

export default function LoginPage({ onSuccess, onClose }: LoginPageProps) {
  usePageSEO()
  const { loginWithGoogle, loginWithCustomToken, enterGuestMode, user } = useAuth()
  const { activeDesign } = useDesign()

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [infoMessage, setInfoMessage] = useState<string | null>(null)
  const [agreeToPolicies, setAgreeToPolicies] = useState(false)

  // Email Sign In / Sign Up with OTP state
  const [authMode, setAuthMode] = useState<AuthMode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [otpStepActive, setOtpStepActive] = useState(false)
  const [otpPurpose, setOtpPurpose] = useState<OtpPurpose>('signup')
  const [otpCode, setOtpCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendCooldown])

  const markSignedUp = () => {
    localStorage.setItem('astro_has_signed_up', 'true')
    localStorage.setItem('astro_accepted_terms', 'true')
  }

  const ensureSignupPolicyAccepted = (): boolean => {
    if (!agreeToPolicies) {
      setError('Please agree to the Terms & Conditions and Privacy Policy to sign up.')
      return false
    }
    return true
  }

  const validateEmailInput = (raw: string): string | null => {
    const cleanedRaw = (raw || '').replace(/\x00/g, '').trim()
    if (!cleanedRaw || SQLI_EMAIL_PATTERN.test(cleanedRaw)) {
      setError('Please enter a valid email address.')
      return null
    }
    const cleaned = cleanedRaw.toLowerCase()
    if (cleaned.length > 255 || !STRICT_EMAIL_REGEX.test(cleaned)) {
      setError('Please enter a valid email address.')
      return null
    }
    return cleaned
  }

  const handleGuestLogin = () => {
    setError(null)
    setInfoMessage(null)
    enterGuestMode()
    if (onSuccess) {
      onSuccess()
    } else {
      window.location.href = '/dashboard'
    }
  }

  const handleGoogleLogin = async () => {
    try {
      setLoading(true)
      setError(null)
      setInfoMessage(null)
      await loginWithGoogle()
      markSignedUp()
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

  const requestEmailOtp = async (targetPurpose: OtpPurpose = 'signup') => {
    if (targetPurpose === 'signup' && !ensureSignupPolicyAccepted()) return
    const cleanedEmail = validateEmailInput(email)
    if (!cleanedEmail) return
    if (targetPurpose === 'signup') {
      const pwErr = validateStrongPassword(password, 'Password')
      if (pwErr) {
        setError(pwErr)
        return
      }
    }

    try {
      setLoading(true)
      setError(null)
      setInfoMessage(null)

      const res = await fetch(`${getBackendUrl()}/api/auth/email-otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanedEmail, purpose: targetPurpose }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.detail || 'Could not send OTP. Please try again.')
      }

      setEmail(cleanedEmail)
      setOtpPurpose(targetPurpose)
      setOtpStepActive(true)
      setOtpCode('')
      setResendCooldown(30)
      setInfoMessage(data.message || `6-digit verification OTP sent to ${cleanedEmail}.`)
    } catch (err: any) {
      setError(err.message || 'Failed to send verification OTP.')
    } finally {
      setLoading(false)
    }
  }

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const cleanedEmail = validateEmailInput(email)
    if (!cleanedEmail) return
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.')
      return
    }

    try {
      setLoading(true)
      setError(null)
      setInfoMessage(null)

      const res = await fetch(`${getBackendUrl()}/api/auth/email-password/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanedEmail, password }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.detail || 'Sign in failed. Please check your credentials.')
      }

      if (data.requires_otp) {
        setEmail(cleanedEmail)
        setOtpPurpose((data.purpose as OtpPurpose) || 'set_password')
        setOtpStepActive(true)
        setOtpCode('')
        setResendCooldown(30)
        setInfoMessage(
          data.message || `Verification OTP sent to ${cleanedEmail}. Enter it below to verify your email.`
        )
        return
      }

      if (!data.custom_token) {
        throw new Error('Authentication token missing from server response.')
      }

      await loginWithCustomToken(data.custom_token)
      markSignedUp()
      if (onSuccess) onSuccess()
    } catch (err: any) {
      setError(err.message || 'Unable to sign in with email and password.')
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyOtpSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (otpPurpose === 'signup' && !ensureSignupPolicyAccepted()) return
    const cleanedEmail = validateEmailInput(email)
    if (!cleanedEmail) return

    const cleanOtp = otpCode.replace(/\D/g, '').trim()
    if (cleanOtp.length !== 6) {
      setError('Please enter the 6-digit OTP sent to your email.')
      return
    }

    const passwordToSave =
      otpPurpose === 'signup' || otpPurpose === 'set_password'
        ? password
        : otpPurpose === 'reset_password'
        ? newPassword
        : undefined

    if (otpPurpose === 'reset_password') {
      const pwErr = validateStrongPassword(newPassword, 'New Password')
      if (pwErr) {
        setError(pwErr)
        return
      }
      if (newPassword !== confirmNewPassword) {
        setError('New Password and Confirm Password do not match.')
        return
      }
    } else if (passwordToSave !== undefined) {
      const pwErr = validateStrongPassword(passwordToSave, 'Password')
      if (pwErr) {
        setError(pwErr)
        return
      }
    }

    try {
      setLoading(true)
      setError(null)

      const res = await fetch(`${getBackendUrl()}/api/auth/email-otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanedEmail,
          otp_code: cleanOtp,
          ...(passwordToSave ? { password: passwordToSave } : {}),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.detail || 'Invalid or expired OTP.')
      }
      if (!data.custom_token) {
        throw new Error('Authentication token missing after OTP verification.')
      }

      await loginWithCustomToken(data.custom_token)
      markSignedUp()
      if (onSuccess) onSuccess()
    } catch (err: any) {
      setError(err.message || 'OTP verification failed.')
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
              Sign in with your Email &amp; Password, create a new account via Sign Up, or continue with Google.
            </p>
          </div>

          {/* ERROR ALERT */}
          {error && (
            <div className="p-3.5 bg-error-container/20 border border-error/30 text-error rounded-2xl text-xs flex items-start gap-2">
              <span className="material-symbols-outlined text-base shrink-0 mt-0.5">error</span>
              <div className="space-y-1.5 min-w-0">
                <p className="leading-snug">{error}</p>
                {(error.toLowerCase().includes('already exists') ||
                  error.toLowerCase().includes('already registered')) &&
                  authMode === 'signup' && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signin')
                        setError(null)
                      }}
                      className="inline-flex items-center gap-1 font-bold text-primary hover:underline cursor-pointer"
                    >
                      <span>Switch to Sign In</span>
                      <span className="material-symbols-outlined text-xs">arrow_forward</span>
                    </button>
                  )}
                {(error.toLowerCase().includes('no account') ||
                  error.toLowerCase().includes('sign up first')) &&
                  authMode === 'forgot' && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signup')
                        setOtpStepActive(false)
                        setError(null)
                      }}
                      className="inline-flex items-center gap-1 font-bold text-primary hover:underline cursor-pointer"
                    >
                      <span>Create an Account (Sign Up)</span>
                      <span className="material-symbols-outlined text-xs">arrow_forward</span>
                    </button>
                  )}
              </div>
            </div>
          )}

          {/* INFO / OTP SENT ALERT */}
          {infoMessage && (
            <div className="p-3.5 bg-primary/10 border border-primary/25 text-primary rounded-2xl text-xs flex items-center gap-2">
              <span className="material-symbols-outlined text-base shrink-0">mark_email_read</span>
              <span className="leading-snug font-medium">{infoMessage}</span>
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
              {/* GOOGLE LOGIN CARD AT TOP */}
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading}
                data-testid="google-login-card"
                className="w-full py-3.5 sm:py-4 px-4 min-h-[56px] bg-surface border border-outline-variant/80 hover:border-primary/60 text-on-surface rounded-2xl transition-all shadow-sm hover:shadow-md flex items-center justify-between gap-3 cursor-pointer disabled:opacity-50 active:scale-[0.99] group"
              >
                {loading ? (
                  <span className="mx-auto w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <span className="flex items-center gap-3 min-w-0 text-left">
                      <span className="w-9 h-9 rounded-xl bg-white border border-outline-variant/40 flex items-center justify-center shrink-0 shadow-xs">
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
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-on-surface leading-tight">
                          Sign in with Google
                        </span>
                        <span className="block text-[11px] text-on-surface-variant truncate">
                          Instant 1-click access with your Google account
                        </span>
                      </span>
                    </span>
                    <span className="material-symbols-outlined text-lg text-on-surface-variant group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0">
                      arrow_forward
                    </span>
                  </>
                )}
              </button>

              {/* PROMINENT GUEST LOGIN BANNER */}
              <button
                type="button"
                onClick={handleGuestLogin}
                disabled={loading}
                data-testid="continue-as-guest"
                className="w-full py-3 px-4 bg-primary/10 hover:bg-primary/15 border border-primary/30 hover:border-primary/50 rounded-2xl transition-all flex items-center justify-between gap-3 cursor-pointer disabled:opacity-50 active:scale-[0.99] group"
              >
                <span className="flex items-center gap-2.5 min-w-0 text-left">
                  <span className="w-8 h-8 rounded-xl bg-primary text-white flex items-center justify-center shrink-0 shadow-xs">
                    <span className="material-symbols-outlined text-lg">explore</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-primary leading-tight">
                      Log in as Guest
                    </span>
                    <span className="block text-[11px] text-on-surface-variant truncate">
                      Explore Kundli, Dasha &amp; AI readings without signing up
                    </span>
                  </span>
                </span>
                <span className="material-symbols-outlined text-lg text-primary group-hover:translate-x-0.5 transition-transform shrink-0">
                  arrow_forward
                </span>
              </button>

              {/* DIVIDER */}
              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-outline-variant/60" />
                <span className="px-3 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant/70">
                  or continue with email
                </span>
                <div className="flex-grow border-t border-outline-variant/60" />
              </div>

              {/* SIGN IN / SIGN UP / FORGOT PASSWORD */}
              {!otpStepActive ? (
                <div className="space-y-3.5">
                  {/* MODE SWITCHER */}
                  {authMode !== 'forgot' && (
                    <div
                      role="tablist"
                      aria-label="Sign in or sign up"
                      className="grid grid-cols-2 p-1 rounded-2xl bg-surface-variant/50 border border-outline-variant/60"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={authMode === 'signin'}
                        onClick={() => {
                          setAuthMode('signin')
                          setError(null)
                          setInfoMessage(null)
                        }}
                        className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          authMode === 'signin'
                            ? 'bg-surface text-on-surface shadow-sm'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        Sign In
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={authMode === 'signup'}
                        onClick={() => {
                          setAuthMode('signup')
                          setError(null)
                          setInfoMessage(null)
                        }}
                        className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          authMode === 'signup'
                            ? 'bg-surface text-on-surface shadow-sm'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        Sign Up
                      </button>
                    </div>
                  )}

                  {authMode === 'forgot' ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        requestEmailOtp('reset_password')
                      }}
                      className="space-y-3.5 p-3.5 rounded-2xl bg-surface-variant/30 border border-outline-variant/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-on-surface flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-base text-primary">lock_reset</span>
                          Reset Your Password
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('signin')
                            setError(null)
                            setInfoMessage(null)
                          }}
                          className="text-xs font-bold text-primary hover:underline cursor-pointer"
                        >
                          ← Back to Sign In
                        </button>
                      </div>

                      <p className="text-xs text-on-surface-variant leading-relaxed">
                        Enter your registered email address below. We&apos;ll verify your account and send a 6-digit OTP to reset your password.
                      </p>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="forgot-email"
                          className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant"
                        >
                          Registered Email Address
                        </label>
                        <input
                          id="forgot-email"
                          type="email"
                          autoComplete="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3.5 px-5 min-h-[48px] bg-primary hover:bg-primary/90 text-white font-bold text-sm rounded-2xl transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 active:scale-[0.99]"
                      >
                        {loading ? (
                          <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                        ) : (
                          <span className="material-symbols-outlined text-lg">mark_email_unread</span>
                        )}
                        <span>{loading ? 'Checking Account & Sending OTP...' : 'Verify Email & Send OTP'}</span>
                      </button>
                    </form>
                  ) : authMode === 'signin' ? (
                    <form onSubmit={handlePasswordSubmit} className="space-y-3">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="login-email"
                          className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant"
                        >
                          Username (Email)
                        </label>
                        <input
                          id="login-email"
                          type="email"
                          autoComplete="username"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="login-password"
                            className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant"
                          >
                            Password
                          </label>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => {
                              setAuthMode('forgot')
                              setOtpStepActive(false)
                              setOtpCode('')
                              setNewPassword('')
                              setConfirmNewPassword('')
                              setError(null)
                              setInfoMessage(null)
                            }}
                            className="text-[11px] font-semibold text-primary hover:underline cursor-pointer disabled:opacity-50"
                          >
                            Forgot Password?
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            id="login-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            required
                            minLength={6}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter your password"
                            className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                          />
                          <button
                            type="button"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            onClick={() => setShowPassword((prev) => !prev)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-lg">
                              {showPassword ? 'visibility_off' : 'visibility'}
                            </span>
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3.5 px-5 min-h-[48px] bg-primary hover:bg-primary/90 text-white font-bold text-sm rounded-2xl transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 active:scale-[0.99]"
                      >
                        {loading ? (
                          <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                        ) : (
                          <span className="material-symbols-outlined text-lg">login</span>
                        )}
                        <span>{loading ? 'Signing In...' : 'Sign In'}</span>
                      </button>

                      <p className="text-[11px] text-on-surface-variant/80 text-center leading-relaxed">
                        New to JyotishaSutra AI? Switch to{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('signup')
                            setError(null)
                          }}
                          className="text-primary font-bold hover:underline cursor-pointer"
                        >
                          Sign Up
                        </button>{' '}
                        to verify your email via OTP.
                      </p>
                    </form>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        requestEmailOtp('signup')
                      }}
                      className="space-y-3"
                    >
                      <div className="space-y-1.5">
                        <label
                          htmlFor="signup-email"
                          className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant"
                        >
                          Email Address
                        </label>
                        <input
                          id="signup-email"
                          type="email"
                          autoComplete="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="signup-password"
                          className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant"
                        >
                          Create Password
                        </label>
                        <div className="relative">
                          <input
                            id="signup-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            minLength={8}
                            maxLength={16}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="8–16 chars: A-Z, a-z, 0-9 & symbol"
                            className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                          />
                          <button
                            type="button"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            onClick={() => setShowPassword((prev) => !prev)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-lg">
                              {showPassword ? 'visibility_off' : 'visibility'}
                            </span>
                          </button>
                        </div>
                        <PasswordStrengthChecklist password={password} />
                      </div>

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
                            Terms &amp; Conditions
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

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3.5 px-5 min-h-[48px] bg-primary hover:bg-primary/90 text-white font-bold text-sm rounded-2xl transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 active:scale-[0.99]"
                      >
                        {loading ? (
                          <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                        ) : (
                          <span className="material-symbols-outlined text-lg">person_add</span>
                        )}
                        <span>{loading ? 'Sending OTP...' : 'Sign Up & Verify Email'}</span>
                      </button>

                      <p className="text-[11px] text-on-surface-variant/80 text-center leading-relaxed">
                        We&apos;ll send a 6-digit OTP to your entered email to verify and complete your sign up.
                      </p>
                    </form>
                  )}
                </div>
              ) : (
                <form onSubmit={handleVerifyOtpSubmit} className="space-y-3.5 p-3.5 rounded-2xl bg-surface-variant/30 border border-outline-variant/60">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-on-surface-variant truncate">
                      Code sent to <strong className="text-on-surface">{email}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpStepActive(false)
                        setOtpCode('')
                        setError(null)
                        setInfoMessage(null)
                      }}
                      className="text-primary font-bold hover:underline shrink-0 cursor-pointer"
                    >
                      Change Email
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="login-otp-code"
                      className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant"
                    >
                      6-Digit Email OTP
                    </label>
                    <input
                      id="login-otp-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="w-full px-4 py-3 rounded-xl bg-surface border border-outline-variant text-center text-lg font-mono font-bold tracking-[0.45em] text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                    />
                  </div>

                  {otpPurpose === 'reset_password' && (
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="login-new-password"
                          className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant"
                        >
                          New Password
                        </label>
                        <div className="relative">
                          <input
                            id="login-new-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            minLength={8}
                            maxLength={16}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="8–16 chars: A-Z, a-z, 0-9 & symbol"
                            className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                          />
                          <button
                            type="button"
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            onClick={() => setShowPassword((prev) => !prev)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-lg">
                              {showPassword ? 'visibility_off' : 'visibility'}
                            </span>
                          </button>
                        </div>
                        <PasswordStrengthChecklist password={newPassword} />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="login-confirm-password"
                          className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant"
                        >
                          Confirm New Password
                        </label>
                        <input
                          id="login-confirm-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          minLength={8}
                          maxLength={16}
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          placeholder="Re-enter your new password"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <span className="text-on-surface-variant">Didn&apos;t receive it?</span>
                    <button
                      type="button"
                      disabled={loading || resendCooldown > 0}
                      onClick={() => requestEmailOtp(otpPurpose)}
                      className="font-bold text-primary hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
                    >
                      {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 px-5 min-h-[48px] bg-primary hover:bg-primary/90 text-white font-bold text-sm rounded-2xl transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 active:scale-[0.99]"
                  >
                    {loading ? (
                      <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    ) : (
                      <span className="material-symbols-outlined text-lg">verified_user</span>
                    )}
                    <span>
                      {loading
                        ? 'Verifying...'
                        : otpPurpose === 'signup'
                        ? 'Verify OTP & Complete Sign Up'
                        : otpPurpose === 'reset_password'
                        ? 'Verify OTP & Reset Password'
                        : 'Verify OTP & Sign In'}
                    </span>
                  </button>
                </form>
              )}

              <div className="text-center text-[11px] text-on-surface-variant/70 pt-1">
                🔒 Sign in with Google, Email, or log in as a Guest above
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

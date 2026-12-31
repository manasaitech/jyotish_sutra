import { useState, useEffect, useRef } from 'react'
import { BrowserRouter, Routes, Route, useNavigate, useLocation, Link, Navigate } from 'react-router-dom'
import ChatPage from './pages/ChatPage'
import LoginPage from './pages/LoginPage'
import LandingPage from './pages/LandingPage'
import { getBrandLogoSrc, isAdminEmail, isBentoDesign } from './designs/registry'
import PricingPage from './pages/PricingPage'
import KnowYour2027Page from './pages/KnowYour2027Page'
import ContactPage from './pages/ContactPage'
import PrivacyPage from './pages/PrivacyPage'
import TermsPage from './pages/TermsPage'
import { AuthProvider, useAuth } from './context/AuthContext'
import { DesignProvider, useDesign } from './context/DesignContext'
import RedeemPage from './pages/RedeemPage'
import AdminCampaignsPage from './pages/AdminCampaignsPage'
import RedeemMonitorDemoPage from './pages/RedeemMonitorDemoPage'
import BlogsPage from './pages/BlogsPage'
import BlogArticlePage from './pages/BlogArticlePage'
import FeedbackWidget from './components/feedback/FeedbackWidget'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000'
    : 'https://jyotishasutrabackend.onrender.com')

import AstroLoader from './components/layout/AstroLoader'
import NotFoundPage from './pages/NotFoundPage'

// ─────────────────────────────────────────────
// Auth guard — requires real login except when allowPublicOverview is enabled for Free Kundli /dashboard
// ─────────────────────────────────────────────
function ProtectedRoute({
  children,
  allowPublicOverview = false,
}: {
  children: React.ReactNode
  allowPublicOverview?: boolean
}) {
  const { user, loading } = useAuth()
  const { designReady } = useDesign()
  const location = useLocation()

  if (loading || !designReady) {
    return <AstroLoader message="Connecting to JyotishaSutra AI..." />
  }

  const normalizedPath = location.pathname.replace(/\/+$/, '') || '/'
  const isOverviewPath =
    allowPublicOverview &&
    (normalizedPath === '/dashboard' || normalizedPath === '/dashboard/overview')

  if (!user && !isOverviewPath) {
    const redirectUrl = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?redirect=${redirectUrl}`} replace />
  }
  return <>{children}</>
}

// ─────────────────────────────────────────────
import Footer from './components/layout/Footer'
import ExpertConsultationModal from './components/expert/ExpertConsultationModal'
import WebinarBannerStrip from './components/layout/WebinarBannerStrip'

// ─────────────────────────────────────────────
// Persistent public layout — shared header + footer
// ─────────────────────────────────────────────
function PublicLayout({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, enterGuestMode, logout } = useAuth()
  const { activeDesign } = useDesign()
  const [isExpertModalOpen, setIsExpertModalOpen] = useState(false)
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false)
  const [activeHomeSection, setActiveHomeSection] = useState<'home' | 'features' | 'testimonials'>('home')
  const [isNavScrolled, setIsNavScrolled] = useState(false)
  const moreMenuRef = useRef<HTMLDivElement>(null)
  const isDesign2 = isBentoDesign(activeDesign)

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 8
      setIsNavScrolled((prev) => (prev === next ? prev : next))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Scroll to top whenever the route changes and close More menu
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    setIsMoreMenuOpen(false)
    if (location.pathname !== '/') {
      setActiveHomeSection('home')
    }
  }, [location.pathname])

  // Close More dropdown on outside click or Escape
  useEffect(() => {
    if (!isMoreMenuOpen) return
    const handlePointerDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreMenuOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMoreMenuOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMoreMenuOpen])

  const scrollToHomeSection = (sectionId: 'features' | 'testimonials') => {
    setActiveHomeSection(sectionId)
    setIsMoreMenuOpen(false)
    if (location.pathname !== '/') {
      navigate('/')
      setTimeout(
        () => document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' }),
        120
      )
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' })
    }
  }

  const navLink = (label: string, to: string) => (
    <Link
      to={to}
      className={`font-semibold hover:text-primary transition-colors text-[10px] xl:text-xs tracking-[0.12em] xl:tracking-[0.15em] uppercase ${
        location.pathname === to ? 'text-primary font-bold' : 'text-on-surface-variant'
      }`}
    >
      {label}
    </Link>
  )

  const handleSignIn = () => navigate('/login')
  const handleGoDashboard = () => navigate('/dashboard')
  const handleSignOut = async () => {
    try {
      await logout()
      navigate('/')
    } catch (err) {
      console.error('Logout error:', err)
    }
  }

  return (
    <div
      className={`min-h-screen font-sans text-on-background selection:bg-primary-fixed selection:text-primary ${
        isDesign2 ? 'overflow-x-clip' : 'overflow-x-hidden'
      } flex flex-col`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 2px 2px, rgba(137, 115, 101, 0.05) 1px, transparent 0)',
        backgroundSize: '24px 24px',
        backgroundColor: 'var(--color-background)',
      }}
    >
      {/* ══════════════ LIVE WEBINAR BANNER STRIP ══════════════ */}
      <WebinarBannerStrip />

      {/* ══════════════ TOP NAVIGATION BAR ══════════════ */}
      <nav
        data-scrolled={isNavScrolled}
        className={
          isDesign2
            ? 'd2-public-nav sticky top-0 w-full z-50 border-b'
            : 'sticky top-0 w-full z-50 backdrop-blur-md border-b border-outline-variant/60 bg-background/90'
        }
      >
        <div
          className={`flex justify-between items-center px-2.5 sm:px-6 ${
            isDesign2 ? 'md:px-6 xl:px-10 gap-2 lg:gap-4 py-2 sm:py-2.5' : 'md:px-10 py-2.5 sm:py-3.5'
          } max-w-7xl mx-auto`}
        >

          {/* Logo */}
          <Link
            to={user ? '/dashboard' : '/'}
            onClick={() => setActiveHomeSection('home')}
            className={`flex items-center gap-2 font-display text-base sm:text-xl ${
              isDesign2 ? 'xl:text-2xl' : 'md:text-2xl'
            } text-primary font-bold italic tracking-tight cursor-pointer no-underline whitespace-nowrap shrink-0 mr-1 sm:mr-0`}
          >
            <img
              src={getBrandLogoSrc(activeDesign)}
              alt="JyotishaSutra AI Logo"
              className={`${
                isDesign2 ? 'w-9 h-9 sm:w-10 sm:h-10' : 'w-7 h-7 sm:w-8 sm:h-8'
              } object-contain rounded-xl shrink-0 animate-fade-in`}
            />
            <span>JyotishaSutra AI</span>
          </Link>

          {/* Desktop links */}
          {isDesign2 ? (
            <div
              className="hidden lg:flex items-center gap-0.5 rounded-full border border-outline-variant bg-surface/95 p-1 shadow-xs shrink-0 relative"
              aria-label="Primary Navigation"
            >
              <Link
                to="/"
                onClick={() => {
                  setActiveHomeSection('home')
                  setIsMoreMenuOpen(false)
                  if (location.pathname === '/') {
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }
                }}
                className={`px-3.5 xl:px-4 py-1.5 rounded-full text-[13px] xl:text-sm whitespace-nowrap transition-all no-underline ${
                  location.pathname === '/' && activeHomeSection === 'home'
                    ? 'bg-primary text-white font-semibold shadow-xs'
                    : 'text-on-surface-variant hover:text-primary font-medium'
                }`}
              >
                Home
              </Link>

              <button
                type="button"
                onClick={() => scrollToHomeSection('features')}
                className={`px-3 xl:px-4 py-1.5 rounded-full text-[13px] xl:text-sm whitespace-nowrap transition-all cursor-pointer ${
                  location.pathname === '/' && activeHomeSection === 'features'
                    ? 'bg-primary text-white font-semibold shadow-xs'
                    : 'text-on-surface-variant hover:text-primary font-medium'
                }`}
              >
                Features
              </button>

              <button
                type="button"
                onClick={() => scrollToHomeSection('testimonials')}
                className={`px-3 xl:px-4 py-1.5 rounded-full text-[13px] xl:text-sm whitespace-nowrap transition-all cursor-pointer ${
                  location.pathname === '/' && activeHomeSection === 'testimonials'
                    ? 'bg-primary text-white font-semibold shadow-xs'
                    : 'text-on-surface-variant hover:text-primary font-medium'
                }`}
              >
                Testimonials
              </button>

              <div className="relative" ref={moreMenuRef}>
                {(() => {
                  const isMoreRoute =
                    location.pathname === '/2027' ||
                    location.pathname === '/pricing' ||
                    location.pathname === '/contact' ||
                    location.pathname.startsWith('/blogs')
                  return (
                    <button
                      type="button"
                      onClick={() => setIsMoreMenuOpen((prev) => !prev)}
                      aria-expanded={isMoreMenuOpen}
                      aria-haspopup="menu"
                      className={`inline-flex items-center gap-1 px-3 xl:px-4 py-1.5 rounded-full text-[13px] xl:text-sm whitespace-nowrap transition-all cursor-pointer ${
                        isMoreRoute
                          ? 'bg-primary text-white font-semibold shadow-xs'
                          : 'text-on-surface-variant hover:text-primary font-medium'
                      }`}
                    >
                      <span>More</span>
                      <span
                        className={`material-symbols-outlined text-[16px] leading-none transition-transform ${
                          isMoreMenuOpen ? 'rotate-180' : ''
                        }`}
                      >
                        expand_more
                      </span>
                    </button>
                  )
                })()}

                {isMoreMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-2 w-48 rounded-2xl border border-outline-variant bg-surface p-1.5 shadow-lg z-50 flex flex-col gap-0.5"
                  >
                    {[
                      { label: '2027 Horoscope', to: '/2027', active: location.pathname === '/2027' },
                      { label: 'Pricing', to: '/pricing', active: location.pathname === '/pricing' },
                      { label: 'Contact', to: '/contact', active: location.pathname === '/contact' },
                      { label: 'Blog', to: '/blogs', active: location.pathname.startsWith('/blogs') },
                    ].map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        role="menuitem"
                        onClick={() => setIsMoreMenuOpen(false)}
                        className={`px-3.5 py-2 rounded-xl text-sm whitespace-nowrap transition-colors no-underline ${
                          item.active
                            ? 'bg-primary-fixed/60 text-primary font-semibold'
                            : 'text-on-surface-variant hover:bg-surface-variant hover:text-primary font-medium'
                        }`}
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="hidden lg:flex items-center gap-3 xl:gap-6 shrink-0">
              {navLink('Home', '/')}
              <a
                href="#features"
                onClick={(e) => {
                  if (location.pathname !== '/') {
                    e.preventDefault()
                    navigate('/')
                    setTimeout(
                      () => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }),
                      100
                    )
                  }
                }}
                className="text-on-surface-variant font-semibold hover:text-primary transition-colors text-[11px] xl:text-xs tracking-[0.12em] xl:tracking-[0.15em] uppercase"
              >
                Features
              </a>
              <a
                href="#testimonials"
                onClick={(e) => {
                  if (location.pathname !== '/') {
                    e.preventDefault()
                    navigate('/')
                    setTimeout(
                      () => document.getElementById('testimonials')?.scrollIntoView({ behavior: 'smooth' }),
                      100
                    )
                  }
                }}
                className="text-on-surface-variant font-semibold hover:text-primary transition-colors text-[11px] xl:text-xs tracking-[0.12em] xl:tracking-[0.15em] uppercase"
              >
                Testimonials
              </a>
              {navLink('2027 Report', '/2027')}
              {navLink('Pricing', '/pricing')}
              {navLink('Contact', '/contact')}
              {navLink('Blog', '/blogs')}
            </div>
          )}

          {/* CTA buttons */}
          <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
            {/* Talk to Expert Button */}
            <button
              onClick={() => setIsExpertModalOpen(true)}
              className={`flex items-center justify-center gap-1 px-2.5 lg:px-3 xl:px-3.5 py-1.5 lg:py-2 ${
                isDesign2
                  ? 'rounded-full bg-[var(--d2-accent)] hover:opacity-95 text-[var(--d2-text-main)] border border-[var(--d2-accent-border)]'
                  : 'rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 border border-amber-300'
              } font-extrabold text-[11px] lg:text-xs tracking-wider uppercase shadow-md transition-all cursor-pointer shrink-0`}
              title="Talk to Expert"
            >
              <span className="material-symbols-outlined text-sm sm:text-base" style={{ fontVariationSettings: "'FILL' 1" }}>
                support_agent
              </span>
              <span className={isDesign2 ? 'hidden sm:inline lg:hidden xl:inline' : 'hidden sm:inline'}>Talk to Expert</span>
              {isDesign2 && <span className="hidden lg:inline xl:hidden">Expert</span>}
            </button>

            {user ? (
              <>
                {isAdminEmail(user.email) && (
                  <button
                    onClick={() => navigate('/admin/campaigns')}
                    className={`${
                      isDesign2
                        ? 'text-primary border border-primary/40 hover:bg-primary/10 rounded-full'
                        : 'text-amber-600 border border-amber-500/40 hover:bg-amber-500/10 rounded-xl'
                    } px-2.5 lg:px-4 py-1.5 lg:py-2.5 text-[11px] lg:text-xs font-extrabold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5`}
                  >
                    <span className="material-symbols-outlined text-sm sm:text-base">settings_suggest</span>
                    <span>Admin</span>
                  </button>
                )}
                <button
                  onClick={handleGoDashboard}
                  className={`bg-primary text-white px-2.5 lg:px-4 py-1.5 lg:py-2.5 text-[11px] lg:text-xs font-semibold tracking-wider uppercase hover:bg-primary-container transition-all cursor-pointer shadow-md flex items-center gap-1.5 ${
                    isDesign2 ? 'rounded-full' : 'rounded-xl'
                  } whitespace-nowrap`}
                >
                  <span className="material-symbols-outlined text-sm sm:text-base hidden xs:inline">dashboard</span>
                  <span>Dashboard</span>
                </button>
                <button
                  onClick={handleSignOut}
                  className={`text-on-surface-variant hover:text-rose-600 border border-outline-variant hover:border-rose-300 px-2 lg:px-3 py-1.5 lg:py-2.5 text-[11px] lg:text-xs font-medium tracking-wider uppercase transition-all cursor-pointer bg-transparent ${
                    isDesign2 ? 'rounded-full' : 'rounded-xl'
                  } whitespace-nowrap`}
                  title="Sign Out"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    enterGuestMode()
                    navigate('/dashboard')
                  }}
                  className={`text-on-surface-variant hover:text-primary border border-outline-variant hover:border-primary/40 px-2 sm:px-3 lg:px-3.5 py-1.5 lg:py-2.5 text-[10px] sm:text-[11px] lg:text-xs font-semibold tracking-wider uppercase transition-all cursor-pointer bg-transparent ${
                    isDesign2 ? 'rounded-full' : 'rounded-xl'
                  } whitespace-nowrap inline-flex items-center gap-1`}
                  title="Generate your Free Kundli without creating an account"
                >
                  <span>Free Kundli</span>
                </button>
                <button
                  onClick={handleSignIn}
                  className={`text-primary border border-primary/45 hover:bg-primary-fixed/30 px-2.5 lg:px-4 py-1.5 lg:py-2.5 text-[11px] lg:text-xs font-semibold tracking-wider uppercase transition-all cursor-pointer bg-transparent ${
                    isDesign2 ? 'rounded-full' : 'rounded-xl'
                  } whitespace-nowrap`}
                >
                  Sign In
                </button>
                <button
                  onClick={handleSignIn}
                  className={`bg-primary text-white px-3 lg:px-5 py-1.5 lg:py-2.5 text-[11px] lg:text-xs font-semibold tracking-wider uppercase hover:bg-primary-container transition-all cursor-pointer shadow-md ${
                    isDesign2 ? 'rounded-full' : 'rounded-xl'
                  } whitespace-nowrap`}
                  style={{ boxShadow: '2px 2px 0px rgba(137, 115, 101, 0.1)' }}
                >
                  Get Started
                </button>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Expert Consultation Modal */}
      <ExpertConsultationModal
        isOpen={isExpertModalOpen}
        onClose={() => setIsExpertModalOpen(false)}
      />

      {/* ══════════════ PAGE CONTENT ══════════════ */}
      <main className="flex-grow">{children}</main>

      {/* ══════════════ FOOTER ══════════════ */}
      <Footer />
    </div>
  )
}

// ─────────────────────────────────────────────
// Main app router
// ─────────────────────────────────────────────
function AppRoutes() {
  const { user, loading, enterGuestMode } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  // After login, if on /login page, redirect to /dashboard or custom redirect
  useEffect(() => {
    if (!loading && user && location.pathname === '/login') {
      const searchParams = new URLSearchParams(location.search)
      const redirect = searchParams.get('redirect') || '/dashboard'
      navigate(redirect, { replace: true })
    }
  }, [user, loading, location.pathname, navigate, location.search])

  // Auth loading spinner for /dashboard and /login
  if (loading && (location.pathname.startsWith('/dashboard') || location.pathname === '/login')) {
    return <AstroLoader message="Connecting to JyotishaSutra AI..." />
  }

  return (
    <>
      <Routes>
      {/* Free Kundli generation & overview without login; other tabs require login */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute allowPublicOverview>
            <ChatPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/:tab"
        element={
          <ProtectedRoute allowPublicOverview>
            <ChatPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/free-kundli"
        element={<Navigate to="/dashboard" replace />}
      />
      {/* Redirect /app to /dashboard */}
      <Route
        path="/app"
        element={<Navigate to="/dashboard" replace />}
      />

      {/* Login page — standalone, no public layout */}
      <Route
        path="/login"
        element={
          <LoginPage
            onClose={() => navigate('/')}
            onSuccess={() => {
              const searchParams = new URLSearchParams(location.search)
              const redirect = searchParams.get('redirect') || '/dashboard'
              navigate(redirect, { replace: true })
            }}
          />
        }
      />

      {/* Campaign Access & Administration */}
      <Route path="/redeem/:token" element={<RedeemPage />} />
      <Route path="/qnhr9152" element={<RedeemMonitorDemoPage />} />
      <Route
        path="/admin/campaigns"
        element={
          <ProtectedRoute>
            <AdminCampaignsPage />
          </ProtectedRoute>
        }
      />

      {/* Public pages — all share the PublicLayout (nav + footer) */}
      <Route
        path="/"
        element={
          <PublicLayout>
            <LandingPage
              onGetStarted={() => {
                enterGuestMode()
                navigate('/dashboard')
              }}
            />
          </PublicLayout>
        }
      />
      <Route
        path="/2027"
        element={
          <PublicLayout>
            <KnowYour2027Page />
          </PublicLayout>
        }
      />
      <Route
        path="/know-your-2027"
        element={<KnowYour2027Page standalone />}
      />
      <Route
        path="/pricing"
        element={
          <PublicLayout>
            <PricingPage
              onNavigateBack={() => navigate('/')}
              onSignIn={() => navigate('/login?redirect=/pricing')}
            />
          </PublicLayout>
        }
      />
      <Route
        path="/contact"
        element={
          <PublicLayout>
            <ContactPage onNavigateBack={() => navigate('/')} apiBaseUrl={API_BASE_URL} />
          </PublicLayout>
        }
      />
      <Route
        path="/privacy"
        element={
          <PublicLayout>
            <PrivacyPage onNavigateBack={() => navigate('/')} />
          </PublicLayout>
        }
      />
      <Route
        path="/terms"
        element={
          <PublicLayout>
            <TermsPage onNavigateBack={() => navigate('/')} />
          </PublicLayout>
        }
      />
      <Route
        path="/blogs"
        element={
          <PublicLayout>
            <BlogsPage onNavigateBack={() => navigate('/')} />
          </PublicLayout>
        }
      />
      <Route
        path="/blogs/:slug"
        element={
          <PublicLayout>
            <BlogArticlePage onNavigateBack={() => navigate('/blogs')} />
          </PublicLayout>
        }
      />

      {/* Catch-all: show beautiful cosmic Not Found page */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    <FeedbackWidget />
    </>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <DesignProvider>
          <AppRoutes />
        </DesignProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App

import { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, useNavigate, useLocation, Link, Navigate } from 'react-router-dom'
import ChatPage from './pages/ChatPage'
import LoginPage from './pages/LoginPage'
import LandingPage from './pages/LandingPage'
import PricingPage from './pages/PricingPage'
import ContactPage from './pages/ContactPage'
import PrivacyPage from './pages/PrivacyPage'
import TermsPage from './pages/TermsPage'
import { AuthProvider, useAuth } from './context/AuthContext'
import RedeemPage from './pages/RedeemPage'
import AdminCampaignsPage from './pages/AdminCampaignsPage'
import RedeemMonitorDemoPage from './pages/RedeemMonitorDemoPage'
import BlogsPage from './pages/BlogsPage'
import BlogArticlePage from './pages/BlogArticlePage'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000'
    : 'https://kundli-gpt-clone-back.onrender.com')

import AstroLoader from './components/layout/AstroLoader'
import NotFoundPage from './pages/NotFoundPage'

// ─────────────────────────────────────────────
// Auth guard — redirects unauthenticated users to /login
// ─────────────────────────────────────────────
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return <AstroLoader message="Connecting to JyotishaSutra AI..." />
  }

  if (!user) {
    const redirectUrl = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?redirect=${redirectUrl}`} replace />
  }
  return <>{children}</>
}

// ─────────────────────────────────────────────
import Footer from './components/layout/Footer'
import ExpertConsultationModal from './components/expert/ExpertConsultationModal'
import WebinarRegistrationModal from './components/layout/WebinarRegistrationModal'

// ─────────────────────────────────────────────
// Persistent public layout — shared header + footer
// ─────────────────────────────────────────────
function PublicLayout({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, logout } = useAuth()
  const [isExpertModalOpen, setIsExpertModalOpen] = useState(false)
  const [isWebinarModalOpen, setIsWebinarModalOpen] = useState(false)

  // Scroll to top whenever the route changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [location.pathname])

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
      className="min-h-screen font-sans text-on-background selection:bg-primary-fixed selection:text-primary overflow-x-hidden flex flex-col"
      style={{
        backgroundImage:
          'radial-gradient(circle at 2px 2px, rgba(137, 115, 101, 0.05) 1px, transparent 0)',
        backgroundSize: '24px 24px',
        backgroundColor: 'var(--color-background)',
      }}
    >
      {/* ══════════════ LIVE WEBINAR BANNER STRIP ══════════════ */}
      <div className="bg-[#2D1B10] text-white border-b border-[#3C2518] py-1.5 sm:py-2 px-3 sm:px-6 md:px-10 flex flex-row justify-between items-center select-none shrink-0 gap-4">
        
        {/* Left side / Live pulsing text */}
        <div className="flex items-center gap-2 text-[10px] sm:text-xs">
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <span className="font-semibold text-white/95 truncate">
            Attend live webinar: <span className="text-amber-400 font-bold">Vedic Astrology Masterclass</span> next Sunday!
          </span>
          <button 
            onClick={() => setIsWebinarModalOpen(true)}
            className="ml-1 sm:ml-2 font-display text-[9px] sm:text-[10px] uppercase font-bold tracking-widest text-amber-300 hover:text-amber-400 cursor-pointer underline underline-offset-2 transition-colors shrink-0"
          >
            Join
          </button>
        </div>

        {/* Right side / Webinar Pass Pill + Community Social Icons */}
        <div className="flex items-center gap-3 sm:gap-6 shrink-0">
          <button
            onClick={() => setIsWebinarModalOpen(true)}
            className="bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-extrabold text-[9px] sm:text-[10px] tracking-wider uppercase px-2.5 py-0.5 sm:py-1 rounded-full border border-amber-400/25 transition-all cursor-pointer shadow-sm flex items-center gap-1 shrink-0"
          >
            <span className="material-symbols-outlined text-[10px] sm:text-[11px] font-extrabold" style={{ fontVariationSettings: "'FILL' 1" }}>
              confirmation_number
            </span>
            Webinar Pass
          </button>
          
          <div className="hidden sm:flex items-center gap-2.5 text-[10px] text-white/60">
            <span>Join Community:</span>
            <div className="flex items-center gap-2 text-white/70">
              <a href="https://facebook.com" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M9 8h-3v4h3v12h5v-12h3.642l.358-4h-4v-1.667c0-.955.192-1.333 1.115-1.333h2.885v-5h-3.808c-3.596 0-5.192 1.583-5.192 4.615v3.385z"/>
                </svg>
              </a>
              <a href="https://youtube.com" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M23.498 6.163a3.003 3.003 0 0 0-2.11-2.11C19.522 3.52 12 3.52 12 3.52s-7.522 0-9.388.533a3.003 3.003 0 0 0-2.11 2.11C0 8.028 0 12 0 12s0 3.972.502 5.837a3.003 3.003 0 0 0 2.11 2.11C4.478 20.48 12 20.48 12 20.48s7.522 0 9.388-.533a3.003 3.003 0 0 0 2.11-2.11C24 15.972 24 12 24 12s0-3.972-.502-5.837zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                </svg>
              </a>
              <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.051.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z"/>
                </svg>
              </a>
              <a href="https://twitter.com" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
              </a>
              <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
                </svg>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* ══════════════ TOP NAVIGATION BAR ══════════════ */}
      <nav className="sticky top-0 w-full z-50 backdrop-blur-md border-b border-outline-variant/60 bg-background/90">
        <div className="flex justify-between items-center px-2.5 sm:px-6 md:px-10 py-2.5 sm:py-3.5 max-w-7xl mx-auto">

          {/* Logo */}
          <Link
            to={user ? '/dashboard' : '/'}
            className="flex items-center gap-2 font-display text-base sm:text-xl md:text-2xl text-primary font-bold italic tracking-tight cursor-pointer no-underline whitespace-nowrap shrink-0 mr-1 sm:mr-0"
          >
            <img src="/logo.png" alt="JyotishaSutra AI Logo" className="w-7 h-7 sm:w-8 sm:h-8 object-contain rounded-xl shrink-0 animate-fade-in" />
            <span>JyotishaSutra AI</span>
          </Link>

          {/* Desktop links */}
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
            {navLink('Pricing', '/pricing')}
            {navLink('Contact', '/contact')}
            {navLink('Blog', '/blogs')}
          </div>

          {/* CTA buttons */}
          <div className="flex items-center gap-1.5 lg:gap-2.5 shrink-0">
            {/* Talk to Expert Button */}
            <button
              onClick={() => setIsExpertModalOpen(true)}
              className="flex items-center justify-center gap-1 px-2.5 lg:px-3.5 py-1.5 lg:py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-[11px] lg:text-xs tracking-wider uppercase shadow-md transition-all cursor-pointer border border-amber-300 shrink-0"
              title="Talk to Expert"
            >
              <span className="material-symbols-outlined text-sm sm:text-base" style={{ fontVariationSettings: "'FILL' 1" }}>
                support_agent
              </span>
              <span className="hidden sm:inline">Talk to Expert</span>
            </button>

            {user ? (
              <>
                {user.email === 'anmol dixit091@gmail.com' && (
                  <button
                    onClick={() => navigate('/admin/campaigns')}
                    className="text-amber-600 border border-amber-500/40 hover:bg-amber-500/10 px-2.5 lg:px-4 py-1.5 lg:py-2.5 text-[11px] lg:text-xs font-extrabold tracking-wider uppercase transition-all cursor-pointer rounded-xl whitespace-nowrap flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-sm sm:text-base">settings_suggest</span>
                    <span>Admin</span>
                  </button>
                )}
                <button
                  onClick={handleGoDashboard}
                  className="bg-primary text-white px-2.5 lg:px-4 py-1.5 lg:py-2.5 text-[11px] lg:text-xs font-semibold tracking-wider uppercase hover:bg-primary-container transition-all cursor-pointer shadow-md flex items-center gap-1.5 rounded-xl whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-sm sm:text-base hidden xs:inline">dashboard</span>
                  <span>Dashboard</span>
                </button>
                <button
                  onClick={handleSignOut}
                  className="text-on-surface-variant hover:text-rose-600 border border-outline-variant hover:border-rose-300 px-2 lg:px-3 py-1.5 lg:py-2.5 text-[11px] lg:text-xs font-medium tracking-wider uppercase transition-all cursor-pointer bg-transparent rounded-xl whitespace-nowrap"
                  title="Sign Out"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={handleSignIn}
                  className="text-primary border border-primary/45 hover:bg-primary-fixed/30 px-2.5 lg:px-4 py-1.5 lg:py-2.5 text-[11px] lg:text-xs font-semibold tracking-wider uppercase transition-all cursor-pointer bg-transparent rounded-xl whitespace-nowrap"
                >
                  Sign In
                </button>
                <button
                  onClick={handleSignIn}
                  className="bg-primary text-white px-3 lg:px-5 py-1.5 lg:py-2.5 text-[11px] lg:text-xs font-semibold tracking-wider uppercase hover:bg-primary-container transition-all cursor-pointer shadow-md rounded-xl whitespace-nowrap"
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

      {/* Webinar Registration Modal */}
      <WebinarRegistrationModal
        isOpen={isWebinarModalOpen}
        onClose={() => setIsWebinarModalOpen(false)}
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
  const { user, loading } = useAuth()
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
    <Routes>
      {/* Authenticated dashboard — no public layout */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <ChatPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/:tab"
        element={
          <ProtectedRoute>
            <ChatPage />
          </ProtectedRoute>
        }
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
            <LandingPage onGetStarted={() => navigate('/login')} />
          </PublicLayout>
        }
      />
      <Route
        path="/pricing"
        element={
          <PublicLayout>
            <PricingPage onNavigateBack={() => navigate('/')} />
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
  )
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App

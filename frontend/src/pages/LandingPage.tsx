import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import HeroKundliChart from '../components/landing/HeroKundliChart'
import GocharaOrbits from '../components/landing/GocharaOrbits'
import usePageSEO from '../hooks/usePageSEO'
import { useDesign } from '../context/DesignContext'
import { useAuth } from '../context/AuthContext'

interface LandingPageProps {
  onGetStarted: () => void
}

export default function LandingPage({ onGetStarted }: LandingPageProps) {
  usePageSEO()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { activeDesign } = useDesign()
  const [activeIndex, setActiveIndex] = useState(0)

  const testimonials = [
    {
      quote: "JyotishaSutra AI didn't just give me predictions; it gave me clarity on my purpose. It was like speaking to a guide who knew my soul's map before I even asked the first question.",
      name: "Ananya Sharma",
      role: "Creative Director & Yoga Practitioner",
      initial: "A"
    },
    {
      quote: "The marriage transit calculations were incredibly precise. Shivom's marriage timeline analysis helped clarify astrological timings, smoothing out paths toward a harmonious union.",
      name: "Shivom Gupta",
      role: "Marriage Compatibility & Relationship Seeker",
      initial: "S"
    },
    {
      quote: "My health evaluation mapped element distributions to absolute perfection. Through simple daily remedies, I synchronized my biological rhythm back with natural alignment.",
      name: "Manish Sharma",
      role: "Ayurvedic Lifestyle & Health Seeker",
      initial: "M"
    },
    {
      quote: "The professional career dashboard pinpointed the exact transition period of my Dasha. With this clarity, I moved dynamically into my calling as a founder without hesitation.",
      name: "Anmol Dixit",
      role: "Tech Entrepreneur & Career Seeker",
      initial: "A"
    }
  ]

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % testimonials.length)
    }, 8000)
    return () => clearInterval(timer)
  }, [testimonials.length])

  return (
    <>
      {/* Decorative Motifs */}
      <div className="fixed top-20 left-10 w-64 h-64 opacity-[0.08] pointer-events-none hidden md:block">
        <svg className="text-primary" fill="none" stroke="currentColor" viewBox="0 0 100 100">
          <path d="M50 10 C 60 40, 90 50, 50 90 C 10 50, 40 40, 50 10" strokeWidth="0.5" />
          <circle cx="50" cy="50" r="5" strokeWidth="0.5" />
        </svg>
      </div>
      <div className="fixed bottom-20 right-10 w-96 h-96 opacity-[0.08] pointer-events-none rotate-180 hidden md:block">
        <svg className="text-primary" fill="none" stroke="currentColor" viewBox="0 0 100 100">
          <path d="M50 0 L 100 50 L 50 100 L 0 50 Z" strokeWidth="0.2" />
          <path d="M25 25 L 75 75 M 75 25 L 25 75" strokeWidth="0.2" />
        </svg>
      </div>

      <main className="pt-2 sm:pt-4 relative">
        {/* ═══════════════════════════════════════════════ */}
        {/* HERO SECTION                                    */}
        {/* ═══════════════════════════════════════════════ */}
        <section className="relative min-h-[60vh] sm:min-h-[calc(100vh-140px)] flex items-center py-4 sm:py-6 px-4 sm:px-6 md:px-10 max-w-7xl mx-auto">
          <div className="grid md:grid-cols-2 gap-8 md:gap-12 items-center relative z-10 w-full">
            <div className="flex flex-col gap-3 sm:gap-3.5">
              {/* Badge */}
              <div className="inline-flex items-center gap-2 px-3 py-1 border border-outline-variant bg-surface/50 w-fit"
                style={{ boxShadow: '2px 2px 0px rgba(137, 115, 101, 0.1)' }}
              >
                <span className="material-symbols-outlined text-primary text-base">palette</span>
                <span className="text-[10px] sm:text-xs uppercase tracking-[0.15em] font-extrabold text-on-surface">
                  Handcrafted Vedic Intelligence
                </span>
              </div>

              {/* Title */}
              <h1 className="font-display text-3xl sm:text-5xl lg:text-[54px] leading-[1.08] text-on-background italic font-bold">
                Ancient Wisdom, <br />
                <span
                  className="not-italic font-extrabold uppercase tracking-tighter"
                  style={{
                    background:
                      'linear-gradient(90deg, var(--color-primary) 0%, var(--color-primary-container) 50%, var(--color-primary) 100%)',
                    backgroundSize: '200% auto',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    animation: 'shimmer 6s linear infinite',
                  }}
                >
                  Reimagined
                </span>{' '}
                <br />
                for the Modern Soul.
              </h1>

              {/* Subtitle */}
              <p className="text-sm sm:text-base md:text-lg text-on-surface-variant max-w-lg leading-relaxed font-light">
                Experience the wisdom of Vedic Astrology and Ayurvedic medicine, curated through an artisanal neural lens for holistic healing and remedies.
              </p>

              {/* CTA Buttons & 2027 Pass Highlight */}
              <div className="space-y-2.5 pt-0.5 w-full">
                <div className="flex flex-wrap items-center gap-3 w-full">
                  <button
                    onClick={onGetStarted}
                    className="bg-primary text-white px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-[13px] tracking-[0.06em] uppercase hover:bg-primary-container transition-all inline-flex items-center justify-center gap-2 cursor-pointer font-semibold rounded-xl sm:rounded-none whitespace-nowrap"
                    style={{ boxShadow: 'var(--shadow-primary-soft, 0 10px 40px -10px rgba(230, 126, 34, 0.15))' }}
                  >
                    <span>Generate Your Free Kundli</span>
                    <span className="material-symbols-outlined text-base shrink-0">auto_awesome</span>
                  </button>
                  <button
                    onClick={() => {
                      if (user) {
                        navigate('/dashboard')
                      } else {
                        navigate('/login')
                      }
                    }}
                    className="bg-surface/80 border border-outline-variant text-on-background px-4 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-[13px] tracking-[0.06em] uppercase hover:border-primary/60 hover:bg-primary-fixed/25 transition-all inline-flex items-center justify-center gap-2 cursor-pointer font-semibold rounded-xl sm:rounded-none whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-base text-primary shrink-0">
                      {user ? 'dashboard' : 'login'}
                    </span>
                    <span>{user ? 'Go to Dashboard' : 'Sign In / Guest'}</span>
                  </button>
                </div>
                <p className="text-xs font-semibold text-on-surface-variant">
                  ✨ Free Kundli generation requires no sign-up — log in anytime to save &amp; unlock AI readings.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    to="/2027"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border font-bold text-xs sm:text-sm transition-all hover:-translate-y-0.5 shadow-sm hover:shadow-md no-underline whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--d2-tile-gold-bg, #FEF08A)',
                      borderColor: 'var(--d2-amber-border, #F59E0B)',
                      color: 'var(--d2-tile-gold-ink, #0F172A)',
                    }}
                  >
                    <span
                      className="material-symbols-outlined text-lg shrink-0"
                      style={{ color: 'var(--d2-tile-gold-icon, #1D4ED8)' }}
                    >
                      event_upcoming
                    </span>
                    <span>Know Your 2027</span>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white shrink-0"
                      style={{ backgroundColor: 'var(--d2-coral, #E11D48)' }}
                    >
                      NEW
                    </span>
                    <span className="text-[11px] font-semibold opacity-85 sm:hidden">₹89 →</span>
                    <span className="text-[11px] font-semibold opacity-85 hidden sm:inline">
                      ₹89 · Free for Paid →
                    </span>
                  </Link>
                  <Link
                    to="/2027?sample=1"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl hover:bg-emerald-100 no-underline whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-sm shrink-0">visibility</span>
                    <span>Free Sample Report</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* Animated Kundli Chart Visual */}
            <div className="flex justify-center items-center relative max-w-[280px] xs:max-w-xs sm:max-w-sm md:max-w-none mx-auto w-full mt-4 md:mt-0">
              <HeroKundliChart variant={activeDesign === 'design_3' ? 'design_3' : activeDesign === 'design_2' ? 'design_2' : 'design_1'} />
            </div>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════ */}
        {/* FEATURES BENTO GRID                             */}
        {/* ═══════════════════════════════════════════════ */}
        <section id="features" className="py-16 sm:py-24 px-4 sm:px-6 md:px-10 max-w-7xl mx-auto relative">
          <div className="text-center mb-12 sm:mb-20">
            <h2 className="font-display text-3xl sm:text-4xl md:text-[42px] text-on-background mb-4 sm:mb-6 uppercase tracking-[0.08em] italic font-semibold leading-tight">
              The Pillars of Insight
            </h2>
            <div className="w-24 h-[1px] bg-primary mx-auto mb-4 sm:mb-6" />
            <p className="text-base sm:text-lg md:text-xl text-on-surface-variant max-w-2xl mx-auto font-light italic leading-relaxed">
              Bridging millenia-old tradition with state-of-the-art computational neural networks.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8 md:gap-10">
            {[
              {
                icon: 'auto_stories',
                title: 'Vedic Jyotish',
                desc: 'Surgical computation of birth charts, Dashas, and planetary alignments based on precise astronomical calculations.',
                tag: 'Astrology • 01',
              },
              {
                icon: 'spa',
                title: 'Ayurvedic Prakriti',
                desc: 'Synthesizes planetary strengths with Tridosha (Vata-Pitta-Kapha) rules to determine your physical and metabolic constitution.',
                tag: 'Ayurveda • 02',
                offset: true,
              },
              {
                icon: 'medical_services',
                title: 'Herbal Remedies & Care',
                desc: 'Personalized guidelines for classical herbs (Ashwagandha, Triphala), Sattvic dietary charts, and routines to balance cosmic energy.',
                tag: 'Medication • 03',
              },
              {
                icon: 'history_edu',
                title: 'Modern Eloquence',
                desc: 'Poetic, modern language translating complex planetary and remedial sciences into actionable advice for the contemporary soul.',
                tag: 'Guidance • 04',
                offset: true,
              },
            ].map((feat, i) => (
              <div
                key={i}
                className={`p-6 sm:p-8 border border-outline-variant bg-surface/60 relative group hover:bg-surface transition-all duration-500 ${feat.offset ? 'lg:translate-y-12' : ''
                  }`}
                style={{ boxShadow: '2px 2px 0px rgba(137, 115, 101, 0.1)' }}
              >
                <div className="absolute -top-3 -left-3 w-6 h-6 border-t border-l border-primary/30" />
                <div
                  className="w-12 h-12 sm:w-14 sm:h-14 bg-primary-fixed/30 flex items-center justify-center mb-5 sm:mb-8 border border-outline-variant"
                >
                  <span className="material-symbols-outlined text-primary text-2xl sm:text-[32px]">{feat.icon}</span>
                </div>
                <h3 className="font-display text-xl sm:text-2xl mb-3 sm:mb-4 tracking-wide uppercase font-semibold">{feat.title}</h3>
                <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed font-light">{feat.desc}</p>
                <div className="mt-5 sm:mt-8 flex justify-end">
                  <span className="text-[10px] tracking-[0.25em] uppercase text-primary opacity-50">{feat.tag}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ═══════════════════════════════════════════════ */}
        {/* TESTIMONIAL SECTION                             */}
        {/* ═══════════════════════════════════════════════ */}
        <section id="testimonials" className="py-16 sm:py-24 bg-surface-variant/40 mt-12 sm:mt-16 border-y border-outline-variant relative overflow-hidden">
          <div className="max-w-3xl mx-auto px-4 sm:px-6">
            {/* Carousel Viewport (no outer white card container, clean transparent view) */}
            <div className="overflow-hidden p-4">
              <div
                className="flex transition-transform duration-[2000ms] ease-in-out"
                style={{ transform: `translateX(-${activeIndex * 100}%)` }}
              >
                {testimonials.map((t, idx) => (
                  <div key={idx} className="w-full shrink-0 px-2 sm:px-4">
                    {/* Separate individual testimonial card */}
                    <div
                      className="relative bg-surface p-6 sm:p-10 text-center flex flex-col gap-5 sm:gap-6 mx-auto max-w-2xl rounded-2xl"
                      style={{
                        border: '1.5px solid var(--color-outline-variant)',
                        boxShadow: 'var(--shadow-primary-soft, 0 10px 30px -10px rgba(230, 126, 34, 0.12))',
                      }}
                    >
                      {/* Quote Badge for each card */}
                      <div className="absolute -top-4 left-1/2 -translate-x-1/2 w-8 h-8 bg-primary text-white flex items-center justify-center rounded-full shadow-sm">
                        <span className="material-symbols-outlined text-sm">format_quote</span>
                      </div>

                      <p className="font-display italic text-base sm:text-lg md:text-xl text-on-background leading-relaxed min-h-[120px] flex items-center justify-center pt-2">
                        "{t.quote}"
                      </p>

                      <div className="flex items-center justify-center gap-3 sm:gap-4 border-t border-outline-variant/60 pt-4 mt-2">
                        <div className="w-10 h-10 sm:w-12 sm:h-12 border border-outline-variant p-0.5 bg-surface overflow-hidden rounded-full">
                          <div className="w-full h-full bg-primary-fixed/40 flex items-center justify-center text-primary text-sm sm:text-base font-bold font-display rounded-full">{t.initial}</div>
                        </div>
                        <div className="text-left">
                          <p className="text-xs sm:text-sm text-on-background font-bold tracking-[0.12em] uppercase">{t.name}</p>
                          <p className="text-[10px] sm:text-xs text-on-surface-variant italic font-light">{t.role}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Dots Indicator */}
            <div className="flex justify-center gap-2 mt-8">
              {testimonials.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveIndex(idx)}
                  className={`w-2 h-2 rounded-full transition-all cursor-pointer ${activeIndex === idx ? 'bg-primary w-4' : 'bg-outline-variant hover:bg-primary/50'
                    }`}
                  aria-label={`Go to testimonial ${idx + 1}`}
                />
              ))}
            </div>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════ */}
        {/* CELESTIAL ALIGNMENT SECTION                     */}
        {/* ═══════════════════════════════════════════════ */}
        <section className="py-16 sm:py-24 px-4 sm:px-6 overflow-hidden">
          <div className="max-w-7xl mx-auto">
            <GocharaOrbits />
          </div>
        </section>

        {/* ═══════════════════════════════════════════════ */}
        {/* PRICING PREVIEW / FINAL CTA                     */}
        {/* ═══════════════════════════════════════════════ */}
        <section id="pricing" className="py-16 sm:py-24 px-4 sm:px-6 mb-12 sm:mb-24">
          <div
            className="max-w-4xl mx-auto border border-outline-variant p-8 sm:p-12 md:p-16 text-center relative overflow-hidden"
            style={{
              background: 'var(--gradient-free)',
              boxShadow: 'var(--shadow-primary-soft, 0 10px 40px -10px rgba(230, 126, 34, 0.15))',
            }}
          >
            <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full -translate-y-1/2 translate-x-1/2" />
            <div className="absolute bottom-0 left-0 w-64 h-64 bg-primary-container/5 rounded-full translate-y-1/2 -translate-x-1/2" />

            <h2 className="font-display text-3xl sm:text-4xl md:text-[42px] mb-4 sm:mb-6 uppercase tracking-[0.15em] italic font-semibold relative z-10 leading-tight">
              Seek the Eternal
            </h2>
            <p className="text-base sm:text-lg md:text-xl text-on-surface-variant mb-6 sm:mb-10 max-w-xl mx-auto font-light relative z-10 leading-relaxed">
              Join thousands of seekers who have found clarity through the union of ancient truth and handcrafted intelligence.
            </p>
            <div className="flex flex-col items-center gap-4 sm:gap-6 relative z-10">
              <button
                onClick={onGetStarted}
                className="bg-primary text-white px-8 sm:px-16 py-4 sm:py-6 text-base sm:text-lg tracking-[0.15em] uppercase hover:bg-primary-container transition-all w-full sm:w-auto cursor-pointer font-semibold"
                style={{ boxShadow: 'var(--shadow-primary-soft, 0 10px 40px -10px rgba(230, 126, 34, 0.15))' }}
              >
                Generate Your Free Kundli
              </button>
              <p className="text-[11px] sm:text-xs tracking-[0.15em] uppercase text-on-surface-variant italic opacity-70">
                — No obligation. Purely spiritual growth —
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Shimmer Animation Keyframes */}
      <style>{`
        @keyframes shimmer {
          to { background-position: 200% center; }
        }
      `}</style>
    </>
  )
}

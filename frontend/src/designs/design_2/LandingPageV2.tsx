import { useState } from 'react'
import { Link } from 'react-router-dom'
import GocharaOrbits from '../../components/landing/GocharaOrbits'
import HeroKundliChart from '../../components/landing/HeroKundliChart'

interface LandingPageV2Props {
  onGetStarted: () => void
}

interface FeatureTile {
  title: string
  sub: string
  icon: string
  bg: string
  ink: string
  subColor: string
  iconColor: string
}

const LANDING_FEATURE_TILES: FeatureTile[] = [
  {
    title: 'You',
    sub: 'Core chart & nature',
    icon: 'person',
    bg: 'var(--d2-tile-blush-bg)',
    ink: 'var(--d2-tile-blush-ink)',
    subColor: 'var(--d2-tile-blush-sub)',
    iconColor: 'var(--d2-tile-blush-icon)',
  },
  {
    title: 'Finance',
    sub: 'Wealth & savings',
    icon: 'currency_rupee',
    bg: 'var(--d2-tile-lavender-bg)',
    ink: 'var(--d2-tile-lavender-ink)',
    subColor: 'var(--d2-tile-lavender-sub)',
    iconColor: 'var(--d2-tile-lavender-icon)',
  },
  {
    title: 'Career',
    sub: 'Work & status',
    icon: 'work_outline',
    bg: 'var(--d2-tile-gold-bg)',
    ink: 'var(--d2-tile-gold-ink)',
    subColor: 'var(--d2-tile-gold-sub)',
    iconColor: 'var(--d2-tile-gold-icon)',
  },
  {
    title: 'Dasha',
    sub: '120-year cycles',
    icon: 'timeline',
    bg: 'var(--d2-tile-royal-bg)',
    ink: 'var(--d2-tile-royal-ink)',
    subColor: 'var(--d2-tile-royal-sub)',
    iconColor: 'var(--d2-tile-royal-icon)',
  },
  {
    title: 'Love',
    sub: 'Partner & bond',
    icon: 'favorite_border',
    bg: 'var(--d2-tile-rose-bg)',
    ink: 'var(--d2-tile-rose-ink)',
    subColor: 'var(--d2-tile-rose-sub)',
    iconColor: 'var(--d2-tile-rose-icon)',
  },
  {
    title: 'Match',
    sub: '36-Guna fit',
    icon: 'diversity_2',
    bg: 'var(--d2-tile-blush-bg)',
    ink: 'var(--d2-tile-blush-ink)',
    subColor: 'var(--d2-tile-blush-sub)',
    iconColor: 'var(--d2-tile-blush-icon)',
  },
  {
    title: 'Health',
    sub: 'Body & vitality',
    icon: 'monitor_heart',
    bg: 'var(--d2-tile-mint-bg)',
    ink: 'var(--d2-tile-mint-ink)',
    subColor: 'var(--d2-tile-mint-sub)',
    iconColor: 'var(--d2-tile-mint-icon)',
  },
  {
    title: 'Diet',
    sub: 'Prakriti meals',
    icon: 'restaurant',
    bg: 'var(--d2-tile-gold-bg)',
    ink: 'var(--d2-tile-gold-ink)',
    subColor: 'var(--d2-tile-gold-sub)',
    iconColor: 'var(--d2-tile-gold-icon)',
  },
  {
    title: 'Remedies',
    sub: 'Mantras & care',
    icon: 'spa',
    bg: 'var(--d2-tile-royal-bg)',
    ink: 'var(--d2-tile-royal-ink)',
    subColor: 'var(--d2-tile-royal-sub)',
    iconColor: 'var(--d2-tile-royal-icon)',
  },
  {
    title: 'Doshas',
    sub: 'Karmic checks',
    icon: 'shield',
    bg: 'var(--d2-tile-coral-bg)',
    ink: 'var(--d2-tile-coral-ink)',
    subColor: 'var(--d2-tile-coral-sub)',
    iconColor: 'var(--d2-tile-coral-icon)',
  },
  {
    title: 'Spiritual',
    sub: 'Dharma & calm',
    icon: 'auto_awesome',
    bg: 'var(--d2-tile-lavender-bg)',
    ink: 'var(--d2-tile-lavender-ink)',
    subColor: 'var(--d2-tile-lavender-sub)',
    iconColor: 'var(--d2-tile-lavender-icon)',
  },
  {
    title: 'Rest & Soul',
    sub: 'Inner clarity',
    icon: 'dark_mode',
    bg: 'var(--d2-tile-mint-bg)',
    ink: 'var(--d2-tile-mint-ink)',
    subColor: 'var(--d2-tile-mint-sub)',
    iconColor: 'var(--d2-tile-mint-icon)',
  },
]

const FAQ_ITEMS = [
  {
    q: 'How are Kundli positions calculated?',
    a: 'All charts use standard Sidereal Lahiri Ayanamsha ephemeris math for planetary longitudes, Nakshatras, Dashas, and Gunas — giving consistent, reproducible astronomical positions.',
  },
  {
    q: 'What if I am not sure about my exact birth time?',
    a: 'JyotishaSutra AI supports Partial and Prashna modes cleanly, hiding time-sensitive Lagna degrees until you verify or rectify your birth time.',
  },
  {
    q: 'What can I explore for free?',
    a: 'Generating your Lagna Chart, Dasha overview, Kundli Matching (36 Gunas), Doshas analysis, and 3 AI predictions are free. Paid plans unlock all 14+ deep modules and PDF exports.',
  },
  {
    q: 'Is my birth data kept private?',
    a: 'Yes. Your saved birth profiles and chat sessions belong strictly to your account and are never published publicly.',
  },
  {
    q: 'Are astrological readings medical or financial advice?',
    a: 'No. Astrological and Ayurvedic interpretations indicate traditional patterns for self-reflection and planning — always consult qualified professionals for medical, legal, or financial decisions.',
  },
]

export default function LandingPageV2({ onGetStarted }: LandingPageV2Props) {
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0)

  return (
    <main className="w-full" style={{ backgroundColor: 'var(--d2-bg-page)', color: 'var(--d2-text-main)' }}>
      {/* 1. TWO-CARD VISUAL HERO */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left: Soft Blush Pink Framed Card with Original Animated Kundli Chart */}
          <div
            className="lg:col-span-6 rounded-[28px] p-4 sm:p-6 flex flex-col justify-between gap-3 border-2"
            style={{
              backgroundColor: 'var(--d2-tile-blush-bg)',
              borderColor: 'var(--d2-coral-border)',
              boxShadow: 'var(--d2-shadow-elevated)',
            }}
          >
            <div
              className="rounded-[22px] p-3 sm:p-4 border flex items-center justify-center"
              style={{
                backgroundColor: 'var(--d2-bg-card)',
                borderColor: 'var(--d2-coral-border)',
              }}
            >
              <HeroKundliChart variant="design_2" />
            </div>

            <div className="text-center text-xs font-medium tracking-wide" style={{ color: 'var(--d2-tile-blush-sub)' }}>
              Sidereal Lahiri · True Planetary Positions &amp; Vimshottari Dasha
            </div>
          </div>

          {/* Right: Warm Sunbeam Gold Action Card */}
          <div
            className="lg:col-span-6 rounded-[28px] p-6 sm:p-8 flex flex-col justify-between gap-5"
            style={{
              backgroundColor: 'var(--d2-tile-gold-bg)',
              boxShadow: 'var(--d2-shadow-elevated)',
            }}
          >
            <div className="space-y-4">
              <h1
                className="d2-display text-3xl sm:text-4xl lg:text-[42px] font-bold leading-[1.08] tracking-tight"
                style={{ color: 'var(--d2-text-main)' }}
              >
                Your Kundli, crystal clear
              </h1>

              {/* 2x2 White Stat Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { label: 'Lagna', value: 'Scorpio' },
                  { label: 'Moon Sign', value: 'Aries' },
                  { label: 'Nakshatra', value: 'Ashwini, Pada 3' },
                  { label: 'Active Dasha', value: 'Sun – Venus' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl px-4 py-3 border"
                    style={{
                      backgroundColor: 'var(--d2-bg-card)',
                      borderColor: 'var(--d2-amber-border)',
                    }}
                  >
                    <span className="block text-xs font-medium" style={{ color: 'var(--d2-text-secondary)' }}>
                      {stat.label}
                    </span>
                    <span className="block text-base font-bold mt-0.5" style={{ color: 'var(--d2-text-main)' }}>
                      {stat.value}
                    </span>
                  </div>
                ))}
              </div>

              <div
                className="rounded-2xl px-4 py-3.5 text-sm leading-relaxed border"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.78)',
                  borderColor: 'var(--d2-amber-border)',
                  color: 'var(--d2-text-main)',
                }}
              >
                Vedic Jyotish meets Ayurvedic Prakriti — explore Career, Health, Diet, Love, and Dasha timing in plain everyday language without heavy jargon.
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onGetStarted}
                className="w-full py-3.5 px-6 rounded-full text-sm sm:text-base font-bold cursor-pointer transition-all hover:opacity-95 flex items-center justify-center gap-2"
                style={{
                  backgroundColor: 'var(--d2-tile-rose-bg)',
                  color: 'var(--d2-tile-rose-ink)',
                  boxShadow: 'var(--d2-shadow-pill)',
                }}
              >
                <span>Generate Your Free Kundli</span>
                <span className="material-symbols-outlined text-lg">arrow_forward</span>
              </button>
              <div className="flex flex-col sm:flex-row gap-2">
                <Link
                  to="/2027"
                  className="flex-1 py-2.5 px-4 rounded-full text-xs sm:text-sm font-bold border transition-all hover:opacity-95 flex items-center justify-center gap-1.5 no-underline"
                  style={{
                    backgroundColor: 'var(--d2-bg-card)',
                    borderColor: 'var(--d2-amber-border)',
                    color: 'var(--d2-text-main)',
                  }}
                >
                  <span className="material-symbols-outlined text-base" style={{ color: 'var(--d2-primary)' }}>
                    auto_awesome
                  </span>
                  <span>Know Your 2027 (₹89 / Paid) →</span>
                </Link>
                <Link
                  to="/2027?sample=1"
                  className="py-2.5 px-4 rounded-full text-xs font-bold border transition-all hover:opacity-95 flex items-center justify-center gap-1 no-underline"
                  style={{
                    backgroundColor: '#ECFDF5',
                    borderColor: '#A7F3D0',
                    color: '#065F46',
                  }}
                >
                  <span className="material-symbols-outlined text-sm">visibility</span>
                  <span>Free Sample</span>
                </Link>
              </div>
              <p className="text-xs text-center font-medium" style={{ color: 'var(--d2-tile-gold-sub)' }}>
                Instant chart calculation · Includes 3 free personalized AI predictions
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. COLOR-COORDINATED 12 MODULE TILES */}
      <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-6">
        <div className="space-y-1.5">
          <h2
            className="d2-display text-2xl sm:text-3xl font-bold"
            style={{ color: 'var(--d2-text-main)' }}
          >
            Everything your chart illuminates
          </h2>
          <p className="text-sm" style={{ color: 'var(--d2-text-secondary)' }}>
            Clear visual modules designed around every part of everyday life.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {LANDING_FEATURE_TILES.map((tile) => (
            <button
              key={tile.title}
              type="button"
              onClick={onGetStarted}
              className="text-left p-4 rounded-[22px] flex flex-col justify-between gap-4 min-h-[126px] transition-all hover:-translate-y-0.5 cursor-pointer"
              style={{
                backgroundColor: tile.bg,
                boxShadow: 'var(--d2-shadow-card)',
              }}
            >
              <span
                className="material-symbols-outlined text-[24px] leading-none"
                style={{ color: tile.iconColor }}
              >
                {tile.icon}
              </span>
              <div>
                <div className="text-base font-bold leading-tight" style={{ color: tile.ink }}>
                  {tile.title}
                </div>
                <div className="text-xs font-medium mt-1 leading-snug" style={{ color: tile.subColor }}>
                  {tile.sub}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 3. THREE SIMPLE STEPS */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-6">
        <h2
          className="d2-display text-2xl sm:text-3xl font-bold"
          style={{ color: 'var(--d2-text-main)' }}
        >
          Three simple steps
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              icon: 'edit_note',
              bg: 'var(--d2-tile-gold-bg)',
              color: 'var(--d2-tile-gold-icon)',
              title: '1. Enter birth details',
              desc: 'Add your name, birth date, time, and city in seconds.',
            },
            {
              icon: 'explore',
              bg: 'var(--d2-tile-rose-bg)',
              color: 'var(--d2-tile-rose-ink)',
              title: '2. View your Kundli',
              desc: 'See your Lagna chart, Nakshatra, 9 Grahas & Dasha period free.',
            },
            {
              icon: 'auto_awesome',
              bg: 'var(--d2-tile-royal-bg)',
              color: 'var(--d2-tile-royal-icon)',
              title: '3. Explore guided tabs',
              desc: 'Unlock actionable Career, Health, Diet, Love & Remedy boards.',
            },
          ].map((step) => (
            <div key={step.title} className="space-y-3">
              <div
                className="w-11 h-11 rounded-full flex items-center justify-center"
                style={{ backgroundColor: step.bg, color: step.color }}
              >
                <span className="material-symbols-outlined text-xl">{step.icon}</span>
              </div>
              <h3 className="text-base font-bold" style={{ color: 'var(--d2-text-main)' }}>
                {step.title}
              </h3>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. ORIGINAL NAVAGRAHA GOCHARA ORBITS */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 overflow-hidden">
        <GocharaOrbits />
      </section>

      {/* 5. TESTIMONIALS ANCHOR (Lightweight 3-Card Trust Row) */}
      <section id="testimonials" className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              quote: 'Gave me genuine clarity on my Dasha timing and daily strengths without confusing Sanskrit walls.',
              name: 'Ananya Sharma',
              role: 'Yoga Practitioner',
            },
            {
              quote: 'My health and Agni diet checklist aligned smoothly with practical everyday meals.',
              name: 'Manish Sharma',
              role: 'Wellness Seeker',
            },
            {
              quote: 'Pinpointed my 10th-house career window cleanly and helped structure my next steps.',
              name: 'Anmol Dixit',
              role: 'Tech Founder',
            },
          ].map((t) => (
            <div
              key={t.name}
              className="rounded-2xl p-5 border space-y-3"
              style={{
                backgroundColor: 'var(--d2-bg-card)',
                borderColor: 'var(--d2-border)',
                boxShadow: 'var(--d2-shadow-card)',
              }}
            >
              <p className="text-sm leading-relaxed" style={{ color: 'var(--d2-text-main)' }}>
                “{t.quote}”
              </p>
              <div className="text-xs font-semibold" style={{ color: 'var(--d2-primary)' }}>
                {t.name} <span className="font-normal" style={{ color: 'var(--d2-text-secondary)' }}>· {t.role}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6. CALM ACCORDION QUESTIONS */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4">
            <h2
              className="d2-display text-3xl sm:text-4xl font-bold"
              style={{ color: 'var(--d2-text-main)' }}
            >
              Questions
            </h2>
          </div>

          <div className="lg:col-span-8 divide-y border-y" style={{ borderColor: 'var(--d2-border)' }}>
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx
              return (
                <div key={item.q} style={{ borderColor: 'var(--d2-border)' }}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-semibold" style={{ color: 'var(--d2-text-main)' }}>
                      {item.q}
                    </span>
                    <span
                      className={`material-symbols-outlined text-lg shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      style={{ color: 'var(--d2-text-secondary)' }}
                    >
                      expand_more
                    </span>
                  </button>
                  {isOpen && (
                    <p className="pb-4 text-sm leading-relaxed" style={{ color: 'var(--d2-text-secondary)' }}>
                      {item.a}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 7. WARM GOLD FINAL CTA CARD */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
        <div
          className="rounded-[28px] p-7 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6"
          style={{
            backgroundColor: 'var(--d2-tile-gold-bg)',
            boxShadow: 'var(--d2-shadow-card)',
          }}
        >
          <div className="space-y-4 max-w-lg">
            <h2
              className="d2-display text-3xl sm:text-4xl font-bold leading-tight"
              style={{ color: 'var(--d2-text-main)' }}
            >
              See what your 2026–2027 cycle highlights
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onGetStarted}
                className="px-6 py-3 rounded-full text-sm font-bold cursor-pointer transition-all hover:opacity-95"
                style={{
                  backgroundColor: 'var(--d2-tile-royal-bg)',
                  color: 'var(--d2-tile-royal-ink)',
                }}
              >
                Generate Your Free Kundli →
              </button>
            </div>
            <p className="text-xs font-medium" style={{ color: 'var(--d2-tile-gold-sub)' }}>
              Sidereal Vedic chart calculation is always free
            </p>
          </div>

          <svg viewBox="0 0 160 160" className="w-32 h-32 sm:w-40 sm:h-40 shrink-0" aria-hidden="true">
            {Array.from({ length: 12 }).map((_, i) => {
              const angle = i * 30
              const colors = ['#DC2626', '#2563EB', '#1D4ED8', '#FEE2E2']
              return (
                <ellipse
                  key={i}
                  cx="80"
                  cy="34"
                  rx="11"
                  ry="24"
                  fill={colors[i % colors.length]}
                  transform={`rotate(${angle} 80 80)`}
                  opacity="0.92"
                />
              )
            })}
            <circle cx="80" cy="80" r="14" fill="#FFFDF7" />
            <circle cx="80" cy="80" r="7" fill="#2563EB" />
          </svg>
        </div>
      </section>
    </main>
  )
}

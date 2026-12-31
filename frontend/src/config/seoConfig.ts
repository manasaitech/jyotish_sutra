/**
 * seoConfig.ts — Centralized SEO metadata for all public pages.
 *
 * Every public route has a unique title, description, canonical URL,
 * and Open Graph type.  The `usePageSEO` hook reads from this map
 * on every route change to update `<head>`.
 */

export const SITE_NAME = 'JyotishaSutra AI'
export const SITE_URL = 'https://jyotishasutra.com'
export const SITE_LOGO = `${SITE_URL}/logo.png`
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`

export interface PageSEO {
  title: string
  description: string
  canonical: string
  ogType?: string
  /** If true, sets <meta name="robots" content="noindex, nofollow"> */
  noIndex?: boolean
  /** Breadcrumb items for BreadcrumbList structured data */
  breadcrumbs?: { name: string; url: string }[]
}

const seoConfig: Record<string, PageSEO> = {
  '/': {
    title: 'Jyotishasutra AI — AI-Powered Vedic Astrology & Kundli Analysis',
    description:
      'Explore your Kundli with Jyotishasutra AI. Discover personalized Vedic astrology insights on career, relationships, finance, health, Dashas, Doshas and more.',
    canonical: `${SITE_URL}/`,
    ogType: 'website',
  },

  '/2027': {
    title: 'Know Your Year: Aapka 2027 Kaisa Rahega — JyotishaSutra AI',
    description:
      'Discover your personalized 2027 Vedic horoscope with Lahiri Ayanamsa, Varshaphala, Gochar, Ashtakavarga & Hinglish/English month-by-month predictions.',
    canonical: `${SITE_URL}/2027`,
    ogType: 'website',
    breadcrumbs: [
      { name: 'Home', url: `${SITE_URL}/` },
      { name: '2027 Report', url: `${SITE_URL}/2027` },
    ],
  },

  '/know-your-2027': {
    title: 'Know Your 2027 Instantly (No Login) — JyotishaSutra AI',
    description:
      'Enter your birth details, unlock your personalized 2027 Vedic annual report & 8-page PDF instantly without signing up.',
    canonical: `${SITE_URL}/know-your-2027`,
    ogType: 'website',
    breadcrumbs: [
      { name: 'Home', url: `${SITE_URL}/` },
      { name: 'Know Your 2027', url: `${SITE_URL}/know-your-2027` },
    ],
  },

  '/pricing': {
    title: 'Pricing Plans — Jyotishasutra AI',
    description:
      'Choose the right plan for your Vedic astrology journey. Free basic insights, premium Dasha analysis, and unlimited AI-powered Kundli guidance.',
    canonical: `${SITE_URL}/pricing`,
    ogType: 'website',
    breadcrumbs: [
      { name: 'Home', url: `${SITE_URL}/` },
      { name: 'Pricing', url: `${SITE_URL}/pricing` },
    ],
  },

  '/contact': {
    title: 'Contact Us — Jyotishasutra AI',
    description:
      'Get in touch with the Jyotishasutra AI team for questions about Vedic astrology analysis, Kundli readings, or partnership inquiries.',
    canonical: `${SITE_URL}/contact`,
    ogType: 'website',
    breadcrumbs: [
      { name: 'Home', url: `${SITE_URL}/` },
      { name: 'Contact', url: `${SITE_URL}/contact` },
    ],
  },

  '/privacy': {
    title: 'Privacy Policy — Jyotishasutra AI',
    description:
      'Learn how Jyotishasutra AI collects, uses, and protects your personal and birth information for Vedic astrology services.',
    canonical: `${SITE_URL}/privacy`,
    ogType: 'website',
    breadcrumbs: [
      { name: 'Home', url: `${SITE_URL}/` },
      { name: 'Privacy Policy', url: `${SITE_URL}/privacy` },
    ],
  },

  '/terms': {
    title: 'Terms & Conditions — Jyotishasutra AI',
    description:
      'Read the terms of service for using Jyotishasutra AI, including subscription policies, data usage, and disclaimer information.',
    canonical: `${SITE_URL}/terms`,
    ogType: 'website',
    breadcrumbs: [
      { name: 'Home', url: `${SITE_URL}/` },
      { name: 'Terms & Conditions', url: `${SITE_URL}/terms` },
    ],
  },

  '/blogs': {
    title: 'Blogs & Insights — JyotishaSutra AI',
    description:
      'Read deep insights on Vedic astrology, spirituality, traditional knowledge, and self-understanding from the JyotishaSutra team.',
    canonical: `${SITE_URL}/blogs`,
    ogType: 'website',
    breadcrumbs: [
      { name: 'Home', url: `${SITE_URL}/` },
      { name: 'Blogs', url: `${SITE_URL}/blogs` },
    ],
  },

  // ── Non-indexable routes ──
  '/login': {
    title: 'Sign In — Jyotishasutra AI',
    description: 'Sign in to your Jyotishasutra AI account to access your personalized Vedic astrology dashboard.',
    canonical: `${SITE_URL}/login`,
    noIndex: true,
  },

  '/dashboard': {
    title: 'Dashboard — Jyotishasutra AI',
    description: 'Your personalized Vedic astrology dashboard.',
    canonical: `${SITE_URL}/dashboard`,
    noIndex: true,
  },

  '/404': {
    title: 'Page Not Found — Jyotishasutra AI',
    description: 'The page you are looking for does not exist. Return to Jyotishasutra AI.',
    canonical: `${SITE_URL}/`,
    noIndex: true,
  },
}

export default seoConfig

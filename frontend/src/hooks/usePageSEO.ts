import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import seoConfig, {
  SITE_NAME,
  SITE_URL,
  DEFAULT_OG_IMAGE,
  type PageSEO,
} from '../config/seoConfig'

/* ──────────────────────────────────────────────────
   Helper: upsert a <meta> tag in <head>
   ────────────────────────────────────────────────── */
function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

/* ──────────────────────────────────────────────────
   Helper: upsert a <link> tag in <head>
   ────────────────────────────────────────────────── */
function setLinkTag(rel: string, href: string) {
  let el = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', rel)
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

/* ──────────────────────────────────────────────────
   Helper: upsert JSON-LD structured data
   ────────────────────────────────────────────────── */
const JSON_LD_ID = 'jyotishasutra-page-jsonld'

function setJsonLd(data: object | null) {
  let el = document.getElementById(JSON_LD_ID) as HTMLScriptElement | null
  if (!data) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('script')
    el.id = JSON_LD_ID
    el.type = 'application/ld+json'
    document.head.appendChild(el)
  }
  el.textContent = JSON.stringify(data)
}

/* ──────────────────────────────────────────────────
   Build structured data for a page
   ────────────────────────────────────────────────── */
function buildStructuredData(seo: PageSEO, pathname: string): object[] {
  const schemas: object[] = []

  // WebPage schema for every page
  schemas.push({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: seo.title,
    description: seo.description,
    url: seo.canonical,
    isPartOf: {
      '@type': 'WebSite',
      name: SITE_NAME,
      url: SITE_URL,
    },
  })

  // BreadcrumbList if defined
  if (seo.breadcrumbs && seo.breadcrumbs.length > 0) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: seo.breadcrumbs.map((crumb, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: crumb.name,
        item: crumb.url,
      })),
    })
  }

  // Organization schema on the homepage
  if (pathname === '/') {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/logo.png`,
      description:
        'AI-powered Vedic astrology platform providing personalized Kundli analysis, Dasha timelines, Dosha evaluation, and holistic guidance.',
      sameAs: [],
    })
  }

  // SoftwareApplication schema on the pricing page
  if (pathname === '/pricing') {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: SITE_NAME,
      applicationCategory: 'LifestyleApplication',
      operatingSystem: 'Web',
      url: `${SITE_URL}/pricing`,
      offers: [
        {
          '@type': 'Offer',
          name: 'Free Plan',
          price: '0',
          priceCurrency: 'INR',
          description: 'Basic Kundli chart, limited AI questions per day',
        },
        {
          '@type': 'Offer',
          name: 'Standard Plan',
          price: '499',
          priceCurrency: 'INR',
          description: 'Extended Kundli analysis with Dasha, Dosha, and more tabs',
        },
        {
          '@type': 'Offer',
          name: 'Pro Plan',
          price: '999',
          priceCurrency: 'INR',
          description: 'Unlimited AI guidance, all premium tabs, priority support',
        },
      ],
    })
  }

  return schemas
}

/* ──────────────────────────────────────────────────
   usePageSEO — call at the top of each page component
   ────────────────────────────────────────────────── */
export default function usePageSEO(overrides?: Partial<PageSEO>) {
  const { pathname } = useLocation()

  useEffect(() => {
    // Resolve SEO data: overrides → config lookup → fallback to "/"
    const base = seoConfig[pathname] ?? seoConfig['/']!
    const seo: PageSEO = { ...base, ...overrides }

    // 1. Title
    document.title = seo.title

    // 2. Meta description
    setMetaTag('name', 'description', seo.description)

    // 3. Canonical
    setLinkTag('canonical', seo.canonical)

    // 4. Robots
    if (seo.noIndex) {
      setMetaTag('name', 'robots', 'noindex, nofollow')
    } else {
      setMetaTag('name', 'robots', 'index, follow')
    }

    // 5. Open Graph
    setMetaTag('property', 'og:title', seo.title)
    setMetaTag('property', 'og:description', seo.description)
    setMetaTag('property', 'og:url', seo.canonical)
    setMetaTag('property', 'og:type', seo.ogType ?? 'website')
    setMetaTag('property', 'og:image', DEFAULT_OG_IMAGE)
    setMetaTag('property', 'og:site_name', SITE_NAME)

    // 6. Twitter / X card
    setMetaTag('name', 'twitter:card', 'summary_large_image')
    setMetaTag('name', 'twitter:title', seo.title)
    setMetaTag('name', 'twitter:description', seo.description)
    setMetaTag('name', 'twitter:image', DEFAULT_OG_IMAGE)

    // 7. Structured data (JSON-LD)
    const schemas = buildStructuredData(seo, pathname)
    setJsonLd(schemas.length === 1 ? schemas[0] : schemas)

    // Cleanup: restore defaults when component unmounts (route leaves)
    return () => {
      const home = seoConfig['/']!
      document.title = home.title
      setMetaTag('name', 'description', home.description)
      setLinkTag('canonical', home.canonical)
      setMetaTag('name', 'robots', 'index, follow')
    }
  }, [pathname, overrides])
}

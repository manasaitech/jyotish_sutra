export interface BlogArticle {
  slug: string
  title: string
  italicTitle?: string // Sub-part of title that should be italicized
  excerpt: string
  featuredImage: string // Used for card listing
  category: string
  readTime: string
  publishDate: string
  author: string
  subCategory?: string
  seoTitle?: string
  seoDescription?: string
}

export const blogArticles: BlogArticle[] = [
  {
    slug: 'patience-in-begetting-leads-to-transcendence',
    title: 'Patience in Begetting Leads to Transcendence',
    italicTitle: 'Leads to Transcendence',
    excerpt: 'How one learner\'s question about "no santana yoga" led us into the Mahadasha timeline of her chart — and into a much older story from the Srimad Bhagavatam.',
    featuredImage: '/images/analysis-result.svg',
    category: 'Field Story',
    readTime: '4 min read',
    publishDate: 'August 26, 2026',
    author: 'JyotishaSutra Team',
    subCategory: 'College Outreach Notes',
    seoTitle: 'Patience in Begetting: A JyotishSutra Story',
    seoDescription: 'How timing, Mahadashas, and conscious emotional chemistry shape conception. A Vedic astrology perspective on delay vs. promise of children.',
  }
]

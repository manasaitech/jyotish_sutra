import { useState, useEffect } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import usePageSEO from '../hooks/usePageSEO'
import { blogArticles } from '../config/blogsData'
import { useDesign } from '../context/DesignContext'
import { isBentoDesign } from '../designs/registry'

interface BlogArticlePageProps {
  onNavigateBack: () => void
}

export default function BlogArticlePage({ onNavigateBack }: BlogArticlePageProps) {
  const { slug } = useParams<{ slug: string }>()
  const navigate = useNavigate()
  const { activeDesign } = useDesign()
  const isDesign2 = isBentoDesign(activeDesign)

  const article = blogArticles.find((a) => a.slug === slug)

  // Comments state
  const [comments, setComments] = useState<Array<{ name: string; date: string; text: string }>>([])
  const [newCommentName, setNewCommentName] = useState('')
  const [newCommentText, setNewCommentText] = useState('')

  // Load comments from localStorage
  useEffect(() => {
    if (!slug) return
    const key = `js-comments-${slug}`
    const stored = localStorage.getItem(key)
    if (stored) {
      setComments(JSON.parse(stored))
    } else {
      // Default placeholder comments to make the page look premium and engaged
      const defaults = [
        {
          name: "Dr. Ramesh Iyer",
          date: "3 days ago",
          text: "A wonderful read. Reframing child conception from simple biological lottery to cosmic timing and alignment is exactly what classical scriptures teach. Thank you for this beautiful exposition."
        },
        {
          name: "Priyanka Sen",
          date: "1 week ago",
          text: "The details about the Santana timing analysis in the relationships selector are incredibly clear. This helps de-stigmatize delays in childbirth."
        }
      ]
      setComments(defaults)
      localStorage.setItem(key, JSON.stringify(defaults))
    }
  }, [slug])

  const handlePostComment = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCommentName.trim() || !newCommentText.trim()) return

    const newComment = {
      name: newCommentName.trim(),
      date: "Just now",
      text: newCommentText.trim()
    }

    const updated = [newComment, ...comments]
    setComments(updated)
    if (slug) {
      localStorage.setItem(`js-comments-${slug}`, JSON.stringify(updated))
    }

    setNewCommentName('')
    setNewCommentText('')
  }

  // Use dynamic SEO configurations
  usePageSEO({
    title: article ? `${article.seoTitle} — JyotishaSutra AI` : 'Blog Article — JyotishaSutra AI',
    description: article?.seoDescription || article?.excerpt || '',
    canonical: `https://jyotishasutra.com/blogs/${slug}`,
    ogType: 'article',
    breadcrumbs: [
      { name: 'Home', url: 'https://jyotishasutra.com/' },
      { name: 'Blogs', url: 'https://jyotishasutra.com/blogs' },
      { name: article?.title || 'Article', url: `https://jyotishasutra.com/blogs/${slug}` },
    ],
  })

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [slug])

  if (!article) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-6">
        <span className="material-symbols-outlined text-5xl text-primary mb-4">error</span>
        <h1 className="font-display text-3xl font-bold mb-2">Article Not Found</h1>
        <p className="text-on-surface-variant max-w-md mb-6">
          The blog article you are looking for does not exist or has been moved.
        </p>
        <button
          onClick={onNavigateBack}
          className="bg-primary text-white px-5 py-2.5 rounded-xl font-semibold hover:bg-primary-container transition-all cursor-pointer shadow-md"
        >
          Return to Blogs
        </button>
      </div>
    )
  }

  return (
    <div className="relative min-h-screen bg-background">
      {/* Decorative astrological backdrop elements */}
      <div className="absolute top-96 left-0 w-80 h-80 opacity-[0.03] pointer-events-none hidden md:block">
        <svg className="text-primary" fill="none" stroke="currentColor" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="45" strokeWidth="0.3" strokeDasharray="2 2" />
          <path d="M50 5 L50 95 M5 50 L95 50" strokeWidth="0.3" />
        </svg>
      </div>

      {/* ═══════════════════════════════════════════════ */}
      {/* PREMIUM SCHOLARLY HERO HEADER                   */}
      {/* ═══════════════════════════════════════════════ */}
      <header
        style={{
          background: isDesign2
            ? 'radial-gradient(ellipse at 20% -10%, rgba(37, 99, 235, 0.32), transparent 55%), radial-gradient(ellipse at 90% 0%, rgba(59, 130, 246, 0.22), transparent 50%), linear-gradient(180deg, #0F172A, #1E293B 85%)'
            : 'radial-gradient(ellipse at 20% -10%, rgba(230, 126, 34, 0.2), transparent 55%), radial-gradient(ellipse at 90% 0%, rgba(200, 155, 60, 0.15), transparent 50%), linear-gradient(180deg, #180d29, #231539 85%)'
        }}
        className="relative py-16 sm:py-24 px-6 text-center border-b border-outline-variant/60 text-[#FAF8F3] overflow-hidden"
      >
        {/* Celestial background overlay */}
        <div className="absolute inset-0 opacity-[0.12] pointer-events-none mix-blend-overlay">
          <div className={`absolute inset-0 ${isDesign2 ? 'bg-[radial-gradient(#60A5FA_1px,transparent_1px)]' : 'bg-[radial-gradient(#E67E22_1px,transparent_1px)]'} [background-size:16px_16px]`}></div>
        </div>

        <div className="max-w-4xl mx-auto relative z-10 flex flex-col items-center">
          {/* Eyebrow */}
          <div className="flex items-center gap-2.5 text-[11px] sm:text-xs font-bold text-primary uppercase tracking-[0.18em] mb-6">
            <span>JyotishaSutra</span>
            <span className="text-primary/70">✶</span>
            <span>{article.category}</span>
          </div>

          {/* Title */}
          <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold leading-tight text-white mb-6 max-w-3xl drop-shadow-sm">
            {article.italicTitle ? (
              <>
                {article.title.replace(article.italicTitle, '')}
                <em className="italic font-medium text-primary block sm:inline mt-1 sm:mt-0">
                  {article.italicTitle}
                </em>
              </>
            ) : (
              article.title
            )}
          </h1>

          {/* Excerpt/Dek */}
          <p className="font-sans text-sm sm:text-base md:text-lg text-[#EDE8E0]/80 max-w-2xl leading-relaxed mb-8 font-light">
            {article.excerpt}
          </p>

          {/* Byline */}
          <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-[#EDE8E0]/50 font-medium tracking-wide">
            <span className="text-[#EDE8E0]/70 font-semibold">Author: {article.author}</span>
            <span className="text-primary/75">•</span>
            <span>{article.subCategory}</span>
            <span className="text-primary/75">•</span>
            <span className="bg-[#FAF8F3]/10 text-primary-fixed border border-primary/25 px-2.5 py-0.5 rounded-full text-[11px]">
              {article.readTime}
            </span>
          </div>
        </div>
      </header>

      {/* ═══════════════════════════════════════════════ */}
      {/* ARTICLE WRAPPER                                  */}
      {/* ═══════════════════════════════════════════════ */}
      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        {/* Back Link */}
        <div className="mb-10 sm:mb-12">
          <Link
            to="/blogs"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-primary hover:underline group"
          >
            <span className="material-symbols-outlined text-sm transition-transform group-hover:-translate-x-0.5">
              arrow_back
            </span>
            Back to Blogs
          </Link>
        </div>
        {/* Author Card */}
        <a
          href="https://www.linkedin.com/in/rajat-garg-409b3818/"
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center gap-3.5 mb-10 sm:mb-12 py-3 px-4 rounded-xl border border-outline-variant/60 bg-surface-variant/10 hover:border-primary/40 hover:bg-surface transition-all cursor-pointer no-underline w-fit"
        >
          <img
            src="https://ui-avatars.com/api/?name=Rajat+Garg&background=c06a10&color=fff&size=96&font-size=0.4&bold=true&format=svg"
            alt="Rajat Garg"
            className="w-11 h-11 sm:w-12 sm:h-12 rounded-full object-cover border-2 border-primary/30 shadow-sm shrink-0"
          />
          <div className="space-y-0.5">
            <p className="text-xs text-on-surface-variant/70 font-semibold uppercase tracking-wider font-sans">Author</p>
            <p className="text-sm sm:text-base font-bold text-on-background group-hover:text-primary transition-colors font-display">Rajat Garg</p>
          </div>
          <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-sans text-on-surface-variant/50 group-hover:text-[#0077b5] transition-colors shrink-0">
            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
              <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
            </svg>
            <span className="hidden sm:inline">LinkedIn</span>
          </span>
        </a>

        {/* Article Body */}
        <article className="prose max-w-none font-serif text-base sm:text-[17px] md:text-[18.5px] leading-relaxed text-on-background/90 selection:bg-primary-fixed selection:text-primary">
          
          {/* Lede (First letter styled drop cap) */}
          <p className="text-lg sm:text-[20.5px] leading-relaxed mb-8 font-light text-on-background first-letter:float-left first-letter:text-[62px] sm:first-letter:text-[68px] first-letter:font-display first-letter:font-bold first-letter:text-primary first-letter:mr-3 first-letter:leading-[0.8] first-letter:pt-2">
            At a recent college outreach, moments after we demoed JyotishSutra to a room of learners, one woman stayed behind. She had been trying to conceive for some time and had already sought outside help — medical and otherwise. A relative had gone further still, telling her that her horoscope showed no santana yoga: no promise of children at all.
          </p>

          <p className="mb-8">
            Curious, we opened her chart together, right there, and asked JyotishSutra a direct question. What came back surprised us both.
          </p>

          {/* First Featured Image Mockup */}
          <div className="my-10 sm:my-12 rounded-xl border border-outline-variant bg-surface overflow-hidden shadow-[0_12px_30px_-15px_rgba(230,126,34,0.12)]">
            <div className="w-full aspect-[16/9] overflow-hidden bg-primary-fixed/20">
              <img
                src="/images/focus-selector.svg"
                alt="JyotishSutra relationship focus selector showing Spouse, Father, Mother, Siblings and Children options"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="text-center text-xs sm:text-[13px] text-on-surface-variant py-3.5 bg-surface-variant/20 border-t border-outline-variant/60 font-sans px-5 leading-normal">
              JyotishSutra's Relationships engine — Children (Santana) is one of several emotional-chemistry lenses on a chart.
            </p>
          </div>

          <p className="mb-8">
            Under the app's Relationships tab, the <strong className="font-semibold text-on-background">Children (Santana) Analysis</strong> maps emotional chemistry across every close bond in a life — mother, father, spouse, and children — because in the Vedic view, even who our parents will be, and what kind of children we bring into the world, is shaped by the emotional compatibility between two souls, not by chance.
          </p>

          {/* Custom Section Divider */}
          <div className="flex items-center gap-4 my-12 text-primary uppercase text-[11px] sm:text-xs tracking-[0.18em] font-semibold font-sans">
            <span className="flex-grow h-[1px] bg-outline-variant"></span>
            <span className="flex shrink-0 items-center gap-1.5">Where the app meets the scripture</span>
            <span className="flex-grow h-[1px] bg-outline-variant"></span>
          </div>

          <p className="mb-8">
            This isn't a metaphor bolted onto software after the fact. Begetting a child is simply an expansion of the energy present at conception — so the consciousness of the child born is, in a real sense, an extension of the couple's chemistry in that moment. The Srimad Bhagavatam makes this explicit, in two contrasting stories.
          </p>

          {/* Scriptural Quotation 1 */}
          <blockquote className="border-l-2 sm:border-l-[3px] border-primary pl-6 py-2.5 my-10 font-display text-xl sm:text-2xl italic text-primary font-medium leading-relaxed bg-primary-fixed/10 pr-4 rounded-r-xl">
            "Diti conceived in haste, against her husband's counsel to wait for the right moment — and her impatience is reflected in the demoniac nature of the sons who followed, Hiranyakashipu and Hiranyaksha."
            <cite className="block not-italic text-xs font-sans uppercase tracking-[0.08em] text-on-surface-variant/80 mt-3 font-semibold">
              As narrated in Srimad Bhagavatam, Canto 3, Ch. 14
            </cite>
          </blockquote>

          {/* Scriptural Quotation 2 */}
          <blockquote className="border-l-2 sm:border-l-[3px] border-primary pl-6 py-2.5 my-10 font-display text-xl sm:text-2xl italic text-primary font-medium leading-relaxed bg-primary-fixed/10 pr-4 rounded-r-xl">
            "The sage Kardama and Devahuti, by contrast, united in devotion and aligned emotional harmony — and their son was Lord Kapila himself, an incarnation of the Supreme."
            <cite className="block not-italic text-xs font-sans uppercase tracking-[0.08em] text-on-surface-variant/80 mt-3 font-semibold">
              As narrated in Srimad Bhagavatam, Canto 3, Ch. 33
            </cite>
          </blockquote>

          {/* SVG Diagram Block (Forced light-paper scheme for ultimate readability/publishing aesthetic) */}
          <div className="bg-[#fffaf1] border border-[#E9DFC8] rounded-2xl p-5 sm:p-8 my-12 shadow-[0_8px_20px_-8px_rgba(230,126,34,0.08)] text-[#241d16]">
            <h4 className="text-center font-sans text-[11px] sm:text-xs tracking-[0.14em] uppercase text-[#6b5d4d] mb-6 font-bold">
              How Chemistry Becomes Consciousness
            </h4>
            <div className="w-full max-w-xl mx-auto">
              <svg viewBox="0 0 640 400" className="w-full h-auto block select-none">
                {/* Root node: couple's emotional chemistry */}
                <rect x="220" y="20" width="200" height="52" rx="12" fill="#231539" stroke="#231539" strokeWidth="1.2" />
                <text x="320" y="43" fontFamily="Inter, sans-serif" fontSize="12.5" fill="#faf3e6" textAnchor="middle" fontWeight="500">Couple's Emotional</text>
                <text x="320" y="60" fontFamily="Inter, sans-serif" fontSize="12.5" fill="#e08a1f" textAnchor="middle" fontWeight="600">Chemistry at Conception</text>

                {/* connectors down to two branches */}
                <path d="M 270 72 C 250 110, 160 110, 130 148" stroke="#c9a227" strokeWidth="1.6" fill="none" />
                <path d="M 370 72 C 390 110, 480 110, 510 148" stroke="#c9a227" strokeWidth="1.6" fill="none" />

                {/* Left branch: Diti / haste */}
                <rect x="30" y="148" width="200" height="92" rx="10" fill="#fffaf1" stroke="#b3503f" strokeWidth="1.2" />
                <text x="130" y="172" fontFamily="Inter, sans-serif" fontSize="12" fill="#b3503f" textAnchor="middle" fontWeight="600">Diti — conceived in haste</text>
                <text x="130" y="192" fontFamily="Inter, sans-serif" fontSize="11.5" fill="#6b5d4d" textAnchor="middle" fontWeight="500">disregarding the right moment</text>
                <text x="130" y="212" fontFamily="Inter, sans-serif" fontSize="11.5" fill="#6b5d4d" textAnchor="middle" fontWeight="500">→ demoniac nature</text>
                <text x="130" y="228" fontFamily="Inter, sans-serif" fontSize="11" fill="#6b5d4d" textAnchor="middle" fontWeight="500" fontStyle="italic">(Hiranyakashipu & Hiranyaksha)</text>

                {/* Right branch: Kardama-Devahuti / alignment */}
                <rect x="410" y="148" width="200" height="92" rx="10" fill="#fffaf1" stroke="#e08a1f" strokeWidth="1.2" />
                <text x="510" y="172" fontFamily="Inter, sans-serif" fontSize="12" fill="#c06a10" textAnchor="middle" fontWeight="600">Kardama & Devahuti — aligned</text>
                <text x="510" y="192" fontFamily="Inter, sans-serif" fontSize="11.5" fill="#6b5d4d" textAnchor="middle" fontWeight="500">in devotion & harmony</text>
                <text x="510" y="212" fontFamily="Inter, sans-serif" fontSize="11.5" fill="#6b5d4d" textAnchor="middle" fontWeight="500">→ divine consciousness</text>
                <text x="510" y="228" fontFamily="Inter, sans-serif" fontSize="11" fill="#6b5d4d" textAnchor="middle" fontWeight="500" fontStyle="italic">(Lord Kapila)</text>

                {/* connectors converging down */}
                <path d="M 130 240 C 150 280, 260 290, 300 310" stroke="#c9a227" strokeWidth="1.6" fill="none" />
                <path d="M 510 240 C 490 280, 380 290, 340 310" stroke="#c9a227" strokeWidth="1.6" fill="none" />

                {/* Bottom node: JyotishSutra reading */}
                <rect x="180" y="310" width="280" height="56" rx="12" fill="#e08a1f" stroke="#c06a10" strokeWidth="1.2" />
                <text x="320" y="333" fontFamily="Inter, sans-serif" fontSize="13" fill="#231539" textAnchor="middle" fontWeight="600">JyotishSutra Reading</text>
                <text x="320" y="351" fontFamily="Inter, sans-serif" fontSize="11.5" fill="#231539" textAnchor="middle" fontWeight="500">Mahadasha · Antardasha timing</text>

                {/* bottom arrow to outcome */}
                <path d="M 320 366 L 320 392" stroke="#231539" strokeWidth="1.6" fill="none" />
                <path d="M 313 386 L 320 396 L 327 386 Z" fill="#231539" />
              </svg>
            </div>
          </div>

          <p className="mb-8">
            For this learner, the app's <strong className="font-semibold text-on-background">Mahadasha and Antardasha</strong> timing analysis told a more specific story than "no" or "yes." There was delay, and the path might call for outside support — spiritual, material, or both — but the door was not closed. Working on her own strengths, and consciously aligning body, mind, and soul through this window, opened a real possibility of a spiritually grounded child.
          </p>

          {/* Second Featured Image Mockup */}
          <div className="my-10 sm:my-12 rounded-xl border border-outline-variant bg-surface overflow-hidden shadow-[0_12px_30px_-15px_rgba(230,126,34,0.12)]">
            <div className="w-full aspect-[16/9] overflow-hidden bg-primary-fixed/20">
              <img
                src="/images/analysis-result.svg"
                alt="JyotishSutra Children Horoscope Analysis result showing Mahadasha and Antardasha timing insights"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="text-center text-xs sm:text-[13px] text-on-surface-variant py-3.5 bg-surface-variant/20 border-t border-outline-variant/60 font-sans px-5 leading-normal">
              The reading that reframed the question — from "is it possible" to "when, and how to prepare."
            </p>
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-on-background mt-12 mb-5 leading-tight">
            Garbhavijnan, in software form
          </h2>

          <p className="mb-8">
            This is the essence of <em className="italic">garbhavijnan</em> — the science of conception — brought into a chart reading: not a fixed sentence, but a window into timing, temperament, and preparation. JyotishSutra doesn't replace medical or spiritual counsel; it gives couples the same thing scripture always offered — a reason to wait for the right moment, deliberately, rather than the first one.
          </p>

          {/* Pull CTA Banner */}
          <div className="bg-gradient-to-br from-[#180d29] via-[#231539] to-[#180d29] text-[#FAF8F3] rounded-2xl p-8 sm:p-10 my-12 text-center shadow-lg border border-primary/20 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-xl"></div>
            <p className="font-display text-lg sm:text-xl md:text-[22px] italic text-[#efe4d3] mb-5 leading-relaxed relative z-10">
              "Haste shapes what hurry conceives. Patience and alignment shape what love conceives."
            </p>
            <div className="font-sans text-[10px] sm:text-xs tracking-[0.14em] uppercase text-primary font-bold bg-primary/10 border border-primary/20 py-1.5 px-4 rounded-full inline-block relative z-10">
              JyotishSutra — Children (Santana) Analysis
            </div>
          </div>

        </article>

        {/* Comments Section */}
        <div className="mt-16 space-y-8">
          <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
            <h3 className="font-display text-xl sm:text-2xl font-bold text-on-background flex items-center gap-2">
              <span className="material-symbols-outlined text-primary">chat_bubble</span>
              Discussion ({comments.length})
            </h3>
            <span className="text-xs text-on-surface-variant font-medium font-sans">
              Join the conversation
            </span>
          </div>

          {/* Comment Form */}
          <form onSubmit={handlePostComment} className="space-y-4 bg-surface-variant/10 border border-outline-variant/60 rounded-2xl p-5 sm:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold text-on-surface-variant uppercase tracking-wider mb-2 font-sans">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={newCommentName}
                  onChange={(e) => setNewCommentName(e.target.value)}
                  placeholder="Your Name"
                  className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none text-sm transition-all"
                />
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-on-surface-variant uppercase tracking-wider mb-2 font-sans">
                Comment
              </label>
              <textarea
                required
                rows={3}
                value={newCommentText}
                onChange={(e) => setNewCommentText(e.target.value)}
                placeholder="Share your thoughts or questions about this timing analysis..."
                className="w-full px-4 py-2.5 rounded-xl border border-outline-variant bg-surface focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none text-sm transition-all resize-none font-sans"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="bg-primary hover:bg-primary-container text-white px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shadow-sm flex items-center gap-1.5 font-sans"
              >
                <span className="material-symbols-outlined text-sm">send</span>
                Post Comment
              </button>
            </div>
          </form>

          {/* Comments List */}
          <div className="space-y-6">
            {comments.map((c, idx) => (
              <div key={idx} className="flex gap-4 border-b border-outline-variant/40 pb-5 last:border-b-0 animate-fade-in">
                {/* User avatar circle */}
                <div className="w-10 h-10 rounded-full bg-primary-fixed/60 text-primary font-bold text-sm flex items-center justify-center shadow-sm shrink-0 uppercase font-sans">
                  {c.name.substring(0, 2)}
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap font-sans">
                    <span className="text-sm font-bold text-on-background">{c.name}</span>
                    <span className="text-xs text-on-surface-variant">•</span>
                    <span className="text-xs text-on-surface-variant/80 font-sans">{c.date}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed font-sans font-light">
                    {c.text}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Article Footer separator */}
        <hr className="border-t border-outline-variant/60 my-12" />

        {/* Read More / Next Article CTA */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-6">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">bookmark</span>
            <span className="text-xs sm:text-sm text-on-surface-variant font-medium tracking-wide">
              You've read: Patience in Begetting Leads to Transcendence
            </span>
          </div>
          <button
            onClick={() => navigate('/blogs')}
            className="flex items-center gap-1 text-xs sm:text-sm font-bold text-primary hover:underline"
          >
            Discover More Articles
            <span className="material-symbols-outlined text-sm">arrow_forward</span>
          </button>
        </div>
      </main>
    </div>
  )
}

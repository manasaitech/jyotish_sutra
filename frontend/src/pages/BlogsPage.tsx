import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import usePageSEO from '../hooks/usePageSEO'
import { blogArticles } from '../config/blogsData'

interface BlogsPageProps {
  onNavigateBack: () => void
}

export default function BlogsPage({ onNavigateBack }: BlogsPageProps) {
  usePageSEO()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  const navigate = useNavigate()

  return (
    <div className="relative min-h-screen">
      {/* Decorative Motifs */}
      <div className="fixed top-20 left-10 w-64 h-64 opacity-[0.04] pointer-events-none hidden md:block">
        <svg className="text-primary" fill="none" stroke="currentColor" viewBox="0 0 100 100">
          <path d="M50 10 C 60 40, 90 50, 50 90 C 10 50, 40 40, 50 10" strokeWidth="0.5" />
          <circle cx="50" cy="50" r="5" strokeWidth="0.5" />
        </svg>
      </div>

      <div className="fixed bottom-20 right-10 w-64 h-64 opacity-[0.04] pointer-events-none hidden md:block">
        <svg className="text-primary" fill="none" stroke="currentColor" viewBox="0 0 100 100">
          <path d="M50 10 C 60 40, 90 50, 50 90 C 10 50, 40 40, 50 10" strokeWidth="0.5" />
          <circle cx="50" cy="50" r="5" strokeWidth="0.5" />
        </svg>
      </div>

      {/* Spacer to clear header */}
      <div className="h-6" />

      {/* ═══════════════════════════════════════════════ */}
      {/* BREADCRUMB BANNER (JyotishaSutra Theme)            */}
      {/* ═══════════════════════════════════════════════ */}
      <section className="border-b border-outline-variant/60 py-12 sm:py-16 bg-primary-fixed/20">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-primary mb-3">Blogs</h1>
          <div className="flex items-center justify-center gap-2 text-on-surface-variant text-xs sm:text-sm uppercase tracking-[0.2em] font-semibold">
            <span className="cursor-pointer hover:text-primary transition-colors" onClick={onNavigateBack}>Home</span>
            <span className="text-primary text-xs">✶</span>
            <span className="text-on-surface-variant/80 font-bold">Blogs</span>
          </div>
        </div>
      </section>


      {/* ═══════════════════════════════════════════════ */}
      {/* BLOGS LISTING GRID                               */}
      {/* ═══════════════════════════════════════════════ */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        {blogArticles.length === 0 ? (
          <div className="text-center py-12">
            <span className="material-symbols-outlined text-4xl text-on-surface-variant/60">menu_book</span>
            <p className="mt-2 text-on-surface-variant">Check back soon for new articles!</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 sm:gap-10">
            {blogArticles.map((article) => (
              <article
                key={article.slug}
                onClick={() => navigate(`/blogs/${article.slug}`)}
                className="celestial-card flex flex-col justify-between rounded-2xl border border-outline-variant/60 bg-surface/50 hover:bg-surface hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer group overflow-hidden"
              >
                <div className="flex flex-col">
                  {/* Featured Image */}
                  <div className="w-full aspect-[16/10] overflow-hidden bg-primary-fixed/20 border-b border-outline-variant/40 relative">
                    <img
                      src={article.featuredImage}
                      alt={article.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                    />
                    <div className="absolute top-3 left-3">
                      <span className="text-[10px] sm:text-xs font-bold text-primary bg-surface/90 backdrop-blur px-2.5 py-1 rounded-md border border-primary/20 shadow-sm uppercase tracking-wide">
                        {article.category}
                      </span>
                    </div>
                  </div>

                  {/* Card Content */}
                  <div className="p-5 sm:p-6 flex flex-col">
                    {/* Date and Read Time */}
                    <div className="flex items-center gap-2 text-[11px] sm:text-xs text-on-surface-variant font-medium tracking-wide mb-3">
                      <span>{article.publishDate}</span>
                      <span className="text-primary-container">•</span>
                      <span>{article.readTime}</span>
                    </div>

                    {/* Title */}
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-on-background mb-3 group-hover:text-primary transition-colors line-clamp-2 leading-tight">
                      {article.italicTitle ? (
                        <>
                          {article.title.replace(article.italicTitle, '')}
                          <span className="italic font-medium">{article.italicTitle}</span>
                        </>
                      ) : (
                        article.title
                      )}
                    </h3>

                    {/* Excerpt */}
                    <p className="text-on-surface-variant text-xs sm:text-sm font-sans line-clamp-3 leading-relaxed">
                      {article.excerpt}
                    </p>
                  </div>
                </div>

                {/* Footer / CTA */}
                <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-outline-variant/40 flex items-center justify-between mt-auto">
                  <div className="flex flex-col">
                    <span className="text-[10px] text-on-surface-variant/70 tracking-wider uppercase font-semibold">Author</span>
                    <span className="text-xs text-on-background font-medium font-sans">{article.author}</span>
                  </div>
                  <span className="flex items-center gap-1 text-xs font-bold text-primary group-hover:underline">
                    Read Article
                    <span className="material-symbols-outlined text-sm transition-transform group-hover:translate-x-0.5">
                      arrow_right_alt
                    </span>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

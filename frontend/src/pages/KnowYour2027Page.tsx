import { Link } from 'react-router-dom'
import KnowYour2027Experience from '../components/year2027/KnowYour2027Experience'
import { useDesign } from '../context/DesignContext'
import { getBrandLogoSrc, isBentoDesign } from '../designs/registry'
import usePageSEO from '../hooks/usePageSEO'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000'
    : 'https://jyotishasutrabackend.onrender.com')

export default function KnowYour2027Page({ standalone = false }: { standalone?: boolean }) {
  usePageSEO()
  const { activeDesign } = useDesign()
  const isBento = isBentoDesign(activeDesign)

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        backgroundColor: isBento ? 'var(--d2-bg-page)' : 'var(--color-background)',
      }}
    >
      {standalone && (
        <header
          className="sticky top-0 z-40 w-full border-b backdrop-blur-md"
          style={{
            backgroundColor: isBento ? 'rgba(255, 253, 247, 0.88)' : 'rgba(255, 251, 245, 0.9)',
            borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
          }}
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
            <Link
              to="/"
              className="flex items-center gap-2 font-display text-lg sm:text-xl font-bold italic tracking-tight no-underline"
              style={{ color: isBento ? 'var(--d2-primary)' : 'var(--color-primary)' }}
            >
              <img
                src={getBrandLogoSrc(activeDesign)}
                alt="JyotishaSutra AI"
                className="w-8 h-8 object-contain rounded-xl shrink-0"
              />
              <span>JyotishaSutra AI</span>
            </Link>

            <div className="flex items-center gap-2.5">
              <span
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold"
                style={{
                  backgroundColor: isBento ? 'var(--d2-bg-subtle)' : 'var(--color-primary-fixed)',
                  color: isBento ? 'var(--d2-primary)' : 'var(--color-primary)',
                }}
              >
                <span className="material-symbols-outlined text-xs">verified_user</span>
                <span>No Login Required</span>
              </span>
              <Link
                to="/"
                className="px-3 py-1.5 rounded-full text-xs font-bold border no-underline transition-colors"
                style={{
                  borderColor: isBento ? 'var(--d2-border)' : 'var(--color-outline-variant)',
                  color: isBento ? 'var(--d2-text-main)' : 'var(--color-on-surface)',
                  backgroundColor: '#FFFFFF',
                }}
              >
                Home
              </Link>
            </div>
          </div>
        </header>
      )}

      <div className="flex-1 py-6 sm:py-10 px-4 sm:px-6">
        <KnowYour2027Experience apiBaseUrl={API_BASE_URL} />
      </div>
    </div>
  )
}

import KnowYour2027Experience from '../components/year2027/KnowYour2027Experience'
import { useDesign } from '../context/DesignContext'
import { isBentoDesign } from '../designs/registry'
import usePageSEO from '../hooks/usePageSEO'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000'
    : 'https://jyotishasutrabackend.onrender.com')

export default function KnowYour2027Page() {
  usePageSEO()
  const { activeDesign } = useDesign()
  const isBento = isBentoDesign(activeDesign)

  return (
    <div
      className="min-h-[85vh] py-6 sm:py-10 px-4 sm:px-6"
      style={{
        backgroundColor: isBento ? 'var(--d2-bg-page)' : 'var(--color-background)',
      }}
    >
      <KnowYour2027Experience apiBaseUrl={API_BASE_URL} />
    </div>
  )
}

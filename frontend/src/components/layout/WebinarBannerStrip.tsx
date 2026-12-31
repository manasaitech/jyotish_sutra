import { useState } from 'react'
import WebinarRegistrationModal from './WebinarRegistrationModal'
import { useDesign } from '../../context/DesignContext'
import { isBentoDesign } from '../../designs/registry'

export default function WebinarBannerStrip() {
  const [isWebinarModalOpen, setIsWebinarModalOpen] = useState(false)
  const { activeDesign } = useDesign()
  const isDesign2 = isBentoDesign(activeDesign)

  return (
    <>
      <div
        className={
          isDesign2
            ? 'py-2 px-3 sm:px-6 md:px-10 flex flex-row justify-between items-center select-none shrink-0 gap-4 w-full border-b'
            : 'bg-[#2D1B10] text-white border-b border-[#3C2518] py-1.5 sm:py-2 px-3 sm:px-6 md:px-10 flex flex-row justify-between items-center select-none shrink-0 gap-4 w-full'
        }
        style={
          isDesign2
            ? {
                backgroundColor: 'var(--d2-bg-ai)',
                borderColor: 'var(--d2-border)',
                color: 'var(--d2-text-main)',
              }
            : undefined
        }
      >
        {/* Left side / Live pulsing text */}
        <div className="flex items-center gap-2 text-xs min-w-0">
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <span className={`font-semibold truncate ${isDesign2 ? '' : 'text-white/95'}`}>
            Attend live webinar:{' '}
            <span
              className={isDesign2 ? 'font-bold' : 'text-amber-400 font-bold'}
              style={isDesign2 ? { color: 'var(--d2-primary)' } : undefined}
            >
              Vedic Astrology Masterclass
            </span>{' '}
            next Sunday!
          </span>
          <button
            onClick={() => setIsWebinarModalOpen(true)}
            className={
              isDesign2
                ? 'ml-1 sm:ml-2 text-xs uppercase font-bold tracking-wider cursor-pointer underline underline-offset-2 transition-colors shrink-0'
                : 'ml-1 sm:ml-2 font-display text-[9px] sm:text-[10px] uppercase font-bold tracking-widest text-amber-300 hover:text-amber-400 cursor-pointer underline underline-offset-2 transition-colors shrink-0'
            }
            style={isDesign2 ? { color: 'var(--d2-primary)' } : undefined}
          >
            Join
          </button>
        </div>

        {/* Right side / Webinar Pass Pill + Community Social Icons */}
        <div className="flex items-center gap-3 sm:gap-6 shrink-0">
          <button
            onClick={() => setIsWebinarModalOpen(true)}
            className={
              isDesign2
                ? 'font-bold text-xs tracking-wide px-3.5 py-1 rounded-full border transition-all cursor-pointer flex items-center gap-1 shrink-0'
                : 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-extrabold text-[9px] sm:text-[10px] tracking-wider uppercase px-2.5 py-0.5 sm:py-1 rounded-full border border-amber-400/25 transition-all cursor-pointer shadow-sm flex items-center gap-1 shrink-0'
            }
            style={
              isDesign2
                ? {
                    backgroundColor: 'var(--d2-accent)',
                    borderColor: 'var(--d2-accent-border)',
                    color: 'var(--d2-text-main)',
                  }
                : undefined
            }
          >
            <span className="material-symbols-outlined text-xs font-extrabold" style={{ fontVariationSettings: "'FILL' 1" }}>
              confirmation_number
            </span>
            Webinar Pass
          </button>
          
          <div className={`hidden sm:flex items-center gap-2.5 text-xs ${isDesign2 ? '' : 'text-white/60 text-[10px]'}`}>
            <span>Join Community:</span>
            <div className={`flex items-center gap-2.5 ${isDesign2 ? '' : 'text-white/70'}`}>
              <a href="https://www.youtube.com/@JyotishaSutra" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors" title="YouTube">
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M23.498 6.163a3.003 3.003 0 0 0-2.11-2.11C19.522 3.52 12 3.52 12 3.52s-7.522 0-9.388.533a3.003 3.003 0 0 0-2.11 2.11C0 8.028 0 12 0 12s0 3.972.502 5.837a3.003 3.003 0 0 0 2.11 2.11C4.478 20.48 12 20.48 12 20.48s7.522 0 9.388-.533a3.003 3.003 0 0 0 2.11-2.11C24 15.972 24 12 24 12s0-3.972-.502-5.837zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                </svg>
              </a>
              <a href="https://x.com/jyotishasutra" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors" title="X (Twitter)">
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
              </a>
              <a href="https://www.linkedin.com/showcase/jyotisha-sutra/posts/?feedView=all" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors" title="LinkedIn">
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
                </svg>
              </a>
            </div>
          </div>
        </div>
      </div>

      <WebinarRegistrationModal
        isOpen={isWebinarModalOpen}
        onClose={() => setIsWebinarModalOpen(false)}
      />
    </>
  )
}

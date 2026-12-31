import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'

export default function Footer() {
  const { user } = useAuth()

  return (
    <footer className="w-full py-10 sm:py-16 bg-surface-variant/40 border-t border-outline-variant">
      <div className="flex flex-col md:flex-row justify-between items-center px-4 sm:px-6 md:px-10 gap-6 sm:gap-8 max-w-7xl mx-auto">
        {/* Brand + ISS */}
        <div className="flex flex-col items-center md:items-start gap-2">
          <Link
            to={user ? '/dashboard' : '/'}
            className="font-display text-2xl sm:text-3xl text-primary font-bold italic tracking-tight cursor-pointer no-underline"
          >
            JyotishaSutra AI
          </Link>
          <p className="text-[11px] sm:text-xs tracking-[0.12em] uppercase text-on-surface-variant text-center md:text-left">
            © 2026 JyotishaSutra AI. All Rights Reserved.
            <span className="block mt-1">
              Supported by{' '}
              <a
                href="https://manasai.tech"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline font-bold"
              >
                manasai.tech
              </a>{' '}
              and{' '}
              <a
                href="https://issdelhi.org"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline font-bold"
              >
                issdelhi.org
              </a>
            </span>
          </p>
        </div>

        {/* Quick links */}
        <div className="flex flex-wrap justify-center gap-4 sm:gap-6">
          <Link
            to={user ? '/dashboard' : '/'}
            className="text-on-surface-variant hover:text-primary transition-colors text-[11px] sm:text-xs tracking-[0.12em] uppercase no-underline font-semibold"
          >
            {user ? 'Dashboard' : 'Home'}
          </Link>
          <Link
            to="/2027"
            className="text-on-surface-variant hover:text-primary transition-colors text-[11px] sm:text-xs tracking-[0.12em] uppercase no-underline font-semibold"
          >
            2027 Report
          </Link>
          <Link
            to="/pricing"
            className="text-on-surface-variant hover:text-primary transition-colors text-[11px] sm:text-xs tracking-[0.12em] uppercase no-underline font-semibold"
          >
            Pricing
          </Link>
          <Link
            to="/contact"
            className="text-on-surface-variant hover:text-primary transition-colors text-[11px] sm:text-xs tracking-[0.12em] uppercase no-underline font-semibold"
          >
            Contact
          </Link>
          <Link
            to="/blogs"
            className="text-on-surface-variant hover:text-primary transition-colors text-[11px] sm:text-xs tracking-[0.12em] uppercase no-underline font-semibold"
          >
            Blog
          </Link>
          <Link
            to="/privacy"
            className="text-on-surface-variant hover:text-primary transition-colors text-[11px] sm:text-xs tracking-[0.12em] uppercase no-underline"
          >
            Privacy
          </Link>
          <Link
            to="/terms"
            className="text-on-surface-variant hover:text-primary transition-colors text-[11px] sm:text-xs tracking-[0.12em] uppercase no-underline"
          >
            Terms
          </Link>
        </div>

        {/* Social icons */}
        <div className="flex gap-3 sm:gap-4 items-center">
          <a
            href="https://issdelhi.org"
            target="_blank"
            rel="noopener noreferrer"
            className="w-9 h-9 sm:w-10 sm:h-10 border border-outline-variant flex items-center justify-center hover:bg-primary hover:text-white text-on-surface-variant transition-all cursor-pointer rounded-xl"
            title="Visit ISS website"
          >
            <span className="material-symbols-outlined text-sm">public</span>
          </a>
          <Link
            to="/contact"
            className="w-9 h-9 sm:w-10 sm:h-10 border border-outline-variant flex items-center justify-center hover:bg-primary hover:text-white text-on-surface-variant transition-all cursor-pointer rounded-xl no-underline"
            title="Contact Us"
          >
            <span className="material-symbols-outlined text-sm">mail</span>
          </Link>
          <a
            href="https://www.youtube.com/@JyotishaSutra"
            target="_blank"
            rel="noopener noreferrer"
            className="w-9 h-9 sm:w-10 sm:h-10 border border-outline-variant flex items-center justify-center hover:bg-primary hover:text-white text-on-surface-variant transition-all cursor-pointer rounded-xl"
            title="YouTube"
          >
            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
              <path d="M23.498 6.163a3.003 3.003 0 0 0-2.11-2.11C19.522 3.52 12 3.52 12 3.52s-7.522 0-9.388.533a3.003 3.003 0 0 0-2.11 2.11C0 8.028 0 12 0 12s0 3.972.502 5.837a3.003 3.003 0 0 0 2.11 2.11C4.478 20.48 12 20.48 12 20.48s7.522 0 9.388-.533a3.003 3.003 0 0 0 2.11-2.11C24 15.972 24 12 24 12s0-3.972-.502-5.837zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
            </svg>
          </a>
          <a
            href="https://x.com/jyotishasutra"
            target="_blank"
            rel="noopener noreferrer"
            className="w-9 h-9 sm:w-10 sm:h-10 border border-outline-variant flex items-center justify-center hover:bg-primary hover:text-white text-on-surface-variant transition-all cursor-pointer rounded-xl"
            title="X (Twitter)"
          >
            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
            </svg>
          </a>
          <a
            href="https://www.linkedin.com/showcase/jyotisha-sutra/posts/?feedView=all"
            target="_blank"
            rel="noopener noreferrer"
            className="w-9 h-9 sm:w-10 sm:h-10 border border-outline-variant flex items-center justify-center hover:bg-primary hover:text-white text-on-surface-variant transition-all cursor-pointer rounded-xl"
            title="LinkedIn"
          >
            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
              <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
            </svg>
          </a>
        </div>
      </div>
    </footer>
  )
}

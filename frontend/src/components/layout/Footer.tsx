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
        <div className="flex flex-wrap justify-center gap-5 sm:gap-8">
          <Link
            to={user ? '/dashboard' : '/'}
            className="text-on-surface-variant hover:text-primary transition-colors text-[11px] sm:text-xs tracking-[0.12em] uppercase no-underline font-semibold"
          >
            {user ? 'Dashboard' : 'Home'}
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
        <div className="flex gap-4 sm:gap-6">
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
        </div>
      </div>
    </footer>
  )
}

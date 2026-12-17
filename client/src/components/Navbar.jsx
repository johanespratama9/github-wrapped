import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { useLanguage } from '../hooks/useLanguage.jsx';
import { COPY } from '../features/wrapped/recapCopy.js';
import AvatarImage from './AvatarImage.jsx';

export default function Navbar() {
  const { lang, toggleLang } = useLanguage();
  const { authenticated, user, oauthEnabled, logout } = useAuth();
  const t = COPY[lang];
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const currentYear = new Date().getUTCFullYear();
  const isHome = location.pathname === '/';
  const isPrivacy = location.pathname === '/privacy';

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-base)]">
      <a href="#main-content" className="skip-link">
        {lang === 'id' ? 'Lompat ke konten utama' : 'Skip to main content'}
      </a>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center gap-2.5 text-lg font-extrabold tracking-tight text-[var(--ink)]"
        >
          <span
            className="grid h-6 w-6 grid-cols-2 grid-rows-2 gap-0.5"
            aria-hidden="true"
          >
            <span className="rounded-[2px] bg-[#164631]" />
            <span className="rounded-[2px] bg-[#3DDC84]" />
            <span className="rounded-[2px] bg-[#2EB36C]" />
            <span className="rounded-[2px] bg-[#1C2320]" />
          </span>
          <span>{t.brand}</span>
          <span className="font-mono-data text-xs font-medium text-[var(--accent-text)]">
            {currentYear}
          </span>
        </Link>

        <nav aria-label={lang === 'id' ? 'Navigasi utama' : 'Main navigation'} className="hidden items-center gap-2 md:flex">
          <Link
            to="/"
            className={`btn-ghost text-sm ${isHome ? 'text-[var(--ink)] underline decoration-[var(--accent)] decoration-2 underline-offset-8' : ''}`}
          >
            {t.nav.home}
          </Link>
          <Link
            to="/privacy"
            className={`btn-ghost text-sm ${isPrivacy ? 'text-[var(--ink)] underline decoration-[var(--accent)] decoration-2 underline-offset-8' : ''}`}
          >
            {t.nav.privacy}
          </Link>
          <button
            type="button"
            onClick={toggleLang}
            aria-label={t.nav.switchLangLabel}
            className="btn-ghost font-mono-data text-xs"
          >
            {t.nav.switchLang}
          </button>

          {authenticated && user ? (
            <div className="ml-2 flex items-center gap-2 border-l border-[var(--border-subtle)] pl-3">
              <Link
                to={`/u/${encodeURIComponent(user.login)}/${currentYear}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--bg-elevated)]"
              >
                <AvatarImage src={user.avatarUrl} name={user.name || user.login} size={28} />
                <span>@{user.login}</span>
              </Link>
              <button
                type="button"
                onClick={logout}
                className="btn-ghost text-sm"
                aria-label={t.nav.logout}
              >
                <LogOut size={16} aria-hidden="true" />
                <span>{t.nav.logout}</span>
              </button>
            </div>
          ) : oauthEnabled ? (
            <a href="/api/auth/github" className="btn-secondary ml-2 text-sm">
              {t.nav.login}
            </a>
          ) : null}
        </nav>

        <div className="flex items-center gap-1 md:hidden">
          <button
            type="button"
            onClick={toggleLang}
            aria-label={t.nav.switchLangLabel}
            className="btn-ghost font-mono-data min-w-[44px] text-xs"
          >
            {t.nav.switchLang}
          </button>
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? (lang === 'id' ? 'Tutup menu' : 'Close menu') : (lang === 'id' ? 'Buka menu' : 'Open menu')}
            className="btn-ghost min-w-[44px] gap-1.5 text-sm"
          >
            {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
            <span>Menu</span>
          </button>
        </div>
      </div>

      {menuOpen && (
        <div
          id="mobile-nav-drawer"
          className="border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-4 md:hidden"
        >
          <nav aria-label={lang === 'id' ? 'Navigasi seluler' : 'Mobile navigation'} className="flex flex-col gap-2">
            <Link
              to="/"
              className={`inline-flex min-h-[44px] items-center rounded-lg px-3 text-base font-semibold ${isHome ? 'bg-[var(--bg-elevated)] text-[var(--accent-text)]' : 'text-[var(--ink)]'}`}
            >
              {t.nav.home}
            </Link>
            <Link
              to="/privacy"
              className={`inline-flex min-h-[44px] items-center rounded-lg px-3 text-base font-semibold ${isPrivacy ? 'bg-[var(--bg-elevated)] text-[var(--accent-text)]' : 'text-[var(--ink)]'}`}
            >
              {t.nav.privacy}
            </Link>
            {authenticated && user ? (
              <>
                <Link
                  to={`/u/${encodeURIComponent(user.login)}/${currentYear}`}
                  className="inline-flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 text-base font-semibold text-[var(--ink)]"
                >
                  <AvatarImage src={user.avatarUrl} name={user.name || user.login} size={28} />
                  <span>@{user.login}</span>
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="btn-secondary mt-1 w-full justify-center text-sm"
                >
                  <LogOut size={16} aria-hidden="true" />
                  <span>{t.nav.logout}</span>
                </button>
              </>
            ) : oauthEnabled ? (
              <a href="/api/auth/github" className="btn-secondary mt-1 w-full justify-center text-sm">
                {t.nav.login}
              </a>
            ) : null}
          </nav>
        </div>
      )}
    </header>
  );
}

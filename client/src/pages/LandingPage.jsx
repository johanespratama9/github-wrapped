import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Lock } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { useLanguage } from '../hooks/useLanguage.jsx';
import { COPY } from '../features/wrapped/recapCopy.js';

const USERNAME_PATTERN = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export default function LandingPage() {
  const { lang } = useLanguage();
  const { authenticated, user, oauthEnabled, githubTokenConfigured } = useAuth();
  const t = COPY[lang].landing;
  const navigate = useNavigate();

  const currentYear = new Date().getUTCFullYear();
  const years = useMemo(() => {
    const list = [];
    for (let y = currentYear; y >= 2008; y -= 1) {
      list.push(y);
    }
    return list;
  }, [currentYear]);

  const [username, setUsername] = useState('');
  const [year, setYear] = useState(currentYear);
  const [includePrivate, setIncludePrivate] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = username.trim().replace(/^@+/, '');
    if (!USERNAME_PATTERN.test(cleaned)) {
      setErrorMsg(t.invalidUsername);
      return;
    }
    setErrorMsg('');
    navigate(`/u/${encodeURIComponent(cleaned)}/${year}`);
  };

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6 sm:pt-16 lg:px-8">
      <section className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start lg:gap-12">
        <div className="lg:col-span-7">
          <h1 className="max-w-2xl text-[clamp(2.1rem,5vw,3.6rem)] font-extrabold leading-[1.06] tracking-tight text-[var(--ink)]">
            {t.headline}
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--ink-muted)] sm:text-lg">
            {t.subtitle}
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-8 max-w-xl space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_132px]">
              <div>
                <label htmlFor="gh-username-input" className="mb-1.5 block text-sm font-semibold text-[var(--ink)]">
                  {t.usernameLabel}
                </label>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="font-mono-data pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[var(--ink-muted)]"
                  >
                    @
                  </span>
                  <input
                    id="gh-username-input"
                    type="text"
                    name="username"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder={t.usernamePlaceholder}
                    aria-invalid={Boolean(errorMsg)}
                    aria-describedby={errorMsg ? 'gh-username-error' : undefined}
                    className="font-mono-data min-h-[48px] w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-panel)] pl-8 pr-4 text-sm text-[var(--ink)] placeholder:text-[#8E9690]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="gh-year-select" className="mb-1.5 block text-sm font-semibold text-[var(--ink)]">
                  {t.yearLabel}
                </label>
                <select
                  id="gh-year-select"
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="font-mono-data min-h-[48px] w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-panel)] px-3 text-sm text-[var(--ink)]"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {errorMsg && (
              <p
                id="gh-username-error"
                role="alert"
                className="rounded-lg border border-[#7F1D1D] bg-[var(--error-bg)] px-3.5 py-2.5 text-sm text-[var(--error-ink)]"
              >
                {errorMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button type="submit" className="btn-primary px-6 text-base">
                <span>{t.submit}</span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
              {authenticated && user && (
                <Link
                  to={`/u/${encodeURIComponent(user.login)}/${year}`}
                  className="btn-secondary text-sm"
                >
                  {t.openMyWrapped} (@{user.login})
                </Link>
              )}
            </div>
          </form>

          <p className="font-mono-data mt-5 text-xs text-[var(--ink-muted)]">
            {githubTokenConfigured
              ? (lang === 'id'
                  ? 'Mode server: GraphQL publik aktif.'
                  : 'Server mode: public GraphQL active.')
              : (lang === 'id'
                  ? 'Mode server: Ringkasan Publik aktif (REST API + kalender kontribusi GitHub).'
                  : 'Server mode: Public Summary active (REST API + GitHub contribution grid).')}
          </p>
        </div>

        <aside className="surface-panel p-6 lg:col-span-5">
          <div className="flex items-center gap-2.5">
            <Lock size={18} className="text-[var(--accent-text)]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[var(--ink)]">{t.oauthTitle}</h2>
          </div>

          {authenticated && user ? (
            <div className="mt-3 space-y-3 text-sm text-[var(--ink-muted)]">
              <p>
                {t.loggedInNote} <strong className="font-mono-data text-[var(--ink)]">@{user.login}</strong>.
              </p>
              <Link
                to={`/u/${encodeURIComponent(user.login)}/${year}`}
                className="btn-primary w-full text-sm"
              >
                {t.openMyWrapped}
              </Link>
            </div>
          ) : oauthEnabled ? (
            <div className="mt-3 space-y-4">
              <p className="text-sm leading-relaxed text-[var(--ink-muted)]">{t.oauthReady}</p>
              <label className="flex min-h-[44px] items-center gap-2.5 text-sm text-[var(--ink)]">
                <input
                  type="checkbox"
                  checked={includePrivate}
                  onChange={(e) => setIncludePrivate(e.target.checked)}
                  className="h-4 w-4 accent-[#3DDC84]"
                />
                <span>{t.oauthPrivateCheck}</span>
              </label>
              <a
                href={`/api/auth/github?includePrivate=${includePrivate ? '1' : '0'}`}
                className="btn-secondary w-full text-sm"
              >
                {t.oauthButton}
              </a>
            </div>
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-[var(--ink-muted)]">{t.oauthDisabled}</p>
          )}
        </aside>
      </section>

      <section className="mt-16 border-t border-[var(--border-subtle)] pt-10">
        <h2 className="text-xl font-bold text-[var(--ink)]">{t.whatYouGetTitle}</h2>
        <div className="mt-6 divide-y divide-[var(--border-subtle)]">
          {t.items.map((item) => (
            <div
              key={item.title}
              className="grid grid-cols-1 gap-2 py-5 md:grid-cols-12 md:items-baseline md:gap-8"
            >
              <h3 className="text-base font-bold text-[var(--ink)] md:col-span-4">{item.title}</h3>
              <p className="text-sm leading-relaxed text-[var(--ink-muted)] md:col-span-8">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

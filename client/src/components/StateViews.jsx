import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CalendarX2, RotateCw } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage.jsx';
import { COPY } from '../features/wrapped/recapCopy.js';

export function LoadingState({ username, year }) {
  const { lang } = useLanguage();
  const t = COPY[lang].states;
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto flex max-w-2xl flex-col items-start gap-4 py-20"
    >
      <div className="flex items-center gap-3">
        <span
          className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent"
          aria-hidden="true"
        />
        <p className="text-lg font-semibold text-[var(--ink)]">
          {t.loadingWrapped} <span className="font-mono-data text-[var(--accent-text)]">@{username}</span> ({year})...
        </p>
      </div>
      <p className="text-sm text-[var(--ink-muted)]">{t.loadingSub}</p>
      <div className="mt-4 w-full space-y-3" aria-hidden="true">
        <div className="h-24 w-full rounded-xl bg-[var(--bg-panel)]" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="h-20 rounded-xl bg-[var(--bg-panel)]" />
          <div className="h-20 rounded-xl bg-[var(--bg-panel)]" />
          <div className="h-20 rounded-xl bg-[var(--bg-panel)]" />
        </div>
      </div>
    </div>
  );
}

export function EmptyWrappedState({ username, year, onBackHome }) {
  const { lang } = useLanguage();
  const t = COPY[lang].states;
  return (
    <section className="surface-panel mx-auto my-12 max-w-xl p-6 sm:p-8">
      <div className="flex items-center gap-3 text-[var(--warn-ink)]">
        <CalendarX2 size={24} aria-hidden="true" />
        <h2 className="text-xl font-bold text-[var(--ink)]">{t.emptyTitle}</h2>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--ink-muted)]">
        @{username} ({year}): {t.emptyBody}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        {onBackHome ? (
          <Link to="/" className="btn-primary text-sm">
            {t.backHome}
          </Link>
        ) : null}
      </div>
    </section>
  );
}

export function ErrorState({ code, message, resetAt, onRetry }) {
  const { lang } = useLanguage();
  const t = COPY[lang].states;
  const displayMessage = code === 'GITHUB_RATE_LIMITED' ? t.rateLimitMessage : message;
  return (
    <section
      role="alert"
      className="mx-auto my-12 max-w-xl rounded-xl border border-[#7F1D1D] bg-[var(--error-bg)] p-6 sm:p-8"
    >
      <div className="flex items-center gap-3 text-[var(--error-ink)]">
        <AlertCircle size={24} aria-hidden="true" />
        <h2 className="text-xl font-bold text-[var(--ink)]">{t.errorTitle}</h2>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--error-ink)]">{displayMessage}</p>
      {resetAt && (
        <p className="font-mono-data mt-2 text-xs text-[var(--ink-muted)]">
          {t.rateLimitResetLabel}: {new Date(resetAt).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US')}
        </p>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        {onRetry && (
          <button type="button" onClick={onRetry} className="btn-primary text-sm">
            <RotateCw size={16} aria-hidden="true" />
            <span>{t.retry}</span>
          </button>
        )}
        <Link to="/" className="btn-secondary text-sm">
          {t.backHome}
        </Link>
      </div>
    </section>
  );
}

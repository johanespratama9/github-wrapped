import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { useLanguage } from '../hooks/useLanguage.jsx';
import { COPY } from '../features/wrapped/recapCopy.js';

export default function ReadmeEmbedModal({ open, onClose, username, year }) {
  const { lang } = useLanguage();
  const t = COPY[lang].readmeModal;
  const [theme, setTheme] = useState('moss');
  const [copiedField, setCopiedField] = useState('');
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://gitwrap.senahoj.my.id';
  const cardPath = `/api/card/${encodeURIComponent(username)}.svg?year=${year}&theme=${theme}`;
  const cardUrl = `${origin}${cardPath}`;
  const profileUrl = `${origin}/u/${encodeURIComponent(username)}/${year}`;
  const markdownSnippet = `[![GitHub Wrapped ${year}](${cardUrl})](${profileUrl})`;
  const htmlSnippet = `<a href="${profileUrl}"><img src="${cardUrl}" alt="GitHub Wrapped ${year} for @${username}" width="840" /></a>`;

  const copyText = async (value, field) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(''), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="readme-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--border-control)] bg-[var(--bg-panel)] p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id="readme-modal-title" className="text-xl font-bold text-[var(--ink)]">
            {t.title}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="btn-ghost min-w-[44px] p-2"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTheme('moss')}
            aria-pressed={theme === 'moss'}
            className={theme === 'moss' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}
          >
            {t.themeMoss}
          </button>
          <button
            type="button"
            onClick={() => setTheme('paper')}
            aria-pressed={theme === 'paper'}
            className={theme === 'paper' ? 'btn-primary text-sm' : 'btn-secondary text-sm'}
          >
            {t.themePaper}
          </button>
        </div>

        <div className="mt-5 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-base)] p-3">
          <img
            src={cardPath}
            alt={t.previewAlt}
            width={840}
            height={400}
            className="h-auto w-full rounded"
          />
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[var(--ink-muted)]">{t.note}</p>

        <div className="mt-5 space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="readme-md-input" className="text-sm font-semibold text-[var(--ink)]">
                {t.markdownLabel}
              </label>
              <button
                type="button"
                onClick={() => copyText(markdownSnippet, 'md')}
                className="btn-secondary min-h-[44px] px-3.5 py-1.5 text-xs"
              >
                {copiedField === 'md' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                <span>{copiedField === 'md' ? t.copied : t.copyMarkdown}</span>
              </button>
            </div>
            <textarea
              id="readme-md-input"
              readOnly
              rows={2}
              value={markdownSnippet}
              className="font-mono-data w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-base)] p-3 text-xs text-[var(--ink)]"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="readme-html-input" className="text-sm font-semibold text-[var(--ink)]">
                {t.htmlLabel}
              </label>
              <button
                type="button"
                onClick={() => copyText(htmlSnippet, 'html')}
                className="btn-secondary min-h-[44px] px-3.5 py-1.5 text-xs"
              >
                {copiedField === 'html' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                <span>{copiedField === 'html' ? t.copied : t.copyHtml}</span>
              </button>
            </div>
            <textarea
              id="readme-html-input"
              readOnly
              rows={2}
              value={htmlSnippet}
              className="font-mono-data w-full rounded-lg border border-[var(--border-control)] bg-[var(--bg-base)] p-3 text-xs text-[var(--ink)]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

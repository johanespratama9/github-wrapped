import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../hooks/useLanguage.jsx';
import { COPY } from '../features/wrapped/recapCopy.js';

export default function PrivacyPolicyPage() {
  const { lang } = useLanguage();
  const t = COPY[lang].privacy;

  return (
    <main id="main-content" className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-extrabold tracking-tight text-[var(--ink)]">{t.title}</h1>
      <p className="font-mono-data mt-2 text-xs text-[var(--ink-muted)]">{t.updated}</p>

      <div className="mt-8 space-y-6">
        {t.sections.map((section) => (
          <section key={section.heading} className="border-t border-[var(--border-subtle)] pt-5">
            <h2 className="text-lg font-bold text-[var(--ink)]">{section.heading}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">{section.body}</p>
          </section>
        ))}
      </div>

      <div className="mt-10">
        <Link to="/" className="btn-secondary text-sm">
          {COPY[lang].states.backHome}
        </Link>
      </div>
    </main>
  );
}

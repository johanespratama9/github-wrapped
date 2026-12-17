import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { useLanguage } from '../hooks/useLanguage.jsx';

export default function AuthCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { refreshAuth } = useAuth();
  const { lang } = useLanguage();
  const [statusMessage, setStatusMessage] = useState(
    lang === 'id' ? 'Memverifikasi sesi GitHub...' : 'Verifying GitHub session...'
  );

  useEffect(() => {
    const status = params.get('status');
    const login = params.get('login');
    const reason = params.get('reason');
    const year = new Date().getUTCFullYear();

    let cancelled = false;
    async function finalize() {
      if (status === 'ok' && login) {
        await refreshAuth();
        if (!cancelled) {
          navigate(`/u/${encodeURIComponent(login)}/${year}`, { replace: true });
        }
        return;
      }
      if (!cancelled) {
        setStatusMessage(
          lang === 'id'
            ? `Autentikasi GitHub belum berhasil (${reason || 'unknown'}). Silakan coba kembali.`
            : `GitHub sign-in did not complete (${reason || 'unknown'}). Please try again.`
        );
      }
    }
    finalize();
    return () => {
      cancelled = true;
    };
  }, [params, navigate, refreshAuth, lang]);

  return (
    <main id="main-content" className="mx-auto max-w-xl px-4 py-20">
      <div className="surface-panel p-6 sm:p-8" role="status" aria-live="polite">
        <h1 className="text-xl font-bold text-[var(--ink)]">
          {lang === 'id' ? 'Status Masuk GitHub' : 'GitHub Sign-In Status'}
        </h1>
        <p className="mt-3 text-sm text-[var(--ink-muted)]">{statusMessage}</p>
        <div className="mt-6">
          <Link to="/" className="btn-secondary text-sm">
            {lang === 'id' ? 'Kembali ke beranda' : 'Back to home'}
          </Link>
        </div>
      </div>
    </main>
  );
}

import React from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './hooks/useAuth.jsx';
import { LanguageProvider, useLanguage } from './hooks/useLanguage.jsx';
import Navbar from './components/Navbar.jsx';
import LandingPage from './pages/LandingPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import StoryPage from './pages/StoryPage.jsx';
import AuthCallbackPage from './pages/AuthCallbackPage.jsx';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage.jsx';

function Footer() {
  const { lang } = useLanguage();
  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-base)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-xs text-[var(--ink-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <span className="font-mono-data">gitwrap.senahoj.my.id</span>
        <div className="flex flex-wrap items-center gap-4">
          <Link to="/" className="hover:text-[var(--ink)]">
            {lang === 'id' ? 'Beranda' : 'Home'}
          </Link>
          <Link to="/privacy" className="hover:text-[var(--ink)]">
            {lang === 'id' ? 'Privasi' : 'Privacy'}
          </Link>
        </div>
      </div>
    </footer>
  );
}

function NotFoundPage() {
  const { lang } = useLanguage();
  return (
    <main id="main-content" className="mx-auto max-w-xl px-4 py-20">
      <div className="surface-panel p-6 sm:p-8">
        <h1 className="text-2xl font-bold text-[var(--ink)]">
          {lang === 'id' ? 'Halaman tidak ditemukan' : 'Page not found'}
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          {lang === 'id'
            ? 'Tautan yang Anda buka tidak tersedia di GitWrap.'
            : 'The link you opened does not exist on GitWrap.'}
        </p>
        <div className="mt-6">
          <Link to="/" className="btn-primary text-sm">
            {lang === 'id' ? 'Kembali ke beranda' : 'Back to home'}
          </Link>
        </div>
      </div>
    </main>
  );
}

function AppShell() {
  return (
    <div className="flex min-h-dvh flex-col">
      <Routes>
        <Route path="/u/:username/:year/story" element={<StoryPage />} />
        <Route
          path="*"
          element={
            <>
              <Navbar />
              <div className="flex-1">
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/u/:username/:year" element={<DashboardPage />} />
                  <Route path="/u/:username" element={<DashboardPage />} />
                  <Route path="/auth/callback" element={<AuthCallbackPage />} />
                  <Route path="/privacy" element={<PrivacyPolicyPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </div>
              <Footer />
            </>
          }
        />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
}

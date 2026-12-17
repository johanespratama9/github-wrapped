import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderArchive,
  Frame,
} from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { useLanguage } from '../hooks/useLanguage.jsx';
import { COPY } from '../features/wrapped/recapCopy.js';
import SlideRenderer, {
  IG_STORY_SAFE_ZONE,
  buildAvailableSlides,
} from '../features/wrapped/SlideRenderer.jsx';
import {
  EXPORT_FORMATS,
  exportSlidesAsZip,
  renderNodeToPngBlob,
  triggerDownload,
} from '../features/wrapped/exportWrapped.js';
import {
  DEFAULT_THEME_KEY,
  SLIDE_THEMES,
  getSlideTheme,
} from '../features/wrapped/themes.js';
import { ErrorState, LoadingState } from '../components/StateViews.jsx';

const THEME_STORAGE_KEY = 'gitwrap_story_theme';
const VALID_THEME_IDS = new Set(SLIDE_THEMES.map((th) => th.id));

function readStoredTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved && VALID_THEME_IDS.has(saved)) return saved;
  } catch {
    // localStorage unavailable
  }
  return DEFAULT_THEME_KEY;
}

const THEME_COPY_KEYS = {
  aurora: 'themeAurora',
  sunset: 'themeSunset',
  cyber: 'themeCyber',
  citrus: 'themeCitrus',
  moss: 'themeMoss',
  paper: 'themePaper',
};

export default function StoryPage() {
  const { username = '', year: yearParam } = useParams();
  const { lang, toggleLang } = useLanguage();
  const t = COPY[lang].story;

  const currentYear = new Date().getUTCFullYear();
  const selectedYear = useMemo(() => {
    const parsed = Number.parseInt(yearParam || '', 10);
    return Number.isFinite(parsed) && parsed >= 2008 && parsed <= currentYear ? parsed : currentYear;
  }, [yearParam, currentYear]);
  const tzOffset = useMemo(() => -new Date().getTimezoneOffset(), []);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [themeKey, setThemeKey] = useState(readStoredTheme);
  const [formatKey, setFormatKey] = useState('story');
  const [showIgGuide, setShowIgGuide] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState('');
  const [exportError, setExportError] = useState('');
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });

  const stageRef = useRef(null);
  const exportNodesRef = useRef({});
  const touchStartXRef = useRef(null);

  const handleSelectTheme = useCallback((nextId) => {
    if (!VALID_THEME_IDS.has(nextId)) return;
    setThemeKey(nextId);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextId);
    } catch {
      // localStorage unavailable
    }
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await api.get(`/wrapped/${encodeURIComponent(username)}`, {
        params: { year: selectedYear, tz: tzOffset },
      });
      setData(resp.data);
      setActiveIndex(0);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [username, selectedYear, tzOffset]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const slides = useMemo(() => buildAvailableSlides(data), [data]);
  const format = EXPORT_FORMATS[formatKey] || EXPORT_FORMATS.story;
  const theme = getSlideTheme(themeKey);

  useEffect(() => {
    if (slides.length > 0 && activeIndex >= slides.length) {
      setActiveIndex(slides.length - 1);
    }
  }, [slides.length, activeIndex]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setStageSize((prev) =>
        prev.width === Math.round(rect.width) && prev.height === Math.round(rect.height)
          ? prev
          : { width: Math.round(rect.width), height: Math.round(rect.height) }
      );
    };
    measure();
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    window.addEventListener('resize', measure);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [loading, error, slides.length]);

  const scale = useMemo(() => {
    const fallbackW = typeof window !== 'undefined' ? window.innerWidth - 32 : 540;
    const fallbackH = typeof window !== 'undefined' ? window.innerHeight - 280 : 620;
    const availW = Math.max(160, (stageSize.width > 0 ? stageSize.width : fallbackW) - 24);
    const availH = Math.max(200, (stageSize.height > 0 ? stageSize.height : fallbackH) - 16);
    return Math.max(
      0.24,
      Math.min(1, availW / format.canvasWidth, availH / format.canvasHeight)
    );
  }, [stageSize.width, stageSize.height, format.canvasWidth, format.canvasHeight]);

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const goNext = useCallback(() => {
    setActiveIndex((prev) => Math.min(slides.length - 1, prev + 1));
  }, [slides.length]);

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'A') {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goPrev, goNext]);

  const handleTouchStart = (e) => {
    touchStartXRef.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (delta > 50) goPrev();
    if (delta < -50) goNext();
  };

  const handleExportSingle = async () => {
    const activeSlide = slides[activeIndex];
    const node = exportNodesRef.current[activeSlide?.id];
    if (!node || !activeSlide) return;
    setExporting(true);
    setExportError('');
    setExportStatus(t.exporting);
    try {
      const blob = await renderNodeToPngBlob(node, formatKey, theme.bg);
      const num = String(activeIndex + 1).padStart(2, '0');
      triggerDownload(
        blob,
        `gitwrap-${data.profile.login}-${selectedYear}-${num}-${activeSlide.id}.png`
      );
    } catch {
      setExportError(
        lang === 'id'
          ? 'Gagal mengekspor gambar slide. Coba ulangi atau ganti browser.'
          : 'Could not export this slide image. Please try again.'
      );
    } finally {
      setExporting(false);
      setExportStatus('');
    }
  };

  const handleExportAll = async () => {
    if (!data || slides.length === 0) return;
    setExporting(true);
    setExportError('');
    setExportStatus(t.exporting);
    try {
      await exportSlidesAsZip({
        nodesBySlideId: exportNodesRef.current,
        slides,
        username: data.profile.login,
        year: selectedYear,
        formatKey,
        bg: theme.bg,
        onProgress: (cur, total) => setExportStatus(`${cur} / ${total}`),
      });
    } catch {
      setExportError(
        lang === 'id'
          ? 'Gagal membuat file ZIP slide. Coba unduh slide satu per satu.'
          : 'Could not build the ZIP archive. Try downloading slides individually.'
      );
    } finally {
      setExporting(false);
      setExportStatus('');
    }
  };

  if (loading) {
    return (
      <main id="main-content" className="min-h-dvh px-4 py-12">
        <LoadingState username={username} year={selectedYear} />
      </main>
    );
  }

  if (error) {
    return (
      <main id="main-content" className="min-h-dvh px-4 py-12">
        <ErrorState code={error.code} message={error.message} resetAt={error.resetAt} onRetry={fetchData} />
      </main>
    );
  }

  if (!data || slides.length === 0) return null;

  const activeSlide = slides[activeIndex] || slides[0];
  const displayWidth = Math.round(format.canvasWidth * scale);
  const displayHeight = Math.round(format.canvasHeight * scale);
  const isFirst = activeIndex === 0;
  const isLast = activeIndex >= slides.length - 1;

  const ghostBtnStyle = {
    color: theme.ink,
    borderColor: theme.border,
    backgroundColor: 'transparent',
  };

  const secondaryBtnStyle = {
    color: theme.ink,
    borderColor: theme.border,
    backgroundColor: theme.panel,
  };

  const primaryBtnStyle = {
    color: theme.inkOnAccent,
    borderColor: theme.accent,
    backgroundColor: theme.accent,
  };

  return (
    <main
      id="main-content"
      className="flex min-h-dvh flex-col transition-colors duration-200 md:h-dvh md:overflow-hidden"
      style={{
        '--accent': theme.isLight ? theme.accentText : theme.accent,
        backgroundColor: theme.stageBg,
        backgroundImage: `radial-gradient(circle at 50% 0%, ${theme.glowTop} 0%, transparent 45%)`,
        color: theme.ink,
      }}
    >
      <header
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 sm:px-6"
        style={{
          backgroundColor: theme.bg,
          borderColor: theme.border,
        }}
      >
        <Link
          to={`/u/${encodeURIComponent(data.profile.login)}/${selectedYear}`}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-opacity hover:opacity-85 active:translate-y-px"
          style={ghostBtnStyle}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span className="hidden sm:inline">{t.backToDashboard}</span>
          <span className="sm:hidden">Dashboard</span>
        </Link>

        <div className="flex items-center gap-2">
          <label htmlFor="story-format-select" className="sr-only">
            {t.formatLabel}
          </label>
          <select
            id="story-format-select"
            value={formatKey}
            onChange={(e) => setFormatKey(e.target.value)}
            className="font-mono-data min-h-[44px] rounded-lg border px-3 text-xs font-semibold"
            style={secondaryBtnStyle}
          >
            {Object.entries(EXPORT_FORMATS).map(([key, cfg]) => (
              <option key={key} value={key} style={{ backgroundColor: theme.panel, color: theme.ink }}>
                {key === 'story' ? `Story ${cfg.shortLabel}` : key === 'feed' ? `Feed ${cfg.shortLabel}` : `Square ${cfg.shortLabel}`}
              </option>
            ))}
          </select>

          {formatKey === 'story' && (
            <button
              type="button"
              aria-pressed={showIgGuide}
              aria-label={t.igGuideLabel}
              onClick={() => setShowIgGuide((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-opacity hover:opacity-85 active:translate-y-px"
              style={{
                color: showIgGuide ? theme.accentText : theme.ink,
                borderColor: showIgGuide ? theme.accent : theme.border,
                backgroundColor: showIgGuide ? theme.elevated : theme.panel,
              }}
            >
              <Frame size={15} aria-hidden="true" />
              <span className="hidden sm:inline">{t.igGuide}</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleLang}
            className="font-mono-data min-h-[44px] min-w-[44px] rounded-lg border px-3 text-xs font-semibold transition-opacity hover:opacity-85 active:translate-y-px"
            style={secondaryBtnStyle}
          >
            {COPY[lang].nav.switchLang}
          </button>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl px-3 pt-1.5 sm:px-6">
        <div
          className="flex items-center gap-1.5"
          aria-label={`Slide ${activeIndex + 1} / ${slides.length}`}
        >
          {slides.map((s, idx) => {
            const done = idx < activeIndex;
            const current = idx === activeIndex;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Slide ${idx + 1}: ${s.id}`}
                aria-current={current ? 'step' : undefined}
                className="flex h-11 flex-1 items-center"
              >
                <span
                  className="block w-full rounded-full transition-all duration-200"
                  style={{
                    height: current ? 6 : 4,
                    background: current
                      ? `linear-gradient(90deg, ${theme.accent} 0%, ${theme.accent2} 100%)`
                      : done
                        ? theme.accent
                        : theme.trackBg,
                  }}
                />
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label={t.themeLabel}
          className="mt-0.5 flex flex-nowrap items-center justify-start gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:justify-center sm:overflow-visible sm:pb-0"
        >
          {SLIDE_THEMES.map((preset) => {
            const active = preset.id === themeKey;
            const label = t[THEME_COPY_KEYS[preset.id]] || preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectTheme(preset.id)}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg border px-2.5 text-xs font-semibold transition-transform active:translate-y-px"
                style={{
                  backgroundColor: active ? theme.elevated : theme.panel,
                  borderColor: active ? theme.ink : theme.border,
                  color: active ? theme.ink : theme.muted,
                  boxShadow: active ? `0 0 0 1px ${theme.ink}` : 'none',
                }}
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-5 w-5 shrink-0 overflow-hidden rounded-[6px] border"
                  style={{ borderColor: theme.border }}
                >
                  <span className="h-full w-1/2" style={{ backgroundColor: preset.swatch[0] }} />
                  <span className="h-full w-1/2" style={{ backgroundColor: preset.swatch[1] }} />
                </span>
                <span>{label}</span>
                {active && <Check size={13} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      <section
        ref={stageRef}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative flex min-h-[360px] flex-1 items-center justify-center overflow-hidden px-3 py-2 sm:px-6 md:min-h-0"
      >
        <div
          className="relative overflow-hidden rounded-[18px] border"
          style={{
            width: displayWidth,
            height: displayHeight,
            borderColor: theme.borderStrong,
            boxShadow: theme.isLight
              ? '0 22px 48px rgba(20, 25, 23, 0.16)'
              : '0 24px 60px rgba(0, 0, 0, 0.52)',
          }}
        >
          {/* Separate scale transform from Framer Motion x animation so Motion never overrides scale */}
          <div
            style={{
              position: 'relative',
              width: format.canvasWidth,
              height: format.canvasHeight,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={`${activeSlide.id}-${formatKey}`}
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.16 }}
                style={{ width: format.canvasWidth, height: format.canvasHeight }}
              >
                <SlideRenderer
                  slideId={activeSlide.id}
                  slideNumber={activeIndex + 1}
                  totalSlides={slides.length}
                  wrapped={data}
                  lang={lang}
                  themeKey={themeKey}
                  formatKey={formatKey}
                />
              </motion.div>
            </AnimatePresence>

            {formatKey === 'story' && showIgGuide && (
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  zIndex: 5,
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: IG_STORY_SAFE_ZONE.top,
                    backgroundColor: 'rgba(239, 68, 68, 0.22)',
                    borderBottom: '2px dashed rgba(252, 165, 165, 0.95)',
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'center',
                    paddingBottom: 8,
                    boxSizing: 'border-box',
                  }}
                >
                  <span
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      fontSize: 13,
                      fontWeight: 700,
                      color: '#FFFFFF',
                      backgroundColor: 'rgba(127, 29, 29, 0.88)',
                      padding: '3px 10px',
                      borderRadius: 6,
                    }}
                  >
                    {t.igGuideTop}
                  </span>
                </div>
                <div
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    height: IG_STORY_SAFE_ZONE.bottom,
                    backgroundColor: 'rgba(239, 68, 68, 0.22)',
                    borderTop: '2px dashed rgba(252, 165, 165, 0.95)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'center',
                    paddingTop: 8,
                    boxSizing: 'border-box',
                  }}
                >
                  <span
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      fontSize: 13,
                      fontWeight: 700,
                      color: '#FFFFFF',
                      backgroundColor: 'rgba(127, 29, 29, 0.88)',
                      padding: '3px 10px',
                      borderRadius: 6,
                    }}
                  >
                    {t.igGuideBottom}
                  </span>
                </div>
                <div
                  style={{
                    position: 'absolute',
                    top: IG_STORY_SAFE_ZONE.top,
                    bottom: IG_STORY_SAFE_ZONE.bottom,
                    left: 0,
                    width: IG_STORY_SAFE_ZONE.side,
                    borderRight: '1.5px dashed rgba(252, 165, 165, 0.75)',
                    boxSizing: 'border-box',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    top: IG_STORY_SAFE_ZONE.top,
                    bottom: IG_STORY_SAFE_ZONE.bottom,
                    right: 0,
                    width: IG_STORY_SAFE_ZONE.side,
                    borderLeft: '1.5px dashed rgba(252, 165, 165, 0.75)',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            )}
          </div>

          {!isFirst && (
            <button
              type="button"
              onClick={goPrev}
              aria-label={t.tapPrev}
              className="group absolute inset-y-0 left-0 z-10 flex w-[34%] items-center justify-start pl-3 focus-visible:outline-2 focus-visible:outline-offset-[-4px]"
              style={{ backgroundColor: 'transparent' }}
            >
              <span
                aria-hidden="true"
                className="flex h-10 w-10 items-center justify-center rounded-full border opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                style={{
                  backgroundColor: theme.bg,
                  borderColor: theme.borderStrong,
                  color: theme.ink,
                }}
              >
                <ChevronLeft size={20} />
              </span>
            </button>
          )}

          {!isLast && (
            <button
              type="button"
              onClick={goNext}
              aria-label={t.tapNext}
              className="group absolute inset-y-0 right-0 z-10 flex w-[66%] items-center justify-end pr-3 focus-visible:outline-2 focus-visible:outline-offset-[-4px]"
              style={{ backgroundColor: 'transparent' }}
            >
              <span
                aria-hidden="true"
                className="flex h-10 w-10 items-center justify-center rounded-full border opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                style={{
                  backgroundColor: theme.bg,
                  borderColor: theme.borderStrong,
                  color: theme.ink,
                }}
              >
                <ChevronRight size={20} />
              </span>
            </button>
          )}
        </div>
      </section>

      {exportError && (
        <p
          role="alert"
          className="mx-auto mb-2 max-w-md rounded-lg border px-3 py-2 text-center text-xs font-semibold"
          style={{
            backgroundColor: '#2A1416',
            borderColor: '#7F1D1D',
            color: '#FCA5A5',
          }}
        >
          {exportError}
        </p>
      )}

      <footer
        className="border-t px-3 py-2.5 sm:px-6 sm:py-3"
        style={{
          backgroundColor: theme.bg,
          borderColor: theme.border,
        }}
      >
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              disabled={isFirst}
              aria-label={t.prev}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-semibold transition-opacity hover:opacity-85 active:translate-y-px disabled:opacity-45"
              style={secondaryBtnStyle}
            >
              <ChevronLeft size={18} aria-hidden="true" />
              <span className="hidden sm:inline">{t.prev}</span>
            </button>
            <span
              className="font-mono-data min-w-[56px] text-center text-xs font-semibold"
              style={{ color: theme.muted }}
            >
              {activeIndex + 1} / {slides.length}
            </span>
            <button
              type="button"
              onClick={goNext}
              disabled={isLast}
              aria-label={t.next}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-semibold transition-opacity hover:opacity-85 active:translate-y-px disabled:opacity-45"
              style={secondaryBtnStyle}
            >
              <span className="hidden sm:inline">{t.next}</span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportSingle}
              disabled={exporting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-opacity hover:opacity-85 active:translate-y-px disabled:opacity-55"
              style={secondaryBtnStyle}
            >
              <Download size={16} aria-hidden="true" />
              <span className="hidden sm:inline">{exporting ? (exportStatus || t.exporting) : t.exportOne}</span>
              <span className="sm:hidden">{exporting ? (exportStatus || '...') : 'PNG'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportAll}
              disabled={exporting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-bold transition-opacity hover:opacity-90 active:translate-y-px disabled:opacity-55"
              style={primaryBtnStyle}
            >
              <FolderArchive size={16} aria-hidden="true" />
              <span className="hidden sm:inline">{exporting ? (exportStatus || t.exporting) : t.exportZip}</span>
              <span className="sm:hidden">{exporting ? (exportStatus || '...') : 'ZIP'}</span>
            </button>
          </div>
        </div>
        <p className="mt-1.5 text-center text-xs" style={{ color: theme.muted }}>
          {t.keyboardHint}
        </p>
      </footer>

      {/* Offscreen native-size slide renderers for crisp 2x full-bleed PNG and ZIP export */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: 0,
          height: 0,
          overflow: 'hidden',
          pointerEvents: 'none',
          zIndex: -1,
        }}
      >
        {slides.map((slide, idx) => (
          <div
            key={`${slide.id}-${themeKey}-${formatKey}-${lang}`}
            ref={(el) => {
              if (el) {
                exportNodesRef.current[slide.id] = el;
              } else {
                delete exportNodesRef.current[slide.id];
              }
            }}
            style={{
              width: format.canvasWidth,
              height: format.canvasHeight,
              margin: 0,
              padding: 0,
              overflow: 'hidden',
              boxSizing: 'border-box',
            }}
          >
            <SlideRenderer
              slideId={slide.id}
              slideNumber={idx + 1}
              totalSlides={slides.length}
              wrapped={data}
              lang={lang}
              themeKey={themeKey}
              formatKey={formatKey}
            />
          </div>
        ))}
      </div>
    </main>
  );
}

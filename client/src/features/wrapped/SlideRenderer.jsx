import React, { useEffect, useState } from 'react';
import { COPY } from './recapCopy.js';
import {
  DEFAULT_THEME_KEY,
  getSlideTheme,
  getVisibleLanguageColor,
  levelToHeatColor,
} from './themes.js';
import {
  formatHourRange,
  formatIsoDate,
  formatIsoDateShort,
  formatMonthLong,
  formatMonthShort,
  formatNumber,
  formatPercent,
  formatTzLabel,
  formatWeekdayLong,
  formatWeekdayShort,
  getInitials,
} from '../../utils/formatters.js';
import { EXPORT_FORMATS } from './exportWrapped.js';

export function buildAvailableSlides(wrapped) {
  if (!wrapped) return [];
  const slides = [{ id: 'cover' }];

  if (wrapped.totals?.contributions !== null && wrapped.totals?.contributions !== undefined) {
    slides.push({ id: 'totals' });
  }
  if (wrapped.meta?.calendarAvailable && (wrapped.calendar?.days?.length || 0) > 0) {
    slides.push({ id: 'calendar' });
    slides.push({ id: 'streak' });
  }
  if (
    wrapped.hours?.totalSampled > 0 ||
    (wrapped.weekdayDistribution || []).some((w) => w.contributions > 0)
  ) {
    slides.push({ id: 'tempo' });
  }
  if ((wrapped.languages?.items?.length || 0) > 0) {
    slides.push({ id: 'languages' });
  }
  if ((wrapped.topRepositories?.length || 0) > 0) {
    slides.push({ id: 'repositories' });
  }
  if (
    wrapped.meta?.breakdownAvailable &&
    ((wrapped.totals?.pullRequests || 0) +
      (wrapped.totals?.reviews || 0) +
      (wrapped.totals?.issues || 0) +
      (wrapped.totals?.newRepositories || 0) >
      0)
  ) {
    slides.push({ id: 'collaboration' });
  }
  if (wrapped.persona) {
    slides.push({ id: 'persona' });
  }
  slides.push({ id: 'summary' });
  return slides;
}

// Single source of truth for Instagram Story 9:16 safe margins on the 540x960 canvas (exported 2x = 1080x1920).
// Top 136px (272px @ 1080w) clears IG progress/profile bar; bottom 170px (340px @ 1080w) clears IG reply/sticker bar;
// side 36px (72px @ 1080w) clears 65px side edge crop while keeping an aligned 468px inner grid across all 3 formats.
export const IG_STORY_SAFE_ZONE = {
  top: 136,
  bottom: 170,
  side: 36,
};

const FORMAT_LAYOUT = {
  story: {
    sidePad: IG_STORY_SAFE_ZONE.side,
    topPad: IG_STORY_SAFE_ZONE.top,
    bottomPad: IG_STORY_SAFE_ZONE.bottom,
    headerPadBottom: 10,
    footerPadTop: 10,
    bodyGapY: 16,
    sectionGap: 14,
    titleSize: 24,
    cardPad: '14px 16px',
    heroPad: '22px 22px',
    heatmapPad: 13,
  },
  feed: {
    sidePad: 36,
    topPad: 30,
    bottomPad: 28,
    headerPadBottom: 10,
    footerPadTop: 10,
    bodyGapY: 16,
    sectionGap: 13,
    titleSize: 23,
    cardPad: '13px 15px',
    heroPad: '20px 20px',
    heatmapPad: 12,
  },
  square: {
    sidePad: 36,
    topPad: 24,
    bottomPad: 22,
    headerPadBottom: 8,
    footerPadTop: 8,
    bodyGapY: 12,
    sectionGap: 10,
    titleSize: 20,
    cardPad: '10px 13px',
    heroPad: '14px 16px',
    heatmapPad: 10,
  },
};

function SlideAvatar({ profile, size, theme, ringColor }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [profile?.avatarUrl]);

  const border = ringColor || theme.accent;

  if (!profile?.avatarUrl || failed) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.24),
          background: theme.heroGradient,
          border: `2.5px solid ${border}`,
          color: theme.ink,
          fontSize: Math.round(size * 0.34),
          fontWeight: 800,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {getInitials(profile?.name || profile?.login)}
      </div>
    );
  }

  return (
    <img
      src={profile.avatarUrl}
      alt={`Avatar ${profile.name || profile.login}`}
      width={size}
      height={size}
      decoding="sync"
      onError={() => setFailed(true)}
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.24),
        objectFit: 'cover',
        border: `2.5px solid ${border}`,
        flexShrink: 0,
        display: 'block',
      }}
    />
  );
}

// Clipped commit-cell motif placed inside hero containers so outer slide margins stay clean.
function HeroCommitAccent({ theme }) {
  const pattern = [
    [0, 1, 2, 3],
    [1, 3, 4, 2],
    [0, 2, 3, 4],
  ];
  const cell = 10;
  const gap = 4;
  const w = 4 * (cell + gap) - gap;
  const h = 3 * (cell + gap) - gap;

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      style={{
        position: 'absolute',
        right: 16,
        top: 16,
        pointerEvents: 'none',
        opacity: theme.isLight ? 0.38 : 0.34,
      }}
    >
      {pattern.map((row, r) =>
        row.map((lvl, c) =>
          lvl > 0 ? (
            <rect
              key={`${r}-${c}`}
              x={c * (cell + gap)}
              y={r * (cell + gap)}
              width={cell}
              height={cell}
              rx={2.5}
              fill={theme.heatmapLevels[lvl]}
            />
          ) : null
        )
      )}
    </svg>
  );
}

function FullYearHeatmap({ days, theme, cell = 7, gap = 2 }) {
  if (!days || days.length === 0) return null;

  const cols = [];
  let current = Array(7).fill(null);
  for (let i = 0; i < days.length; i += 1) {
    const d = days[i];
    const wd = typeof d.weekday === 'number' ? d.weekday : i % 7;
    if (i > 0 && wd === 0) {
      cols.push(current);
      current = Array(7).fill(null);
    }
    current[wd] = d;
  }
  cols.push(current);

  const w = cols.length * (cell + gap) - gap;
  const h = 7 * (cell + gap) - gap;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      style={{ width: '100%', height: 'auto', display: 'block' }}
      aria-hidden="true"
    >
      {cols.map((col, ci) =>
        col.map((day, ri) =>
          day ? (
            <rect
              key={day.date}
              x={ci * (cell + gap)}
              y={ri * (cell + gap)}
              width={cell}
              height={cell}
              rx={1.8}
              fill={levelToHeatColor(day.level, theme)}
            />
          ) : null
        )
      )}
    </svg>
  );
}

function StreakRing({ percent, theme, size }) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const stroke = Math.round(size * 0.11);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  const center = size / 2;

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
        style={{ display: 'block' }}
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={theme.trackBg}
          strokeWidth={stroke}
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={theme.accent}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${center} ${center})`}
        />
        <circle
          cx={center}
          cy={center}
          r={radius - stroke * 0.95}
          fill="none"
          stroke={theme.accent2}
          strokeOpacity={0.35}
          strokeWidth={2}
          strokeDasharray="4 6"
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        <span
          style={{
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: Math.round(size * 0.22),
            fontWeight: 700,
            color: theme.ink,
            lineHeight: 1,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {clamped.toFixed(0)}%
        </span>
      </div>
    </div>
  );
}

// Compute real monthly active-day ratios from elapsed days in the period so future zero-count days do not skew the current month.
function buildMonthlyActiveRatios(days, totalDaysInPeriod) {
  const src = Array.isArray(days) ? days : [];
  const effective =
    typeof totalDaysInPeriod === 'number' && totalDaysInPeriod > 0 && totalDaysInPeriod < src.length
      ? src.slice(0, totalDaysInPeriod)
      : src;
  const buckets = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    active: 0,
    total: 0,
  }));
  for (const d of effective) {
    const m = Number.parseInt(String(d.date || '').slice(5, 7), 10) - 1;
    if (m >= 0 && m < 12) {
      buckets[m].total += 1;
      if ((Number(d.count) || 0) > 0) buckets[m].active += 1;
    }
  }
  return buckets.filter((b) => b.total > 0);
}

// Bespoke geometric SVG emblems keyed to real deterministic persona IDs.
function PersonaEmblem({ personaId, theme, size = 104 }) {
  const c1 = theme.accent;
  const c2 = theme.accent2;
  const c3 = theme.accent3;

  const renderGlyph = () => {
    switch (personaId) {
      case 'night-owl':
        return (
          <g>
            <path d="M64 26a26 26 0 1 0 14 48A22 22 0 1 1 64 26z" fill={c1} />
            <circle cx="72" cy="34" r="4.5" fill={c3} />
            <circle cx="80" cy="48" r="2.8" fill={c2} />
            <circle cx="62" cy="24" r="2.2" fill={theme.ink} opacity="0.7" />
          </g>
        );
      case 'early-bird':
        return (
          <g>
            <path d="M18 66h64" stroke={c2} strokeWidth="4" strokeLinecap="round" />
            <path d="M26 66a24 24 0 0 1 48 0" fill={c3} />
            <path
              d="M50 22v10M28 32l7 7M72 32l-7 7M18 52h9M73 52h9"
              stroke={c1}
              strokeWidth="4"
              strokeLinecap="round"
            />
          </g>
        );
      case 'review-anchor':
        return (
          <g>
            <path
              d="M50 18L76 28v22c0 16-11 28-26 34-15-6-26-18-26-34V28l26-10z"
              fill={c2}
              fillOpacity="0.22"
              stroke={c2}
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path
              d="M39 50l8 8 15-17"
              fill="none"
              stroke={c1}
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
      case 'weekend-builder':
        return (
          <g>
            <rect x="20" y="26" width="60" height="52" rx="10" fill={c2} fillOpacity="0.2" stroke={c2} strokeWidth="3.5" />
            <path d="M20 40h60" stroke={c2} strokeWidth="3.5" />
            <rect x="31" y="18" width="6" height="14" rx="3" fill={c1} />
            <rect x="63" y="18" width="6" height="14" rx="3" fill={c1} />
            <rect x="31" y="50" width="14" height="14" rx="4" fill={c3} />
            <rect x="55" y="50" width="14" height="14" rx="4" fill={c1} />
          </g>
        );
      case 'streak-keeper':
        return (
          <g>
            <rect x="18" y="40" width="12" height="32" rx="4" fill={c2} fillOpacity="0.45" />
            <rect x="35" y="34" width="12" height="38" rx="4" fill={c2} />
            <rect x="52" y="26" width="12" height="46" rx="4" fill={c1} />
            <rect x="69" y="18" width="12" height="54" rx="4" fill={c3} />
            <path d="M22 30l18-6 18-6 18-4" fill="none" stroke={theme.ink} strokeWidth="3" strokeLinecap="round" strokeDasharray="3 5" opacity="0.65" />
          </g>
        );
      case 'polyglot-maker':
        return (
          <g>
            <circle cx="38" cy="40" r="16" fill={c1} fillOpacity="0.88" />
            <circle cx="62" cy="40" r="16" fill={c2} fillOpacity="0.84" />
            <circle cx="50" cy="60" r="16" fill={c3} fillOpacity="0.84" />
            <circle cx="50" cy="47" r="5.5" fill={theme.bg} />
          </g>
        );
      case 'steady-shipper':
      default:
        return (
          <g>
            <circle cx="50" cy="50" r="30" fill="none" stroke={c2} strokeWidth="4" strokeOpacity="0.35" />
            <circle cx="50" cy="50" r="20" fill={c1} fillOpacity="0.18" stroke={c1} strokeWidth="4" />
            <path
              d="M36 52l9-9 7 7 13-15"
              fill="none"
              stroke={c3}
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
    }
  };

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.26),
        background: theme.bg,
        border: `2px solid ${theme.borderStrong}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <svg
        width={Math.round(size * 0.78)}
        height={Math.round(size * 0.78)}
        viewBox="0 0 100 100"
        aria-hidden="true"
        style={{ display: 'block' }}
      >
        {renderGlyph()}
      </svg>
    </div>
  );
}

// Fill the full safe-zone height evenly with zero dead gap between title and body blocks.
function SlideFrame({ title, children, sectionGap, titleSize, theme }) {
  return (
    <div
      style={{
        flex: 1,
        width: '100%',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: sectionGap,
      }}
    >
      {title && (
        <h2
          style={{
            fontSize: titleSize,
            fontWeight: 800,
            color: theme.ink,
            margin: 0,
            lineHeight: 1.18,
            letterSpacing: '-0.015em',
            textWrap: 'balance',
            flexShrink: 0,
          }}
        >
          {title}
        </h2>
      )}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: sectionGap,
        }}
      >
        {children}
      </div>
    </div>
  );
}

export default function SlideRenderer({
  slideId,
  slideNumber,
  totalSlides,
  wrapped,
  lang = 'id',
  themeKey = DEFAULT_THEME_KEY,
  formatKey = 'story',
}) {
  const theme = getSlideTheme(themeKey);
  const format = EXPORT_FORMATS[formatKey] || EXPORT_FORMATS.story;
  const L = FORMAT_LAYOUT[formatKey] || FORMAT_LAYOUT.story;
  const t = COPY[lang].story.slides;
  const td = COPY[lang].dashboard;
  const personaCopy = wrapped.persona ? COPY[lang].personas[wrapped.persona.id] : null;
  const isCompact = formatKey === 'square';
  const isFeed = formatKey === 'feed';
  const isStory = formatKey === 'story';
  const { canvasWidth: width, canvasHeight: height } = format;

  const seriesColor = (idx) => theme.series[idx % theme.series.length];

  const header = (
    <div
      style={{
        position: 'relative',
        zIndex: 2,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: 11.5,
        letterSpacing: '0.02em',
        color: theme.muted,
        borderBottom: `1px solid ${theme.border}`,
        paddingBottom: L.headerPadBottom,
        flexShrink: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span
          aria-hidden="true"
          style={{
            display: 'inline-block',
            width: 10,
            height: 10,
            borderRadius: 3,
            background: `linear-gradient(135deg, ${theme.accent} 0%, ${theme.accent2} 100%)`,
          }}
        />
        <span style={{ color: theme.accentText, fontWeight: 700 }}>
          gitwrap {wrapped.meta.year}
        </span>
      </div>
      <span style={{ color: theme.ink, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
        {String(slideNumber).padStart(2, '0')} / {String(totalSlides).padStart(2, '0')}
      </span>
    </div>
  );

  const footer = (
    <div
      style={{
        position: 'relative',
        zIndex: 2,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: 11,
        color: theme.muted,
        borderTop: `1px solid ${theme.border}`,
        paddingTop: L.footerPadTop,
        flexShrink: 0,
      }}
    >
      <span
        style={{
          color: theme.ink,
          fontWeight: 600,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        @{wrapped.profile.login}
      </span>
      <span style={{ flexShrink: 0 }}>gitwrap.senahoj.my.id</span>
    </div>
  );

  const heroBoxBase = {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: isCompact ? 14 : 16,
    background: theme.heroGradient,
    border: `1.5px solid ${theme.borderStrong}`,
    padding: L.heroPad,
    width: '100%',
    boxSizing: 'border-box',
  };

  const panelBoxBase = {
    backgroundColor: theme.panel,
    border: `1px solid ${theme.border}`,
    borderRadius: 12,
    padding: L.cardPad,
    width: '100%',
    boxSizing: 'border-box',
  };

  const renderBody = () => {
    switch (slideId) {
      case 'cover': {
        const hasContrib =
          wrapped.totals?.contributions !== null && wrapped.totals?.contributions !== undefined;
        const headlineStat = hasContrib
          ? formatNumber(wrapped.totals.contributions, lang)
          : formatNumber(wrapped.totals?.publicAndVisibleRepos ?? 0, lang);
        const headlineLabel = hasContrib ? td.kpiContributions : t.publicReposLabel;
        const days = wrapped.calendar?.days || [];
        const hasProfileName = Boolean(wrapped.profile.name && wrapped.profile.name.trim());

        return (
          <SlideFrame sectionGap={L.sectionGap} titleSize={L.titleSize} theme={theme}>
            <div style={{ display: 'flex', alignItems: 'center', gap: isCompact ? 12 : 16, flexShrink: 0 }}>
              <SlideAvatar
                profile={wrapped.profile}
                size={isCompact ? 50 : isFeed ? 60 : 66}
                theme={theme}
                ringColor={theme.accent}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: 11.5,
                    fontFamily: "'IBM Plex Mono', monospace",
                    color: theme.accent2Text,
                    fontWeight: 600,
                  }}
                >
                  {t.coverEyebrow}
                </div>
                <div
                  style={{
                    fontSize: isCompact ? 19 : isFeed ? 23 : 25,
                    fontWeight: 800,
                    color: theme.ink,
                    lineHeight: 1.15,
                    marginTop: 2,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {hasProfileName ? wrapped.profile.name : `@${wrapped.profile.login}`}
                </div>
                <div
                  style={{
                    fontSize: 12.5,
                    fontFamily: "'IBM Plex Mono', monospace",
                    color: theme.muted,
                    marginTop: 2,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  @{wrapped.profile.login}
                </div>
              </div>
            </div>

            <div
              style={{
                ...heroBoxBase,
                flex: 1,
                minHeight: 0,
                padding: isCompact ? '18px 20px' : isFeed ? '26px 24px' : '30px 26px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: isCompact ? 12 : 18,
              }}
            >
              <HeroCommitAccent theme={theme} />
              <div
                style={{
                  position: 'relative',
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: isStory ? 112 : isFeed ? 98 : 78,
                  fontWeight: 700,
                  lineHeight: 0.9,
                  color: theme.ink,
                  letterSpacing: '-0.045em',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {wrapped.meta.year}
              </div>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <span
                  style={{
                    display: 'inline-block',
                    padding: isCompact ? '5px 12px' : '7px 14px',
                    borderRadius: 10,
                    backgroundColor: theme.accent,
                    color: theme.inkOnAccent,
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: isCompact ? 22 : isFeed ? 26 : 30,
                    fontWeight: 700,
                    lineHeight: 1.1,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {headlineStat}
                </span>
                <span style={{ fontSize: isCompact ? 13 : 15, color: theme.ink, fontWeight: 600 }}>
                  {headlineLabel}
                </span>
              </div>
            </div>

            {days.length > 0 && (
              <div style={{ ...panelBoxBase, padding: L.heatmapPad, flexShrink: 0 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 8,
                    fontSize: 11,
                    color: theme.muted,
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{t.fullYearGridLabel}</span>
                  <div style={{ display: 'flex', gap: 3 }} aria-hidden="true">
                    {theme.heatmapLevels.map((lvlColor, i) => (
                      <span
                        key={i}
                        style={{
                          display: 'inline-block',
                          width: 8,
                          height: 8,
                          borderRadius: 2,
                          backgroundColor: lvlColor,
                        }}
                      />
                    ))}
                  </div>
                </div>
                <FullYearHeatmap days={days} theme={theme} cell={7} gap={2} />
              </div>
            )}
          </SlideFrame>
        );
      }

      case 'totals': {
        const detailedRows = [
          { label: td.commits, value: wrapped.totals.commits, color: theme.accent, textColor: theme.accentText },
          { label: td.pullRequests, value: wrapped.totals.pullRequests, color: theme.accent2, textColor: theme.accent2Text },
          { label: td.reviews, value: wrapped.totals.reviews, color: theme.accent3, textColor: theme.accent3Text },
          { label: td.issues, value: wrapped.totals.issues, color: seriesColor(3), textColor: theme.ink },
          { label: td.newRepos, value: wrapped.totals.newRepositories, color: seriesColor(4), textColor: theme.ink },
          {
            label: td.restricted,
            value: wrapped.totals.restrictedContributions > 0 ? wrapped.totals.restrictedContributions : null,
            color: theme.accent2,
            textColor: theme.accent2Text,
          },
        ].filter((r) => r.value !== null && r.value !== undefined);

        // In public-fallback mode where PR/review/issue breakdown is unavailable, pair real public totals
        // so the slide stays informative and balanced inside its frame.
        const fallbackRows =
          detailedRows.length <= 2
            ? [
                {
                  label: t.publicReposLabel,
                  value: wrapped.totals.publicAndVisibleRepos,
                  color: theme.accent2,
                  textColor: theme.accent2Text,
                },
                {
                  label: t.totalStarsLabel,
                  value: wrapped.totals.totalStarsOwned,
                  color: theme.accent3,
                  textColor: theme.accent3Text,
                },
                {
                  label: td.kpiActiveDays,
                  value: wrapped.meta?.calendarAvailable ? wrapped.streaks?.activeDays : null,
                  color: theme.accent,
                  textColor: theme.accentText,
                },
              ].filter((r) => r.value !== null && r.value !== undefined)
            : [];

        const allRows = [...detailedRows, ...fallbackRows];
        const totalVal = Math.max(1, Number(wrapped.totals.contributions) || 0);
        const hasCommitFeatured = wrapped.totals.commits !== null && wrapped.totals.commits !== undefined;
        const featured = hasCommitFeatured ? allRows[0] : null;
        const rest = hasCommitFeatured ? allRows.slice(1) : allRows;
        const topRest = rest.slice(0, rest.length === 4 ? 2 : 3);
        const bottomRest = rest.slice(topRest.length);

        const renderMiniStatCard = (row) => (
          <div
            key={row.label}
            style={{
              backgroundColor: theme.panel,
              border: `1px solid ${theme.border}`,
              borderRadius: 12,
              padding: isCompact ? '8px 11px' : '12px 15px',
              minWidth: 0,
              minHeight: 0,
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 4,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              <span
                aria-hidden="true"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 2,
                  backgroundColor: row.color,
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontSize: isCompact ? 11 : 12,
                  color: theme.muted,
                  fontWeight: 600,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {row.label}
              </span>
            </div>
            <div
              style={{
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: isCompact ? 20 : isFeed ? 24 : 26,
                fontWeight: 700,
                color: theme.ink,
                lineHeight: 1.05,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {formatNumber(row.value, lang)}
            </div>
          </div>
        );

        return (
          <SlideFrame title={t.totalsTitle} sectionGap={L.sectionGap} titleSize={L.titleSize} theme={theme}>
            <div
              style={{
                ...heroBoxBase,
                flex: featured ? 1.0 : 1.25,
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
              }}
            >
              <HeroCommitAccent theme={theme} />
              <div
                style={{
                  position: 'relative',
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: isStory ? 84 : isFeed ? 76 : 58,
                  fontWeight: 700,
                  color: theme.accentText,
                  lineHeight: 0.96,
                  letterSpacing: '-0.03em',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formatNumber(wrapped.totals.contributions, lang)}
              </div>
              <div style={{ position: 'relative', fontSize: isCompact ? 12.5 : 14, color: theme.ink, marginTop: 10, fontWeight: 500 }}>
                {t.totalsSub}
              </div>
            </div>

            {featured && (
              <div style={{ ...panelBoxBase, flexShrink: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      aria-hidden="true"
                      style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: featured.color, display: 'inline-block' }}
                    />
                    <span style={{ fontSize: isCompact ? 12.5 : 14, fontWeight: 600, color: theme.muted }}>
                      {featured.label}
                    </span>
                  </div>
                  <span
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      fontSize: isCompact ? 20 : 25,
                      fontWeight: 700,
                      color: featured.textColor,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {formatNumber(featured.value, lang)}
                  </span>
                </div>
                <div style={{ height: 7, borderRadius: 4, backgroundColor: theme.trackBg, marginTop: 10, overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(4, Math.round((featured.value / totalVal) * 100)))}%`,
                      height: '100%',
                      borderRadius: 4,
                      backgroundColor: featured.color,
                    }}
                  />
                </div>
              </div>
            )}

            {topRest.length > 0 && (
              <div
                style={{
                  flex: 1.05,
                  minHeight: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: isCompact ? 8 : 10,
                }}
              >
                <div
                  style={{
                    flex: 1,
                    minHeight: 0,
                    display: 'grid',
                    gridTemplateColumns: `repeat(${topRest.length}, minmax(0, 1fr))`,
                    gap: isCompact ? 8 : 10,
                  }}
                >
                  {topRest.map(renderMiniStatCard)}
                </div>

                {bottomRest.length > 0 && (
                  <div
                    style={{
                      flex: 1,
                      minHeight: 0,
                      display: 'grid',
                      gridTemplateColumns: `repeat(${bottomRest.length}, minmax(0, 1fr))`,
                      gap: isCompact ? 8 : 10,
                    }}
                  >
                    {bottomRest.map(renderMiniStatCard)}
                  </div>
                )}
              </div>
            )}
          </SlideFrame>
        );
      }

      case 'calendar': {
        const monthly = wrapped.monthly || [];
        const maxMonth = Math.max(1, ...monthly.map((m) => m.contributions));

        return (
          <SlideFrame title={t.calendarTitle} sectionGap={L.sectionGap} titleSize={L.titleSize} theme={theme}>
            <div style={{ ...panelBoxBase, padding: L.heatmapPad, flexShrink: 0 }}>
              <FullYearHeatmap days={wrapped.calendar.days} theme={theme} cell={7} gap={2} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: isCompact ? 8 : 12, flexShrink: 0 }}>
              <div
                style={{
                  backgroundColor: theme.panel,
                  border: `1.5px solid ${theme.borderStrong}`,
                  borderRadius: 12,
                  padding: L.cardPad,
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                }}
              >
                <div style={{ fontSize: 11, color: theme.accentText, fontWeight: 600 }}>
                  {t.peakDayLabel}
                </div>
                <div
                  style={{
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: isCompact ? 22 : isFeed ? 28 : 32,
                    fontWeight: 700,
                    color: theme.ink,
                    lineHeight: 1.08,
                    marginTop: 5,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {wrapped.peakDay ? formatNumber(wrapped.peakDay.count, lang) : '-'}
                </div>
                <div
                  style={{
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: 11,
                    color: theme.muted,
                    marginTop: 3,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {wrapped.peakDay ? formatIsoDateShort(wrapped.peakDay.date, lang) : '-'}
                </div>
              </div>

              <div
                style={{
                  ...heroBoxBase,
                  borderRadius: 12,
                  padding: L.cardPad,
                  border: `1px solid ${theme.border}`,
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                }}
              >
                <div style={{ fontSize: 11, color: theme.accent2Text, fontWeight: 600 }}>
                  {t.peakMonthLabel}
                </div>
                <div
                  style={{
                    fontSize: isCompact ? 18 : isFeed ? 22 : 24,
                    fontWeight: 800,
                    color: theme.ink,
                    lineHeight: 1.18,
                    marginTop: 5,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {wrapped.peakMonth ? formatMonthLong(wrapped.peakMonth.month, lang) : '-'}
                </div>
                <div
                  style={{
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: 11,
                    color: theme.muted,
                    marginTop: 3,
                    whiteSpace: 'nowrap',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {wrapped.peakMonth ? `${formatNumber(wrapped.peakMonth.contributions, lang)} ${t.contribUnit}` : '-'}
                </div>
              </div>
            </div>

            {monthly.length > 0 && (
              <div
                style={{
                  ...panelBoxBase,
                  flex: 1,
                  minHeight: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  padding: isCompact ? '12px 12px 10px' : '16px 14px 12px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-end',
                    gap: 5,
                    flex: 1,
                    minHeight: isCompact ? 96 : 130,
                  }}
                >
                  {monthly.map((m) => {
                    const isPeak = wrapped.peakMonth?.month === m.month && m.contributions > 0;
                    const pct = m.contributions > 0 ? Math.max(8, Math.round((m.contributions / maxMonth) * 100)) : 4;
                    return (
                      <div
                        key={m.month}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          height: '100%',
                          justifyContent: 'flex-end',
                          gap: 5,
                        }}
                      >
                        <span
                          style={{
                            fontFamily: "'IBM Plex Mono', monospace",
                            fontSize: 9.5,
                            fontWeight: 700,
                            color: isPeak ? theme.accentText : 'transparent',
                            lineHeight: 1,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                          aria-hidden={!isPeak}
                        >
                          {isPeak ? formatNumber(m.contributions, lang) : '0'}
                        </span>
                        <div
                          style={{
                            width: '100%',
                            flex: 1,
                            display: 'flex',
                            alignItems: 'flex-end',
                          }}
                        >
                          <div
                            style={{
                              width: '100%',
                              height: `${pct}%`,
                              borderRadius: '4px 4px 2px 2px',
                              background: isPeak
                                ? `linear-gradient(180deg, ${theme.accent2} 0%, ${theme.accent} 100%)`
                                : m.contributions > 0
                                  ? theme.heatmapLevels[2]
                                  : theme.trackBg,
                            }}
                          />
                        </div>
                        <span
                          style={{
                            fontFamily: "'IBM Plex Mono', monospace",
                            fontSize: 9.5,
                            fontWeight: isPeak ? 700 : 500,
                            color: isPeak ? theme.accentText : theme.muted,
                            lineHeight: 1,
                          }}
                        >
                          {formatMonthShort(m.month, lang)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </SlideFrame>
        );
      }

      case 'streak': {
        const activePct =
          wrapped.streaks.totalDaysInPeriod > 0
            ? (wrapped.streaks.activeDays / wrapped.streaks.totalDaysInPeriod) * 100
            : 0;
        const ringSize = isStory ? 156 : isFeed ? 140 : 108;
        const monthlyRatios = buildMonthlyActiveRatios(
          wrapped.calendar?.days,
          wrapped.streaks?.totalDaysInPeriod
        );

        return (
          <SlideFrame title={t.streakTitle} sectionGap={L.sectionGap} titleSize={L.titleSize} theme={theme}>
            <div
              style={{
                ...heroBoxBase,
                flex: 1.15,
                minHeight: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 12, color: theme.accent2Text, fontWeight: 600 }}>
                  {t.longestStreak}
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 8 }}>
                  <span
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      fontSize: isStory ? 76 : isFeed ? 68 : 52,
                      fontWeight: 700,
                      color: theme.accentText,
                      lineHeight: 0.95,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {formatNumber(wrapped.streaks.longestStreak.days, lang)}
                  </span>
                  <span style={{ fontSize: isCompact ? 16 : 20, fontWeight: 700, color: theme.ink }}>
                    {td.daysUnit}
                  </span>
                </div>
                {wrapped.streaks.longestStreak.startDate && (
                  <div
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      fontSize: isCompact ? 10.5 : 11.5,
                      color: theme.muted,
                      marginTop: 10,
                    }}
                  >
                    {formatIsoDate(wrapped.streaks.longestStreak.startDate, lang)} -{' '}
                    {formatIsoDate(wrapped.streaks.longestStreak.endDate, lang)}
                  </div>
                )}
              </div>

              <StreakRing percent={activePct} theme={theme} size={ringSize} />
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: isCompact ? 8 : 10,
                flexShrink: 0,
              }}
            >
              {[
                {
                  label: t.currentStreak,
                  value: formatNumber(wrapped.streaks.currentStreak.days, lang),
                  sub: td.daysUnit,
                  color: theme.accent,
                  subColor: theme.accentText,
                },
                {
                  label: t.activeDays,
                  value: formatNumber(wrapped.streaks.activeDays, lang),
                  sub: `${activePct.toFixed(1)}%`,
                  color: theme.accent2,
                  subColor: theme.accent2Text,
                },
                {
                  label: t.activeWeeks,
                  value: `${wrapped.streaks.activeWeeks}/${wrapped.streaks.totalWeeksInPeriod}`,
                  sub: `${Math.round((wrapped.streaks.activeWeeks / Math.max(1, wrapped.streaks.totalWeeksInPeriod)) * 100)}%`,
                  color: theme.accent3,
                  subColor: theme.accent3Text,
                },
              ].map((card) => (
                <div
                  key={card.label}
                  style={{
                    backgroundColor: theme.panel,
                    border: `1px solid ${theme.border}`,
                    borderRadius: 12,
                    padding: isCompact ? '10px 11px' : '14px 14px',
                    minWidth: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div
                    aria-hidden="true"
                    style={{ width: 22, height: 4, borderRadius: 2, backgroundColor: card.color, marginBottom: 4 }}
                  />
                  <div style={{ fontSize: 11, color: theme.muted, lineHeight: 1.25 }}>{card.label}</div>
                  <div
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      fontSize: isCompact ? 18 : isFeed ? 22 : 24,
                      fontWeight: 700,
                      color: theme.ink,
                      lineHeight: 1.15,
                      whiteSpace: 'nowrap',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {card.value}
                  </div>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10.5, color: card.subColor }}>
                    {card.sub}
                  </div>
                </div>
              ))}
            </div>

            {monthlyRatios.length > 0 && (
              <div
                style={{
                  ...panelBoxBase,
                  flex: 0.9,
                  minHeight: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: isCompact ? 8 : 10,
                  padding: isCompact ? '10px 12px' : '14px 16px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    fontSize: 11,
                    color: theme.muted,
                    flexShrink: 0,
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{t.activeRatioLabel}</span>
                  <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: theme.ink, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                    {wrapped.streaks.activeDays} / {wrapped.streaks.totalDaysInPeriod} {td.daysUnit}
                  </span>
                </div>
                <div
                  style={{
                    flex: 1,
                    minHeight: isCompact ? 46 : 64,
                    display: 'grid',
                    gridTemplateColumns: `repeat(${monthlyRatios.length}, minmax(0, 1fr))`,
                    gap: 5,
                    alignItems: 'end',
                  }}
                >
                  {monthlyRatios.map((m) => {
                    const ratioPct = Math.round((m.active / Math.max(1, m.total)) * 100);
                    const barPct = m.active > 0 ? Math.max(10, ratioPct) : 4;
                    return (
                      <div
                        key={m.month}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          height: '100%',
                          gap: 4,
                        }}
                      >
                        <div
                          style={{
                            width: '100%',
                            flex: 1,
                            backgroundColor: theme.trackBg,
                            borderRadius: 4,
                            overflow: 'hidden',
                            display: 'flex',
                            alignItems: 'flex-end',
                          }}
                        >
                          <div
                            style={{
                              width: '100%',
                              height: `${barPct}%`,
                              borderRadius: 4,
                              backgroundColor: ratioPct >= 80 ? theme.accent : ratioPct >= 45 ? theme.heatmapLevels[2] : theme.heatmapLevels[1],
                            }}
                          />
                        </div>
                        <span
                          style={{
                            fontFamily: "'IBM Plex Mono', monospace",
                            fontSize: 9.5,
                            color: theme.muted,
                            lineHeight: 1,
                          }}
                        >
                          {formatMonthShort(m.month, lang)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </SlideFrame>
        );
      }

      case 'tempo': {
        const weekdays = wrapped.weekdayDistribution || [];
        const maxWd = Math.max(1, ...weekdays.map((w) => w.contributions));
        const peakWd = weekdays.reduce(
          (best, cur) => (!best || cur.contributions > best.contributions ? cur : best),
          null
        );
        const hours = wrapped.hours?.distribution || [];
        const hasHours =
          (wrapped.hours?.totalSampled || 0) > 0 &&
          wrapped.hours?.peakHour !== null &&
          wrapped.hours?.peakHour !== undefined;
        const maxHr = Math.max(1, ...hours.map((h) => h.count));
        const weekendShare =
          typeof wrapped.weekendShare === 'number' ? wrapped.weekendShare : null;

        const callouts = [
          peakWd && peakWd.contributions > 0
            ? {
                key: 'day',
                label: t.peakDayShort,
                value: formatWeekdayLong(peakWd.weekday, lang),
                accentColor: theme.accentText,
                mono: false,
                highlight: true,
              }
            : null,
          hasHours
            ? {
                key: 'hour',
                label: t.peakHourLabel,
                value: formatHourRange(wrapped.hours.peakHour).replace(' - ', '-'),
                accentColor: theme.accent2Text,
                mono: true,
                highlight: false,
              }
            : null,
          weekendShare !== null
            ? {
                key: 'weekend',
                label: t.weekendShareLabel,
                value: formatPercent(weekendShare),
                accentColor: theme.accent3Text,
                mono: true,
                highlight: false,
              }
            : null,
        ].filter(Boolean);

        return (
          <SlideFrame title={t.tempoTitle} sectionGap={L.sectionGap} titleSize={L.titleSize} theme={theme}>
            {callouts.length > 0 && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${callouts.length}, minmax(0, 1fr))`,
                  gap: isCompact ? 8 : 10,
                  flexShrink: 0,
                }}
              >
                {callouts.map((c) => (
                  <div
                    key={c.key}
                    style={{
                      backgroundColor: theme.panel,
                      border: `1.5px solid ${c.highlight ? theme.borderStrong : theme.border}`,
                      borderRadius: 12,
                      padding: isCompact ? '9px 10px' : '12px 13px',
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 10.5,
                        color: c.accentColor,
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {c.label}
                    </div>
                    <div
                      style={{
                        fontFamily: c.mono ? "'IBM Plex Mono', monospace" : undefined,
                        fontSize: c.mono ? (isCompact ? 15 : 17) : (isCompact ? 16 : 19),
                        fontWeight: c.mono ? 700 : 800,
                        color: theme.ink,
                        marginTop: 4,
                        lineHeight: 1.15,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {c.value}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {weekdays.length > 0 && (
              <div
                style={{
                  ...panelBoxBase,
                  flex: hasHours ? 1.1 : 1,
                  minHeight: 0,
                  padding: isCompact ? '10px 12px' : '14px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: isCompact ? 4 : 6,
                }}
              >
                {weekdays.map((w) => {
                  const isPeak = peakWd && w.weekday === peakWd.weekday && w.contributions > 0;
                  const isWeekend = w.weekday === 0 || w.weekday === 6;
                  const pct = Math.max(3, Math.round((w.contributions / maxWd) * 100));
                  return (
                    <div key={w.weekday} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span
                        style={{
                          width: 32,
                          flexShrink: 0,
                          fontFamily: "'IBM Plex Mono', monospace",
                          fontSize: 11,
                          fontWeight: isPeak ? 700 : 500,
                          color: isPeak ? theme.accentText : theme.muted,
                        }}
                      >
                        {formatWeekdayShort(w.weekday, lang)}
                      </span>
                      <div
                        style={{
                          flex: 1,
                          height: isCompact ? 9 : 13,
                          backgroundColor: theme.trackBg,
                          borderRadius: 6,
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${w.contributions > 0 ? pct : 0}%`,
                            height: '100%',
                            background: isPeak
                              ? `linear-gradient(90deg, ${theme.accent} 0%, ${theme.accent2} 100%)`
                              : isWeekend
                                ? theme.accent3
                                : theme.heatmapLevels[2],
                            borderRadius: 6,
                          }}
                        />
                      </div>
                      <span
                        style={{
                          width: 44,
                          flexShrink: 0,
                          textAlign: 'right',
                          fontFamily: "'IBM Plex Mono', monospace",
                          fontSize: 11,
                          fontWeight: isPeak ? 700 : 500,
                          color: theme.ink,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {formatNumber(w.contributions, lang)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {hasHours && hours.length === 24 && (
              <div
                style={{
                  ...panelBoxBase,
                  flex: 0.9,
                  minHeight: 0,
                  padding: isCompact ? '10px 12px 8px' : '14px 14px 11px',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-end',
                    gap: 3,
                    flex: 1,
                    minHeight: isCompact ? 42 : 66,
                  }}
                >
                  {hours.map((h) => {
                    const isPeak = h.hour === wrapped.hours.peakHour && h.count > 0;
                    const pct = h.count > 0 ? Math.max(10, Math.round((h.count / maxHr) * 100)) : 5;
                    return (
                      <div
                        key={h.hour}
                        style={{
                          flex: 1,
                          height: `${pct}%`,
                          borderRadius: 2,
                          backgroundColor: isPeak
                            ? theme.accent2
                            : h.count > 0
                              ? theme.heatmapLevels[2]
                              : theme.trackBg,
                        }}
                      />
                    );
                  })}
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: 10,
                    color: theme.muted,
                    marginTop: 6,
                    flexShrink: 0,
                  }}
                >
                  <span>00</span>
                  <span>06</span>
                  <span>12</span>
                  <span>18</span>
                  <span>23</span>
                </div>
                {wrapped.sampling && (
                  <div style={{ fontSize: 10.5, color: theme.muted, marginTop: 6, lineHeight: 1.3, flexShrink: 0 }}>
                    {td.sampleCaption(
                      wrapped.sampling.commitCount,
                      wrapped.sampling.repoCount,
                      formatTzLabel(wrapped.meta.tzOffsetMinutes)
                    )}
                  </div>
                )}
              </div>
            )}
          </SlideFrame>
        );
      }

      case 'languages': {
        // Keep the same top 5 languages across all formats so switching 9:16 / 4:5 / 1:1 never drops rows.
        const items = (wrapped.languages?.items || []).slice(0, 5).map((item, idx) => ({
          ...item,
          displayColor: getVisibleLanguageColor(item.color, theme, idx),
        }));
        const top = items[0];
        const sumPct = Math.max(1, items.reduce((acc, it) => acc + (Number(it.percentage) || 0), 0));

        return (
          <SlideFrame title={t.languagesTitle} sectionGap={L.sectionGap} titleSize={L.titleSize} theme={theme}>
            {top && (
              <div
                style={{
                  ...heroBoxBase,
                  padding: isCompact ? '13px 16px' : isFeed ? '18px 20px' : '22px 22px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexShrink: 0,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: isCompact ? 16 : 20,
                      height: isCompact ? 16 : 20,
                      borderRadius: 6,
                      backgroundColor: top.displayColor,
                      border: `2px solid ${theme.ink}`,
                      flexShrink: 0,
                    }}
                  />
                  <span
                    style={{
                      fontSize: isCompact ? 24 : isFeed ? 30 : 34,
                      fontWeight: 800,
                      color: theme.ink,
                      lineHeight: 1.05,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {top.name}
                  </span>
                </div>
                <span
                  style={{
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: isCompact ? 20 : isFeed ? 24 : 28,
                    fontWeight: 700,
                    color: theme.accentText,
                    flexShrink: 0,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {formatPercent(top.percentage)}
                </span>
              </div>
            )}

            {items.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  height: isCompact ? 14 : 20,
                  borderRadius: 8,
                  overflow: 'hidden',
                  gap: 3,
                  flexShrink: 0,
                }}
                aria-hidden="true"
              >
                {items.map((item) => (
                  <div
                    key={item.name}
                    style={{
                      width: `${Math.max(4, (item.percentage / sumPct) * 100)}%`,
                      height: '100%',
                      backgroundColor: item.displayColor,
                    }}
                  />
                ))}
              </div>
            )}

            <div
              style={{
                ...panelBoxBase,
                flex: 1,
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-evenly',
                gap: isCompact ? 6 : 10,
                padding: isCompact ? '10px 14px' : '14px 18px',
              }}
            >
              {items.map((item) => (
                <div key={item.name}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: isCompact ? 4 : 6,
                      fontSize: isCompact ? 12.5 : 14,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span
                        aria-hidden="true"
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: 3,
                          backgroundColor: item.displayColor,
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ fontWeight: 700, color: theme.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.name}
                      </span>
                    </div>
                    <span
                      style={{
                        fontFamily: "'IBM Plex Mono', monospace",
                        fontWeight: 600,
                        color: theme.muted,
                        fontVariantNumeric: 'tabular-nums',
                        flexShrink: 0,
                      }}
                    >
                      {formatPercent(item.percentage)}
                    </span>
                  </div>
                  <div style={{ height: isCompact ? 8 : 11, borderRadius: 6, backgroundColor: theme.trackBg, overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.max(3, item.percentage)}%`,
                        height: '100%',
                        borderRadius: 6,
                        backgroundColor: item.displayColor,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div style={{ fontSize: 11, color: theme.muted, flexShrink: 0 }}>
              {wrapped.languages.basis === 'bytes' ? td.languagesBasisBytes : td.languagesBasisRepos}
            </div>
          </SlideFrame>
        );
      }

      case 'repositories': {
        // Keep the same top 5 repos across all formats so switching size never drops items.
        const repos = (wrapped.topRepositories || []).slice(0, 5);
        const topRepo = repos[0];
        const podiumRest = repos.slice(1, 3);
        const tailRepos = repos.slice(3);

        const repoMetric = (repo) =>
          repo.totalContributions !== null && repo.totalContributions !== undefined
            ? { val: formatNumber(repo.totalContributions, lang), label: t.contribUnit }
            : { val: formatNumber(repo.stars, lang), label: t.starsUnit };

        return (
          <SlideFrame title={t.reposTitle} sectionGap={L.sectionGap} titleSize={L.titleSize} theme={theme}>
            {topRepo && (
              <div
                style={{
                  ...heroBoxBase,
                  flex: tailRepos.length === 0 ? 1.1 : 0.95,
                  minHeight: 0,
                  padding: isCompact ? '12px 15px' : isFeed ? '16px 18px' : '20px 20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '2px 8px',
                        borderRadius: 6,
                        backgroundColor: theme.accent,
                        color: theme.inkOnAccent,
                        fontFamily: "'IBM Plex Mono', monospace",
                        fontSize: 11,
                        fontWeight: 700,
                      }}
                    >
                      #1
                    </span>
                    {topRepo.language && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: theme.ink, fontWeight: 600 }}>
                        <span
                          aria-hidden="true"
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: 99,
                            backgroundColor: getVisibleLanguageColor(topRepo.languageColor, theme, 0),
                          }}
                        />
                        {topRepo.language}
                      </span>
                    )}
                    {topRepo.isExternal && (
                      <span style={{ fontSize: 11, fontFamily: "'IBM Plex Mono', monospace", color: theme.accent2Text }}>
                        {t.externalBadge}
                      </span>
                    )}
                  </div>
                  {topRepo.owner && (
                    <div
                      style={{
                        fontFamily: "'IBM Plex Mono', monospace",
                        fontSize: 11,
                        color: theme.muted,
                        marginTop: 8,
                      }}
                    >
                      {topRepo.owner}/
                    </div>
                  )}
                  <div
                    style={{
                      fontSize: isCompact ? 17 : isFeed ? 20 : 22,
                      fontWeight: 800,
                      color: theme.ink,
                      marginTop: 2,
                      lineHeight: 1.18,
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {topRepo.name || topRepo.nameWithOwner}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      fontSize: isCompact ? 24 : isFeed ? 28 : 34,
                      fontWeight: 700,
                      color: theme.accentText,
                      lineHeight: 1,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {repoMetric(topRepo).val}
                  </div>
                  <div style={{ fontSize: 11, color: theme.muted, marginTop: 4 }}>
                    {repoMetric(topRepo).label}
                  </div>
                </div>
              </div>
            )}

            {podiumRest.length > 0 && (
              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  display: 'grid',
                  gridTemplateColumns: podiumRest.length === 1 ? '1fr' : 'repeat(2, minmax(0, 1fr))',
                  gap: isCompact ? 8 : 10,
                }}
              >
                {podiumRest.map((repo, i) => {
                  const rank = i + 2;
                  const metric = repoMetric(repo);
                  const accentChip = rank === 2 ? theme.accent2 : theme.accent3;
                  const onChip = rank === 2 ? theme.inkOnAccent2 : theme.inkOnAccent3;
                  return (
                    <div
                      key={repo.nameWithOwner}
                      style={{
                        backgroundColor: theme.panel,
                        border: `1px solid ${theme.border}`,
                        borderRadius: 12,
                        padding: isCompact ? '10px 12px' : '15px 15px',
                        minWidth: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <span
                            style={{
                              padding: '2px 7px',
                              borderRadius: 5,
                              backgroundColor: accentChip,
                              color: onChip,
                              fontFamily: "'IBM Plex Mono', monospace",
                              fontSize: 10.5,
                              fontWeight: 700,
                            }}
                          >
                            #{rank}
                          </span>
                          {repo.language && (
                            <span
                              style={{
                                fontSize: 10.5,
                                color: theme.muted,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {repo.language}
                            </span>
                          )}
                        </div>
                        <div
                          style={{
                            fontSize: isCompact ? 13.5 : 16,
                            fontWeight: 700,
                            color: theme.ink,
                            marginTop: 8,
                            lineHeight: 1.24,
                            overflowWrap: 'anywhere',
                          }}
                        >
                          {repo.name || repo.nameWithOwner}
                        </div>
                        {repo.isExternal && repo.owner && (
                          <div
                            style={{
                              fontFamily: "'IBM Plex Mono', monospace",
                              fontSize: 10,
                              color: theme.accent2Text,
                              marginTop: 3,
                            }}
                          >
                            {repo.owner}
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                        <span
                          style={{
                            fontFamily: "'IBM Plex Mono', monospace",
                            fontSize: isCompact ? 19 : 24,
                            fontWeight: 700,
                            color: theme.ink,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {metric.val}
                        </span>
                        <span style={{ fontSize: 10.5, color: theme.muted }}>{metric.label}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {tailRepos.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: isCompact ? 7 : 9, flexShrink: 0 }}>
                {tailRepos.map((repo, i) => {
                  const rank = i + 4;
                  const metric = repoMetric(repo);
                  return (
                    <div
                      key={repo.nameWithOwner}
                      style={{
                        backgroundColor: theme.panel,
                        border: `1px solid ${theme.border}`,
                        borderRadius: 10,
                        padding: isCompact ? '9px 12px' : '13px 16px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                        <span
                          style={{
                            fontFamily: "'IBM Plex Mono', monospace",
                            fontSize: 11.5,
                            fontWeight: 700,
                            color: theme.muted,
                            width: 22,
                            flexShrink: 0,
                          }}
                        >
                          #{rank}
                        </span>
                        <span
                          style={{
                            fontSize: isCompact ? 13 : 14.5,
                            fontWeight: 700,
                            color: theme.ink,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {repo.nameWithOwner}
                        </span>
                      </div>
                      <span
                        style={{
                          fontFamily: "'IBM Plex Mono', monospace",
                          fontSize: isCompact ? 14 : 16,
                          fontWeight: 700,
                          color: theme.accentText,
                          flexShrink: 0,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {metric.val}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </SlideFrame>
        );
      }

      case 'collaboration': {
        const actionItems = [
          { label: td.pullRequests, value: wrapped.totals.pullRequests, color: theme.accent },
          { label: td.reviews, value: wrapped.totals.reviews, color: theme.accent2 },
          { label: td.issues, value: wrapped.totals.issues, color: theme.accent3 },
          { label: td.newRepos, value: wrapped.totals.newRepositories, color: seriesColor(3) },
        ].filter((item) => item.value !== null && item.value !== undefined);

        const totalActions = actionItems.reduce((acc, item) => acc + (Number(item.value) || 0), 0);
        const maxAction = Math.max(1, ...actionItems.map((it) => Number(it.value) || 0));
        const extRepos = wrapped.totals.externalRepositories;

        return (
          <SlideFrame title={t.collabTitle} sectionGap={L.sectionGap} titleSize={L.titleSize} theme={theme}>
            <div
              style={{
                ...heroBoxBase,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
                flexShrink: 0,
              }}
            >
              <div style={{ fontSize: isCompact ? 12.5 : 14, color: theme.ink, fontWeight: 600, flex: 1 }}>
                {t.collabTotalLabel}
              </div>
              <div
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: isCompact ? 34 : isFeed ? 42 : 48,
                  fontWeight: 700,
                  color: theme.accentText,
                  lineHeight: 1,
                  flexShrink: 0,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formatNumber(totalActions, lang)}
              </div>
            </div>

            <div
              style={{
                ...panelBoxBase,
                flex: 1,
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-evenly',
                gap: isCompact ? 8 : 12,
              }}
            >
              {actionItems.map((item) => {
                const pct = item.value > 0 ? Math.max(5, Math.round((item.value / maxAction) * 100)) : 0;
                return (
                  <div key={item.label}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        marginBottom: 6,
                      }}
                    >
                      <span style={{ fontSize: isCompact ? 13 : 15, color: theme.ink, fontWeight: 600 }}>
                        {item.label}
                      </span>
                      <span
                        style={{
                          fontFamily: "'IBM Plex Mono', monospace",
                          fontSize: isCompact ? 17 : 21,
                          fontWeight: 700,
                          color: theme.ink,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {formatNumber(item.value, lang)}
                      </span>
                    </div>
                    <div style={{ height: isCompact ? 9 : 12, borderRadius: 6, backgroundColor: theme.trackBg, overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${pct}%`,
                          height: '100%',
                          borderRadius: 6,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {extRepos !== null && extRepos !== undefined && (
              <div
                style={{
                  ...panelBoxBase,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: isCompact ? '10px 13px' : '14px 16px',
                  flexShrink: 0,
                }}
              >
                <span style={{ fontSize: 13, color: theme.muted, fontWeight: 600 }}>{td.externalRepos}</span>
                <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 19, fontWeight: 700, color: theme.accent2Text, fontVariantNumeric: 'tabular-nums' }}>
                  {formatNumber(extRepos, lang)}
                </span>
              </div>
            )}
          </SlideFrame>
        );
      }

      case 'persona': {
        return (
          <SlideFrame title={t.personaTitle} sectionGap={L.sectionGap} titleSize={L.titleSize} theme={theme}>
            <div
              style={{
                ...heroBoxBase,
                flex: 1,
                minHeight: 0,
                padding: isCompact ? '20px 20px' : '32px 28px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                gap: isCompact ? 14 : isFeed ? 20 : 24,
              }}
            >
              <HeroCommitAccent theme={theme} />
              <PersonaEmblem
                personaId={wrapped.persona?.id}
                theme={theme}
                size={isStory ? 160 : isFeed ? 136 : 100}
              />

              <div
                style={{
                  fontSize: isStory ? 44 : isFeed ? 38 : 30,
                  fontWeight: 800,
                  color: theme.ink,
                  margin: 0,
                  lineHeight: 1.08,
                  letterSpacing: '-0.02em',
                  textWrap: 'balance',
                }}
              >
                {personaCopy?.label}
              </div>

              <div
                aria-hidden="true"
                style={{
                  width: 56,
                  height: 4,
                  borderRadius: 2,
                  background: `linear-gradient(90deg, ${theme.accent} 0%, ${theme.accent2} 100%)`,
                }}
              />

              <div
                style={{
                  width: '100%',
                  backgroundColor: theme.panel,
                  border: `1px solid ${theme.border}`,
                  borderRadius: 12,
                  padding: isCompact ? '12px 14px' : '16px 20px',
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ fontSize: isCompact ? 13.5 : 15, lineHeight: 1.55, color: theme.ink }}>
                  {personaCopy?.describe(wrapped.persona.evidence)}
                </div>
              </div>
            </div>
          </SlideFrame>
        );
      }

      case 'summary':
      default: {
        const topLangItem = wrapped.languages?.items?.[0];
        const topLang = topLangItem?.name || '-';
        const topLangColor = topLangItem
          ? getVisibleLanguageColor(topLangItem.color, theme, 0)
          : theme.accent;
        const topRepo = wrapped.topRepositories?.[0]?.name || wrapped.topRepositories?.[0]?.nameWithOwner || '-';
        const days = wrapped.calendar?.days || [];
        const hasProfileName = Boolean(wrapped.profile.name && wrapped.profile.name.trim());

        return (
          <SlideFrame sectionGap={L.sectionGap} titleSize={L.titleSize} theme={theme}>
            <div style={{ display: 'flex', alignItems: 'center', gap: isCompact ? 12 : 14, flexShrink: 0 }}>
              <SlideAvatar
                profile={wrapped.profile}
                size={isCompact ? 48 : isFeed ? 54 : 60}
                theme={theme}
                ringColor={theme.accent2}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: isCompact ? 18 : 22,
                    fontWeight: 800,
                    color: theme.ink,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {hasProfileName ? wrapped.profile.name : `@${wrapped.profile.login}`}
                </div>
                <div
                  style={{
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: 12,
                    color: theme.accentText,
                    marginTop: 2,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  @{wrapped.profile.login} | {wrapped.meta.year}
                </div>
              </div>
            </div>

            <div
              style={{
                flex: 1,
                minHeight: 0,
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gridTemplateRows: 'repeat(2, minmax(0, 1fr))',
                gap: isCompact ? 8 : 12,
              }}
            >
              <div
                style={{
                  ...heroBoxBase,
                  borderRadius: 12,
                  padding: L.cardPad,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ fontSize: 11.5, color: theme.accentText, fontWeight: 600 }}>
                  {td.kpiContributions}
                </div>
                <div
                  style={{
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: isCompact ? 26 : isFeed ? 32 : 36,
                    fontWeight: 700,
                    color: theme.ink,
                    lineHeight: 1.05,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {wrapped.totals.contributions !== null
                    ? formatNumber(wrapped.totals.contributions, lang)
                    : '-'}
                </div>
              </div>

              <div
                style={{
                  ...panelBoxBase,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ fontSize: 11.5, color: theme.accent2Text, fontWeight: 600 }}>
                  {td.kpiStreak}
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                  <span
                    style={{
                      fontFamily: "'IBM Plex Mono', monospace",
                      fontSize: isCompact ? 26 : isFeed ? 32 : 36,
                      fontWeight: 700,
                      color: theme.ink,
                      lineHeight: 1.05,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {formatNumber(wrapped.streaks.longestStreak.days, lang)}
                  </span>
                  <span style={{ fontSize: isCompact ? 12 : 14, color: theme.muted, fontWeight: 600 }}>
                    {td.daysUnit}
                  </span>
                </div>
              </div>

              <div
                style={{
                  ...panelBoxBase,
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ fontSize: 11.5, color: theme.muted, fontWeight: 600 }}>{t.topLangLabel}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <span
                    aria-hidden="true"
                    style={{ width: 11, height: 11, borderRadius: 3, backgroundColor: topLangColor, flexShrink: 0 }}
                  />
                  <span
                    style={{
                      fontSize: isCompact ? 16 : 20,
                      fontWeight: 800,
                      color: theme.ink,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {topLang}
                  </span>
                </div>
              </div>

              <div
                style={{
                  ...panelBoxBase,
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ fontSize: 11.5, color: theme.muted, fontWeight: 600 }}>{t.topRepoLabel}</div>
                <div
                  style={{
                    fontSize: isCompact ? 14 : 16.5,
                    fontWeight: 800,
                    color: theme.ink,
                    lineHeight: 1.22,
                    overflowWrap: 'anywhere',
                  }}
                >
                  {topRepo}
                </div>
              </div>
            </div>

            {personaCopy && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  backgroundColor: theme.elevated,
                  border: `1px solid ${theme.border}`,
                  borderRadius: 12,
                  padding: isCompact ? '10px 13px' : '13px 16px',
                  flexShrink: 0,
                }}
              >
                <span style={{ fontSize: 12, color: theme.muted, fontWeight: 600 }}>{td.personaTitle}</span>
                <span style={{ fontSize: isCompact ? 14.5 : 17, fontWeight: 800, color: theme.accent3Text }}>
                  {personaCopy.label}
                </span>
              </div>
            )}

            {days.length > 0 && (
              <div style={{ ...panelBoxBase, padding: L.heatmapPad, flexShrink: 0 }}>
                <FullYearHeatmap days={days} theme={theme} cell={7} gap={2} />
              </div>
            )}
          </SlideFrame>
        );
      }
    }
  };

  const topGlowPos = slideNumber % 2 === 0 ? '88% 8%' : '14% 10%';
  const bottomGlowPos = slideNumber % 2 === 0 ? '12% 90%' : '86% 88%';

  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        backgroundColor: theme.bg,
        backgroundImage: `radial-gradient(circle at ${topGlowPos}, ${theme.glowTop} 0%, transparent 48%), radial-gradient(circle at ${bottomGlowPos}, ${theme.glowBottom} 0%, transparent 46%)`,
        color: theme.ink,
        fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
        padding: `${L.topPad}px ${L.sidePad}px ${L.bottomPad}px`,
        display: 'flex',
        flexDirection: 'column',
        gap: L.bodyGapY,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      {header}
      {renderBody()}
      {footer}
    </div>
  );
}

import { escapeXml, truncateText } from '../../utils/svgEscape.js';

const THEMES = {
  moss: {
    bg: '#0B0E0D',
    panel: '#141917',
    border: '#2B3530',
    ink: '#F2EFE9',
    muted: '#B8BEB9',
    accent: '#3DDC84',
    accentText: '#6EE7A8',
    levels: ['#1C2320', '#164631', '#1F7A4D', '#2EB36C', '#3DDC84'],
  },
  paper: {
    bg: '#F2EFE9',
    panel: '#E7E3DA',
    border: '#BEB8AC',
    ink: '#141917',
    muted: '#424A45',
    accent: '#116B3E',
    accentText: '#116B3E',
    levels: ['#DCD7CD', '#9FD8B8', '#52B480', '#1E8A52', '#116B3E'],
  },
};

function levelToIndex(level) {
  switch (level) {
    case 'FIRST_QUARTILE':
      return 1;
    case 'SECOND_QUARTILE':
      return 2;
    case 'THIRD_QUARTILE':
      return 3;
    case 'FOURTH_QUARTILE':
      return 4;
    default:
      return 0;
  }
}

function buildHeatmapRects(days, palette) {
  const recent = (days || []).slice(-35 * 7); // Last 35 weeks fit crisply inside card width
  if (recent.length === 0) return '';

  const cell = 7;
  const gap = 3;
  const startX = 40;
  const startY = 266;
  const rects = [];

  let col = 0;
  for (let i = 0; i < recent.length; i += 1) {
    const day = recent[i];
    const row = typeof day.weekday === 'number' ? day.weekday : i % 7;
    if (i > 0 && row === 0) col += 1;
    const x = startX + col * (cell + gap);
    const y = startY + row * (cell + gap);
    if (x > 792) break;
    const fill = palette.levels[levelToIndex(day.level)] || palette.levels[0];
    rects.push(
      `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${fill}" />`
    );
  }
  return rects.join('');
}

function formatCompact(value) {
  if (value === null || value === undefined) return 'N/A';
  return Number(value).toLocaleString('en-US');
}

export function buildSummarySvg(wrapped, { theme = 'moss' } = {}) {
  const palette = THEMES[theme] || THEMES.moss;
  const year = escapeXml(wrapped?.meta?.year ?? '');
  const login = escapeXml(truncateText(wrapped?.profile?.login || 'unknown', 28));
  const displayName = escapeXml(truncateText(wrapped?.profile?.name || wrapped?.profile?.login || 'GitHub User', 30));
  const totalContrib = formatCompact(wrapped?.totals?.contributions);
  const longestStreak = `${wrapped?.streaks?.longestStreak?.days ?? 0}d`;
  const activeDays = `${wrapped?.streaks?.activeDays ?? 0}d`;
  const topLang = escapeXml(truncateText(wrapped?.languages?.items?.[0]?.name || 'N/A', 18));
  const topRepo = escapeXml(truncateText(wrapped?.topRepositories?.[0]?.name || 'N/A', 26));
  const heatmapRects = buildHeatmapRects(wrapped?.calendar?.days || [], palette);
  const initials = escapeXml(
    String(wrapped?.profile?.name || wrapped?.profile?.login || 'GH')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] || '')
      .join('')
      .toUpperCase() || 'GH'
  );

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="840" height="400" viewBox="0 0 840 400" role="img" aria-label="GitHub Wrapped ${year} for @${login}">
  <rect x="0" y="0" width="840" height="400" rx="18" fill="${palette.bg}" stroke="${palette.border}" stroke-width="2" />
  <rect x="40" y="34" width="54" height="54" rx="12" fill="${palette.panel}" stroke="${palette.accent}" stroke-width="2" />
  <text x="67" y="68" text-anchor="middle" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="20" font-weight="700" fill="${palette.accentText}">${initials}</text>

  <text x="112" y="57" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="24" font-weight="700" fill="${palette.ink}">${displayName}</text>
  <text x="112" y="80" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" fill="${palette.muted}">@${login}</text>

  <text x="800" y="58" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="600" fill="${palette.accentText}">GITHUB WRAPPED ${year}</text>
  <text x="800" y="80" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" fill="${palette.muted}">gitwrap.senahoj.my.id</text>

  <line x1="40" y1="112" x2="800" y2="112" stroke="${palette.border}" stroke-width="1" />

  <text x="40" y="144" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="13" font-weight="600" fill="${palette.muted}">Total contributions</text>
  <text x="40" y="196" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="48" font-weight="700" fill="${palette.ink}">${escapeXml(totalContrib)}</text>

  <rect x="310" y="128" width="150" height="84" rx="10" fill="${palette.panel}" stroke="${palette.border}" stroke-width="1" />
  <text x="328" y="156" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="12" fill="${palette.muted}">Longest streak</text>
  <text x="328" y="192" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="26" font-weight="700" fill="${palette.accentText}">${escapeXml(longestStreak)}</text>

  <rect x="476" y="128" width="148" height="84" rx="10" fill="${palette.panel}" stroke="${palette.border}" stroke-width="1" />
  <text x="494" y="156" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="12" fill="${palette.muted}">Active days</text>
  <text x="494" y="192" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="26" font-weight="700" fill="${palette.ink}">${escapeXml(activeDays)}</text>

  <rect x="640" y="128" width="160" height="84" rx="10" fill="${palette.panel}" stroke="${palette.border}" stroke-width="1" />
  <text x="658" y="156" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="12" fill="${palette.muted}">Top language</text>
  <text x="658" y="190" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="20" font-weight="700" fill="${palette.ink}">${topLang}</text>

  <text x="40" y="250" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="12" fill="${palette.muted}">Top repository: ${topRepo}</text>
  <text x="800" y="250" text-anchor="end" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="12" fill="${palette.muted}">Activity grid</text>

  ${heatmapRects}

  <text x="40" y="366" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" fill="${palette.muted}">Source: GitHub API via gitwrap.senahoj.my.id/u/${login}/${year}</text>
</svg>`;
}

export function buildErrorSvg(message, { theme = 'moss' } = {}) {
  const palette = THEMES[theme] || THEMES.moss;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="840" height="160" viewBox="0 0 840 160" role="img" aria-label="GitHub Wrapped unavailable">
  <rect x="0" y="0" width="840" height="160" rx="14" fill="${palette.bg}" stroke="${palette.border}" stroke-width="2" />
  <text x="40" y="64" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="13" font-weight="600" fill="${palette.accentText}">GITHUB WRAPPED</text>
  <text x="40" y="102" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="18" font-weight="600" fill="${palette.ink}">${escapeXml(truncateText(message, 68))}</text>
</svg>`;
}

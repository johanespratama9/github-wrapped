import React, { useMemo, useState } from 'react';
import { formatIsoDate, formatMonthShort } from '../utils/formatters.js';
import { levelToHeatColor, MOSS_THEME } from '../features/wrapped/themes.js';

export default function ContributionHeatmap({
  days,
  lang = 'id',
  theme = MOSS_THEME,
  compact = false,
  interactive = true,
  legendLess = 'Sedikit',
  legendMore = 'Banyak',
}) {
  const [selectedDay, setSelectedDay] = useState(null);

  const { columns, monthMarkers } = useMemo(() => {
    if (!days || days.length === 0) return { columns: [], monthMarkers: [] };

    const cols = [];
    let currentCol = Array(7).fill(null);

    for (let i = 0; i < days.length; i += 1) {
      const day = days[i];
      const wd = typeof day.weekday === 'number' ? day.weekday : new Date(`${day.date}T00:00:00Z`).getUTCDay();
      if (i > 0 && wd === 0) {
        cols.push(currentCol);
        currentCol = Array(7).fill(null);
      }
      currentCol[wd] = day;
    }
    cols.push(currentCol);

    const markers = [];
    let lastMonth = '';
    for (let c = 0; c < cols.length; c += 1) {
      const firstValid = cols[c].find(Boolean);
      if (!firstValid) continue;
      const monthStr = firstValid.date.slice(5, 7);
      if (monthStr !== lastMonth) {
        markers.push({ col: c, month: Number(monthStr) });
        lastMonth = monthStr;
      }
    }

    return { columns: cols, monthMarkers: markers };
  }, [days]);

  if (columns.length === 0) return null;

  const cellSize = compact ? 8 : 12;
  const gap = compact ? 2 : 3;
  const labelHeight = compact ? 0 : 18;
  const width = columns.length * (cellSize + gap) - gap;
  const height = labelHeight + 7 * (cellSize + gap) - gap;

  return (
    <div className="w-full">
      <div className="w-full overflow-x-auto pb-1">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className={compact ? 'h-auto w-full' : 'h-auto min-w-[680px] w-full max-w-full'}
          role="img"
          aria-label={lang === 'id' ? 'Peta kontribusi GitHub sepanjang tahun' : 'GitHub contribution grid for the year'}
        >
          {!compact &&
            monthMarkers.map((m) => (
              <text
                key={`${m.col}-${m.month}`}
                x={m.col * (cellSize + gap)}
                y={12}
                fontSize="10"
                fill={theme.muted}
                fontFamily="IBM Plex Mono, monospace"
              >
                {formatMonthShort(m.month, lang)}
              </text>
            ))}

          {columns.map((col, cIdx) =>
            col.map((day, rIdx) => {
              if (!day) return null;
              const x = cIdx * (cellSize + gap);
              const y = labelHeight + rIdx * (cellSize + gap);
              const isSelected = selectedDay?.date === day.date;
              const label =
                lang === 'id'
                  ? `${day.count} kontribusi pada ${formatIsoDate(day.date, lang)}`
                  : `${day.count} contributions on ${formatIsoDate(day.date, lang)}`;

              return (
                <rect
                  key={day.date}
                  x={x}
                  y={y}
                  width={cellSize}
                  height={cellSize}
                  rx={compact ? 1.5 : 2.5}
                  fill={levelToHeatColor(day.level, theme)}
                  stroke={isSelected ? theme.ink : 'none'}
                  strokeWidth={isSelected ? 1.5 : 0}
                  tabIndex={interactive && !compact ? 0 : undefined}
                  aria-label={interactive && !compact ? label : undefined}
                  role={interactive && !compact ? 'button' : undefined}
                  onMouseEnter={interactive && !compact ? () => setSelectedDay(day) : undefined}
                  onFocus={interactive && !compact ? () => setSelectedDay(day) : undefined}
                  onClick={interactive && !compact ? () => setSelectedDay(day) : undefined}
                  onKeyDown={
                    interactive && !compact
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedDay(day);
                          }
                        }
                      : undefined
                  }
                  style={interactive && !compact ? { cursor: 'pointer' } : undefined}
                />
              );
            })
          )}
        </svg>
      </div>

      {!compact && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ink-muted)]">
          <div className="min-h-[20px] font-mono-data" aria-live="polite">
            {selectedDay ? (
              <span className="text-[var(--ink)]">
                {formatIsoDate(selectedDay.date, lang)}:{' '}
                <strong className="text-[var(--accent-text)]">{selectedDay.count}</strong>{' '}
                {lang === 'id' ? 'kontribusi' : 'contributions'}
              </span>
            ) : (
              <span>
                {lang === 'id'
                  ? 'Pilih atau fokuskan kotak untuk melihat detail harian.'
                  : 'Select or focus any square to inspect daily details.'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span>{legendLess}</span>
            {theme.heatmapLevels.map((color) => (
              <span
                key={color}
                className="inline-block h-3 w-3 rounded-[2px]"
                style={{ backgroundColor: color }}
              />
            ))}
            <span>{legendMore}</span>
          </div>
        </div>
      )}
    </div>
  );
}

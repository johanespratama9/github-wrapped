import { getLanguageColor } from '../github/restClient.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function flattenCalendarDays(weeks, year) {
  const map = new Map();
  for (const week of weeks || []) {
    for (const day of week?.contributionDays || []) {
      if (!day?.date || !day.date.startsWith(`${year}-`)) continue;
      map.set(day.date, {
        date: day.date,
        count: Math.max(0, Number(day.contributionCount) || 0),
        level: day.contributionLevel || 'NONE',
        weekday:
          typeof day.weekday === 'number'
            ? day.weekday
            : new Date(`${day.date}T00:00:00Z`).getUTCDay(),
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
}

function daysBetweenIso(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / MS_PER_DAY);
}

export function computeStreaks(days, year, now = new Date()) {
  if (!days || days.length === 0) {
    return {
      longestStreak: { days: 0, startDate: null, endDate: null },
      currentStreak: { days: 0, startDate: null, endDate: null },
      activeDays: 0,
      totalDaysInPeriod: 0,
      activeWeeks: 0,
      totalWeeksInPeriod: 0,
    };
  }

  const todayIso = now.toISOString().slice(0, 10);
  const isCurrentYear = year === now.getUTCFullYear();
  const effectiveDays = isCurrentYear ? days.filter((d) => d.date <= todayIso) : days;
  const totalDaysInPeriod = effectiveDays.length;

  let activeDays = 0;
  let longest = { days: 0, startDate: null, endDate: null };
  let runLen = 0;
  let runStart = null;
  let prevDate = null;

  for (const day of effectiveDays) {
    if (day.count > 0) {
      activeDays += 1;
      if (runLen > 0 && prevDate && daysBetweenIso(prevDate, day.date) === 1) {
        runLen += 1;
      } else {
        runLen = 1;
        runStart = day.date;
      }
      prevDate = day.date;
      if (runLen > longest.days) {
        longest = { days: runLen, startDate: runStart, endDate: day.date };
      }
    } else {
      runLen = 0;
      runStart = null;
      prevDate = null;
    }
  }

  // Current streak: walk backward from last effective day; if today is 0 on current year, allow yesterday
  let idx = effectiveDays.length - 1;
  if (isCurrentYear && idx >= 0 && effectiveDays[idx].date === todayIso && effectiveDays[idx].count === 0) {
    idx -= 1;
  }

  let currentLen = 0;
  let currentEnd = null;
  let currentStart = null;
  let expectedNextDate = null;

  for (let i = idx; i >= 0; i -= 1) {
    const day = effectiveDays[i];
    if (day.count <= 0) break;
    if (currentLen === 0) {
      currentLen = 1;
      currentEnd = day.date;
      currentStart = day.date;
      expectedNextDate = day.date;
    } else if (daysBetweenIso(day.date, expectedNextDate) === 1) {
      currentLen += 1;
      currentStart = day.date;
      expectedNextDate = day.date;
    } else {
      break;
    }
  }

  // Compute active weeks using ISO-style Sunday-based bucket
  const weekBuckets = new Map();
  for (const day of effectiveDays) {
    const ms = Date.parse(`${day.date}T00:00:00Z`);
    const weekStartMs = ms - day.weekday * MS_PER_DAY;
    const key = new Date(weekStartMs).toISOString().slice(0, 10);
    weekBuckets.set(key, (weekBuckets.get(key) || 0) + day.count);
  }
  const activeWeeks = Array.from(weekBuckets.values()).filter((v) => v > 0).length;

  return {
    longestStreak: longest,
    currentStreak: { days: currentLen, startDate: currentStart, endDate: currentEnd },
    activeDays,
    totalDaysInPeriod,
    activeWeeks,
    totalWeeksInPeriod: weekBuckets.size,
  };
}

export function computeMonthlyAndPeak(days) {
  const monthly = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    contributions: 0,
    activeDays: 0,
  }));

  let peakDay = null;
  const weekdayCounts = Array(7).fill(0); // 0 = Sun ... 6 = Sat

  for (const day of days || []) {
    const monthIndex = Number.parseInt(day.date.slice(5, 7), 10) - 1;
    if (monthIndex >= 0 && monthIndex < 12) {
      monthly[monthIndex].contributions += day.count;
      if (day.count > 0) {
        monthly[monthIndex].activeDays += 1;
      }
    }
    if (day.weekday >= 0 && day.weekday <= 6) {
      weekdayCounts[day.weekday] += day.count;
    }
    if (day.count > 0 && (!peakDay || day.count > peakDay.count)) {
      peakDay = { date: day.date, count: day.count };
    }
  }

  let peakMonth = null;
  for (const m of monthly) {
    if (m.contributions > 0 && (!peakMonth || m.contributions > peakMonth.contributions)) {
      peakMonth = { month: m.month, contributions: m.contributions, activeDays: m.activeDays };
    }
  }

  // Reorder weekday distribution Monday (1) ... Sunday (0)
  const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];
  const weekdayDistribution = weekdayOrder.map((wd) => ({
    weekday: wd,
    contributions: weekdayCounts[wd],
  }));

  const totalByWeekday = weekdayCounts.reduce((acc, v) => acc + v, 0);
  const weekendTotal = weekdayCounts[0] + weekdayCounts[6];
  const weekendShare = totalByWeekday > 0 ? weekendTotal / totalByWeekday : 0;

  return {
    monthly,
    peakMonth,
    peakDay,
    weekdayDistribution,
    weekendShare,
  };
}

export function computeLanguagesFromGraphQL(ownerRepos) {
  const byteTotals = new Map();
  const colorMap = new Map();

  for (const repo of ownerRepos || []) {
    if (!repo || repo.isFork) continue;
    const edges = repo.languages?.edges || [];
    for (const edge of edges) {
      const name = edge?.node?.name;
      const size = Number(edge?.size) || 0;
      if (!name || size <= 0) continue;
      byteTotals.set(name, (byteTotals.get(name) || 0) + size);
      if (!colorMap.has(name)) {
        colorMap.set(name, getLanguageColor(name, edge.node.color));
      }
    }
  }

  const grandTotal = Array.from(byteTotals.values()).reduce((sum, n) => sum + n, 0);
  if (grandTotal <= 0) {
    return { basis: 'bytes', items: [] };
  }

  const items = Array.from(byteTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, bytes]) => ({
      name,
      value: bytes,
      percentage: Number(((bytes / grandTotal) * 100).toFixed(1)),
      color: colorMap.get(name),
    }));

  return { basis: 'bytes', items };
}

export function computeLanguagesFromRestRepos(repos, year) {
  const nonFork = (repos || []).filter((r) => r && !r.fork && r.language);
  const activeInYear = nonFork.filter((r) => {
    const pushed = String(r.pushed_at || '');
    return pushed.startsWith(`${year}-`) || String(r.updated_at || '').startsWith(`${year}-`);
  });
  const pool = activeInYear.length >= 2 ? activeInYear : nonFork;
  const counts = new Map();
  for (const r of pool) {
    counts.set(r.language, (counts.get(r.language) || 0) + 1);
  }
  const total = Array.from(counts.values()).reduce((sum, n) => sum + n, 0);
  if (total <= 0) {
    return { basis: 'repos', items: [] };
  }
  const items = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, count]) => ({
      name,
      value: count,
      percentage: Number(((count / total) * 100).toFixed(1)),
      color: getLanguageColor(name),
    }));
  return { basis: 'repos', items };
}

export function computePersona({
  totalContributions,
  longestStreakDays,
  weekendShare,
  totals,
  languages,
  hourCounts,
}) {
  if (!totalContributions || totalContributions <= 0) return null;

  if (Array.isArray(hourCounts)) {
    const totalSampled = hourCounts.reduce((acc, v) => acc + v, 0);
    if (totalSampled >= 10) {
      const nightCount =
        hourCounts[21] +
        hourCounts[22] +
        hourCounts[23] +
        hourCounts[0] +
        hourCounts[1] +
        hourCounts[2] +
        hourCounts[3];
      const morningCount =
        hourCounts[5] + hourCounts[6] + hourCounts[7] + hourCounts[8] + hourCounts[9];
      const nightShare = nightCount / totalSampled;
      const morningShare = morningCount / totalSampled;

      if (nightShare >= 0.35) {
        return {
          id: 'night-owl',
          evidence: {
            metric: 'nightCommitShare',
            percentage: Number((nightShare * 100).toFixed(1)),
            sampleSize: totalSampled,
          },
        };
      }
      if (morningShare >= 0.35) {
        return {
          id: 'early-bird',
          evidence: {
            metric: 'morningCommitShare',
            percentage: Number((morningShare * 100).toFixed(1)),
            sampleSize: totalSampled,
          },
        };
      }
    }
  }

  const collabCount = (totals?.pullRequests || 0) + (totals?.reviews || 0);
  if (collabCount >= 10 && collabCount / totalContributions >= 0.25) {
    return {
      id: 'review-anchor',
      evidence: {
        metric: 'collabShare',
        percentage: Number(((collabCount / totalContributions) * 100).toFixed(1)),
        pullRequests: totals.pullRequests || 0,
        reviews: totals.reviews || 0,
      },
    };
  }

  if (weekendShare >= 0.38) {
    return {
      id: 'weekend-builder',
      evidence: {
        metric: 'weekendShare',
        percentage: Number((weekendShare * 100).toFixed(1)),
      },
    };
  }

  if (longestStreakDays >= 21) {
    return {
      id: 'streak-keeper',
      evidence: {
        metric: 'longestStreak',
        days: longestStreakDays,
      },
    };
  }

  const significantLangs = (languages?.items || []).filter((l) => l.percentage >= 8);
  if (significantLangs.length >= 4) {
    return {
      id: 'polyglot-maker',
      evidence: {
        metric: 'languageCount',
        count: significantLangs.length,
      },
    };
  }

  return {
    id: 'steady-shipper',
    evidence: {
      metric: 'totalContributions',
      totalContributions,
    },
  };
}

export function buildPeakHourSummary(hourCounts) {
  if (!Array.isArray(hourCounts) || hourCounts.length !== 24) return null;
  const total = hourCounts.reduce((acc, v) => acc + v, 0);
  if (total === 0) return null;
  let peakHour = 0;
  for (let h = 1; h < 24; h += 1) {
    if (hourCounts[h] > hourCounts[peakHour]) peakHour = h;
  }
  return {
    peakHour,
    peakCount: hourCounts[peakHour],
    totalSampled: total,
    distribution: hourCounts.map((count, hour) => ({ hour, count })),
  };
}

export function buildCommitPrefixSummary(prefixCounts) {
  if (!prefixCounts || typeof prefixCounts !== 'object') return [];
  const entries = Object.entries(prefixCounts)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  if (total === 0) return [];
  return entries.slice(0, 6).map(([type, count]) => ({
    type,
    count,
    percentage: Number(((count / total) * 100).toFixed(1)),
  }));
}

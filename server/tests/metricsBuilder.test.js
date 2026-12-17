import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCommitPrefixSummary,
  buildPeakHourSummary,
  computeLanguagesFromGraphQL,
  computeMonthlyAndPeak,
  computePersona,
  computeStreaks,
} from '../src/services/wrapped/metricsBuilder.js';

function makeDays(entries) {
  return entries.map(([date, count]) => ({
    date,
    count,
    level: count > 0 ? 'FIRST_QUARTILE' : 'NONE',
    weekday: new Date(`${date}T00:00:00Z`).getUTCDay(),
  }));
}

test('computeStreaks calculates longest streak and preserves current streak when today is 0', () => {
  const days = makeDays([
    ['2026-12-10', 2],
    ['2026-12-11', 3],
    ['2026-12-12', 1],
    ['2026-12-13', 0],
    ['2026-12-14', 4],
    ['2026-12-15', 2],
    ['2026-12-16', 1],
    ['2026-12-17', 0],
  ]);

  const result = computeStreaks(days, 2026, new Date('2026-12-17T10:00:00Z'));
  assert.equal(result.longestStreak.days, 3);
  assert.equal(result.longestStreak.startDate, '2026-12-10');
  assert.equal(result.longestStreak.endDate, '2026-12-12');
  assert.equal(result.currentStreak.days, 3);
  assert.equal(result.currentStreak.startDate, '2026-12-14');
  assert.equal(result.currentStreak.endDate, '2026-12-16');
  assert.equal(result.activeDays, 6);
  assert.equal(result.totalDaysInPeriod, 8);
});

test('computeStreaks handles leap year dates cleanly', () => {
  const days = makeDays([
    ['2024-02-28', 1],
    ['2024-02-29', 2],
    ['2024-03-01', 3],
  ]);
  const result = computeStreaks(days, 2024, new Date('2026-12-17T00:00:00Z'));
  assert.equal(result.longestStreak.days, 3);
  assert.equal(result.longestStreak.startDate, '2024-02-28');
  assert.equal(result.longestStreak.endDate, '2024-03-01');
});

test('computeMonthlyAndPeak identifies peak month, peak day, and weekend share', () => {
  const days = makeDays([
    ['2026-01-03', 5], // Saturday
    ['2026-01-04', 5], // Sunday
    ['2026-03-10', 12], // Tuesday
    ['2026-03-11', 2], // Wednesday
  ]);
  const res = computeMonthlyAndPeak(days);
  assert.equal(res.monthly.length, 12);
  assert.equal(res.peakMonth?.month, 3);
  assert.equal(res.peakMonth?.contributions, 14);
  assert.equal(res.peakDay?.date, '2026-03-10');
  assert.equal(res.peakDay?.count, 12);
  assert.equal(Math.round(res.weekendShare * 100), 42);
});

test('computeLanguagesFromGraphQL ignores forks and weights by bytes', () => {
  const repos = [
    {
      isFork: false,
      languages: {
        edges: [
          { size: 800, node: { name: 'TypeScript', color: '#3178C6' } },
          { size: 200, node: { name: 'CSS', color: '#663399' } },
        ],
      },
    },
    {
      isFork: true,
      languages: {
        edges: [{ size: 99999, node: { name: 'Python', color: '#3572A5' } }],
      },
    },
  ];
  const res = computeLanguagesFromGraphQL(repos);
  assert.equal(res.basis, 'bytes');
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].name, 'TypeScript');
  assert.equal(res.items[0].percentage, 80);
});

test('computePersona is null for zero contributions and deterministic otherwise', () => {
  assert.equal(
    computePersona({
      totalContributions: 0,
      longestStreakDays: 0,
      weekendShare: 0,
      totals: {},
      languages: { items: [] },
      hourCounts: null,
    }),
    null
  );

  const nightHours = Array(24).fill(0);
  nightHours[22] = 10;
  nightHours[23] = 5;
  nightHours[14] = 5;
  const nightPersona = computePersona({
    totalContributions: 100,
    longestStreakDays: 10,
    weekendShare: 0.2,
    totals: { pullRequests: 1, reviews: 0 },
    languages: { items: [] },
    hourCounts: nightHours,
  });
  assert.equal(nightPersona?.id, 'night-owl');
  assert.equal(nightPersona?.evidence.percentage, 75);

  const streakPersona = computePersona({
    totalContributions: 200,
    longestStreakDays: 30,
    weekendShare: 0.2,
    totals: { pullRequests: 2, reviews: 1 },
    languages: { items: [] },
    hourCounts: null,
  });
  assert.equal(streakPersona?.id, 'streak-keeper');
});

test('buildPeakHourSummary and buildCommitPrefixSummary aggregate real distributions', () => {
  const hours = Array(24).fill(0);
  hours[21] = 7;
  hours[10] = 3;
  const hourSummary = buildPeakHourSummary(hours);
  assert.equal(hourSummary?.peakHour, 21);
  assert.equal(hourSummary?.totalSampled, 10);

  const prefixes = buildCommitPrefixSummary({ feat: 6, fix: 4, docs: 0 });
  assert.equal(prefixes.length, 2);
  assert.equal(prefixes[0].type, 'feat');
  assert.equal(prefixes[0].percentage, 60);
});

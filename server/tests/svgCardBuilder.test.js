import test from 'node:test';
import assert from 'node:assert/strict';
import { buildErrorSvg, buildSummarySvg } from '../src/services/card/svgCardBuilder.js';

test('buildSummarySvg escapes dangerous XML characters and renders both themes', () => {
  const wrapped = {
    meta: { year: 2026 },
    profile: {
      login: 'alice-dev',
      name: '<script>alert("xss")</script> & Co',
    },
    totals: { contributions: 420 },
    streaks: { longestStreak: { days: 18 }, activeDays: 95 },
    languages: { items: [{ name: 'TypeScript', percentage: 60 }] },
    topRepositories: [{ name: 'repo<test>&1' }],
    calendar: {
      days: [{ date: '2026-01-01', count: 3, level: 'SECOND_QUARTILE', weekday: 4 }],
    },
  };

  const moss = buildSummarySvg(wrapped, { theme: 'moss' });
  assert.ok(moss.includes('<svg'));
  assert.ok(!moss.includes('<script>'));
  assert.ok(moss.includes('&lt;script&gt;'));
  assert.ok(moss.includes('repo&lt;test&gt;&amp;1'));
  assert.ok(moss.includes('420'));

  const paper = buildSummarySvg(wrapped, { theme: 'paper' });
  assert.ok(paper.includes('#F2EFE9'));
});

test('buildErrorSvg escapes message safely', () => {
  const svg = buildErrorSvg('Bad <input> & "quote"');
  assert.ok(svg.includes('&lt;input&gt;'));
  assert.ok(!svg.includes('<input>'));
});

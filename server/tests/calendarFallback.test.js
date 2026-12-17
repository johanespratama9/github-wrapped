import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseContributionCalendarHtml,
  parseContributionCountText,
} from '../src/services/github/calendarFallback.js';

test('parseContributionCountText parses singular, plural, comma, and zero labels', () => {
  assert.equal(parseContributionCountText('No contributions on January 1st.'), 0);
  assert.equal(parseContributionCountText('1 contribution on January 2nd.'), 1);
  assert.equal(parseContributionCountText('14 contributions on March 3rd.'), 14);
  assert.equal(parseContributionCountText('1,204 contributions in the last year'), 1204);
});

test('parseContributionCalendarHtml extracts days and heading total from GitHub markup', () => {
  const html = `
    <div>
      <h2 class="f4">19 contributions in 2026</h2>
      <table><tbody><tr>
        <td id="d1" data-date="2026-01-04" data-level="0"></td>
        <td id="d2" data-date="2026-01-05" data-level="2"></td>
        <td id="d3" data-date="2026-01-06" data-level="4"></td>
      </tr></tbody></table>
      <tool-tip for="d1">No contributions on January 4th.</tool-tip>
      <tool-tip for="d2">5 contributions on January 5th.</tool-tip>
      <tool-tip for="d3">14 contributions on January 6th.</tool-tip>
    </div>
  `;
  const res = parseContributionCalendarHtml(html, 2026);
  assert.equal(res.available, true);
  assert.equal(res.totalContributions, 19);
  assert.equal(res.weeks.length, 1);
  assert.equal(res.weeks[0].contributionDays.length, 3);
  assert.equal(res.weeks[0].contributionDays[2].contributionCount, 14);
  assert.equal(res.weeks[0].contributionDays[2].contributionLevel, 'FOURTH_QUARTILE');
});

test('parseContributionCalendarHtml degrades cleanly on unexpected HTML', () => {
  const res = parseContributionCalendarHtml('<html><body>empty</body></html>', 2026);
  assert.equal(res.available, false);
  assert.equal(res.totalContributions, 0);
  assert.deepEqual(res.weeks, []);
});

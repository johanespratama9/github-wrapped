import axios from 'axios';
import * as cheerio from 'cheerio';
import { env } from '../../config/env.js';
import { getCached, setCached } from '../../utils/cache.js';

const inFlightCalendars = new Map();

const LEVEL_MAP = {
  '0': 'NONE',
  '1': 'FIRST_QUARTILE',
  '2': 'SECOND_QUARTILE',
  '3': 'THIRD_QUARTILE',
  '4': 'FOURTH_QUARTILE',
};

export function parseContributionCountText(text) {
  const normalized = String(text || '').trim().toLowerCase();
  if (!normalized || normalized.startsWith('no contribution')) return 0;
  const match = normalized.replace(/,/g, '').match(/^(\d+)\s+contribution/);
  if (match) return Number.parseInt(match[1], 10);
  const anyNum = normalized.replace(/,/g, '').match(/(\d+)/);
  return anyNum ? Number.parseInt(anyNum[1], 10) : 0;
}

export function parseContributionCalendarHtml(html, year) {
  if (!html || typeof html !== 'string') {
    return { available: false, totalContributions: 0, weeks: [] };
  }

  const $ = cheerio.load(html);
  const tooltipById = new Map();

  $('tool-tip').each((_, el) => {
    const forId = $(el).attr('for');
    if (forId) {
      tooltipById.set(forId, $(el).text());
    }
  });

  const dayMap = new Map();

  $('td[data-date]').each((_, el) => {
    const date = $(el).attr('data-date');
    if (!date || !date.startsWith(`${year}-`)) return;

    const id = $(el).attr('id') || '';
    const levelRaw = String($(el).attr('data-level') ?? '0');
    const tooltipText =
      (id && tooltipById.get(id)) ||
      $(el).attr('data-count') ||
      $(el).find('.sr-only').text() ||
      $(el).attr('aria-label') ||
      '';

    const count = /^\d+$/.test(String(tooltipText).trim())
      ? Number.parseInt(String(tooltipText).trim(), 10)
      : parseContributionCountText(tooltipText);

    const parsedDate = new Date(`${date}T00:00:00Z`);
    const weekday = Number.isNaN(parsedDate.getTime()) ? 0 : parsedDate.getUTCDay();

    dayMap.set(date, {
      date,
      contributionCount: Number.isFinite(count) ? count : 0,
      contributionLevel: LEVEL_MAP[levelRaw] || (count > 0 ? 'FIRST_QUARTILE' : 'NONE'),
      weekday,
    });
  });

  if (dayMap.size === 0) {
    return { available: false, totalContributions: 0, weeks: [] };
  }

  const sortedDays = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const weeks = [];
  let currentWeek = [];
  let totalContributions = 0;

  for (const day of sortedDays) {
    totalContributions += day.contributionCount;
    if (day.weekday === 0 && currentWeek.length > 0) {
      weeks.push({ contributionDays: currentWeek });
      currentWeek = [];
    }
    currentWeek.push(day);
  }
  if (currentWeek.length > 0) {
    weeks.push({ contributionDays: currentWeek });
  }

  // Prefer explicit heading total if GitHub displays one, else sum of daily cells
  const headingText = $('h2.f4, h2').first().text().replace(/,/g, '');
  const headingMatch = headingText.match(/(\d+)\s+contribution/i);
  const parsedHeadingTotal = headingMatch ? Number.parseInt(headingMatch[1], 10) : null;

  return {
    available: true,
    totalContributions:
      parsedHeadingTotal !== null && parsedHeadingTotal >= totalContributions
        ? parsedHeadingTotal
        : totalContributions,
    weeks,
  };
}

export async function fetchPublicContributionCalendar({ login, year, skipCache = false }) {
  const normalizedLogin = String(login || '').toLowerCase();
  const cacheKey = `pub:calendar:${normalizedLogin}:${year}`;
  if (!skipCache) {
    const cached = await getCached(cacheKey, { persistToDisk: true });
    if (cached && typeof cached.available === 'boolean') {
      return cached;
    }
  }

  if (inFlightCalendars.has(cacheKey)) {
    return inFlightCalendars.get(cacheKey);
  }

  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const url = `https://github.com/users/${encodeURIComponent(login)}/contributions?from=${from}&to=${to}`;

  const promise = (async () => {
    try {
      const resp = await axios.get(url, {
        headers: {
          'User-Agent': 'gitwrap-senahoj/1.0',
          Accept: 'text/html',
        },
        timeout: 12000,
        responseType: 'text',
      });
      const parsed = parseContributionCalendarHtml(resp.data, year);
      if (parsed.available) {
        await setCached(cacheKey, parsed, env.cache.ttlSeconds, { persistToDisk: true });
      }
      return parsed;
    } catch {
      const stale = await getCached(cacheKey, { persistToDisk: true, allowStale: true });
      if (stale && stale.available) {
        return stale;
      }
      return { available: false, totalContributions: 0, weeks: [] };
    } finally {
      inFlightCalendars.delete(cacheKey);
    }
  })();

  inFlightCalendars.set(cacheKey, promise);
  return promise;
}

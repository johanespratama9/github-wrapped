import axios from 'axios';
import { env } from '../../config/env.js';
import { getCached, setCached } from '../../utils/cache.js';
import { shiftDateToOffset } from '../../utils/validation.js';
import { createGitHubError } from './graphqlClient.js';

const REST_BASE = 'https://api.github.com';

const CONVENTIONAL_TYPES = ['feat', 'fix', 'docs', 'refactor', 'test', 'chore', 'perf', 'style'];

const LANGUAGE_FALLBACK_COLORS = {
  JavaScript: '#F1E05A',
  TypeScript: '#3178C6',
  Python: '#3572A5',
  Go: '#00ADD8',
  Rust: '#DEA584',
  Java: '#B07219',
  PHP: '#4F5D95',
  Ruby: '#701516',
  HTML: '#E34C26',
  CSS: '#663399',
  Shell: '#89E051',
  Vue: '#41B883',
  Svelte: '#FF3E00',
  Dart: '#00B4AB',
  Kotlin: '#A97BFF',
  Swift: '#F05138',
  C: '#555555',
  'C++': '#F34B7D',
  'C#': '#178600',
  SQL: '#E38C00',
};

const unauthRateLimitState = {
  remaining: null,
  limit: null,
  resetAtMs: 0,
};

const inFlightProfileRequests = new Map();
const inFlightCommitRequests = new Map();

function buildHeaders(token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'gitwrap-senahoj/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function recordUnauthRateLimit(headers) {
  if (!headers) return;
  const rem = Number.parseInt(String(headers['x-ratelimit-remaining'] ?? ''), 10);
  const lim = Number.parseInt(String(headers['x-ratelimit-limit'] ?? ''), 10);
  const resetSec = Number.parseInt(String(headers['x-ratelimit-reset'] ?? ''), 10);
  if (Number.isFinite(rem)) unauthRateLimitState.remaining = rem;
  if (Number.isFinite(lim)) unauthRateLimitState.limit = lim;
  if (Number.isFinite(resetSec) && resetSec > 0) {
    unauthRateLimitState.resetAtMs = resetSec * 1000;
  }
}

export function getRestRateLimitState() {
  const now = Date.now();
  if (unauthRateLimitState.resetAtMs > 0 && now >= unauthRateLimitState.resetAtMs) {
    unauthRateLimitState.remaining = null;
    unauthRateLimitState.resetAtMs = 0;
  }
  return {
    remaining: unauthRateLimitState.remaining,
    limit: unauthRateLimitState.limit,
    resetAt:
      unauthRateLimitState.resetAtMs > 0
        ? new Date(unauthRateLimitState.resetAtMs).toISOString()
        : null,
  };
}

export function isRestRateLimited() {
  const state = getRestRateLimitState();
  return state.remaining === 0 && Boolean(state.resetAt);
}

export function buildRateLimitError(resetAt) {
  const message = env.github.oauthEnabled
    ? 'Batas permintaan GitHub API tercapai. Login dengan GitHub atau coba lagi setelah kuota direset.'
    : 'Batas permintaan GitHub API tercapai. Data lengkap akan kembali tersedia setelah kuota direset.';
  return createGitHubError(message, 429, 'GITHUB_RATE_LIMITED', {
    resetAt: resetAt || getRestRateLimitState().resetAt || null,
  });
}

export function getLanguageColor(name, providedColor) {
  if (providedColor && /^#[0-9a-fA-F]{6}$/.test(providedColor)) return providedColor;
  return LANGUAGE_FALLBACK_COLORS[name] || '#6EE7A8';
}

export async function fetchPublicProfileAndRepos({ login, token, skipCache = false }) {
  const isUnauth = !token;
  const cacheKey = `pub:profile_repos:${String(login || '').toLowerCase()}`;

  if (isUnauth && !skipCache) {
    const cached = await getCached(cacheKey, { persistToDisk: true });
    if (cached?.user && Array.isArray(cached?.repos)) {
      return cached;
    }
  }

  if (isUnauth && isRestRateLimited()) {
    throw buildRateLimitError();
  }

  if (isUnauth && inFlightProfileRequests.has(cacheKey)) {
    return inFlightProfileRequests.get(cacheKey);
  }

  const runFetch = async () => {
    const headers = buildHeaders(token);
    let userResp;
    try {
      userResp = await axios.get(`${REST_BASE}/users/${encodeURIComponent(login)}`, {
        headers,
        timeout: 12000,
      });
      if (isUnauth) recordUnauthRateLimit(userResp.headers);
    } catch (err) {
      if (isUnauth) recordUnauthRateLimit(err.response?.headers);
      const status = err.response?.status;
      if (status === 404) {
        throw createGitHubError(`Akun GitHub @${login} tidak ditemukan.`, 404, 'GITHUB_USER_NOT_FOUND');
      }
      if (status === 403 || status === 429) {
        const resetAt = err.response?.headers?.['x-ratelimit-reset']
          ? new Date(Number(err.response.headers['x-ratelimit-reset']) * 1000).toISOString()
          : null;
        throw buildRateLimitError(resetAt);
      }
      throw createGitHubError('Gagal mengambil profil dari GitHub REST API.', 502, 'GITHUB_UPSTREAM_ERROR');
    }

    const repos = [];
    for (let page = 1; page <= 2; page += 1) {
      if (isUnauth && page > 1) {
        const state = getRestRateLimitState();
        if (state.remaining !== null && state.remaining < 6) break;
      }
      try {
        const repoResp = await axios.get(
          `${REST_BASE}/users/${encodeURIComponent(login)}/repos`,
          {
            headers,
            params: { per_page: 100, page, sort: 'pushed', direction: 'desc' },
            timeout: 12000,
          }
        );
        if (isUnauth) recordUnauthRateLimit(repoResp.headers);
        const batch = Array.isArray(repoResp.data) ? repoResp.data : [];
        repos.push(...batch);
        if (batch.length < 100) break;
      } catch (err) {
        if (isUnauth) recordUnauthRateLimit(err.response?.headers);
        break;
      }
    }

    const payload = {
      user: userResp.data,
      repos,
    };

    if (isUnauth) {
      await setCached(cacheKey, payload, env.cache.ttlSeconds, { persistToDisk: true });
    }

    return payload;
  };

  if (!isUnauth) {
    return runFetch();
  }

  const promise = runFetch().finally(() => {
    inFlightProfileRequests.delete(cacheKey);
  });
  inFlightProfileRequests.set(cacheKey, promise);
  return promise;
}

export function classifyCommitPrefix(message) {
  const firstLine = String(message || '').split('\n')[0].trim().toLowerCase();
  if (!firstLine) return 'other';
  const match = firstLine.match(/^([a-z]+)(?:\([^)]+\))?!?:/);
  if (match && CONVENTIONAL_TYPES.includes(match[1])) {
    return match[1];
  }
  return 'other';
}

function repoMightHaveCommitsInYear(repo, year) {
  if (!repo?.pushedAt) return true;
  const pushedMs = Date.parse(repo.pushedAt);
  const yearStartMs = Date.parse(`${year}-01-01T00:00:00Z`);
  if (!Number.isFinite(pushedMs) || !Number.isFinite(yearStartMs)) return true;
  return pushedMs >= yearStartMs;
}

async function fetchRepoCommitsRaw({ repo, login, year, since, until, perRepo, headers, isUnauth }) {
  const cacheKey = `pub:commits:${String(login).toLowerCase()}:${repo.nameWithOwner.toLowerCase()}:${year}`;
  if (isUnauth) {
    const cached = await getCached(cacheKey, { persistToDisk: true });
    if (Array.isArray(cached)) {
      return cached;
    }
    if (isRestRateLimited()) {
      throw buildRateLimitError();
    }
    if (inFlightCommitRequests.has(cacheKey)) {
      return inFlightCommitRequests.get(cacheKey);
    }
  }

  const run = async () => {
    const [owner, name] = repo.nameWithOwner.split('/');
    if (!owner || !name) return [];
    const resp = await axios.get(
      `${REST_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commits`,
      {
        headers,
        params: { author: login, since, until, per_page: perRepo },
        timeout: 8000,
      }
    );
    if (isUnauth) recordUnauthRateLimit(resp.headers);
    const items = Array.isArray(resp.data) ? resp.data : [];
    const compact = items
      .map((item) => ({
        date: item?.commit?.author?.date || item?.commit?.committer?.date || null,
        message: String(item?.commit?.message || '').split('\n')[0].slice(0, 120),
      }))
      .filter((item) => Boolean(item.date));

    if (isUnauth) {
      await setCached(cacheKey, compact, env.cache.ttlSeconds, { persistToDisk: true });
    }
    return compact;
  };

  if (!isUnauth) return run();

  const promise = run()
    .catch((err) => {
      if (isUnauth) recordUnauthRateLimit(err.response?.headers);
      throw err;
    })
    .finally(() => {
      inFlightCommitRequests.delete(cacheKey);
    });
  inFlightCommitRequests.set(cacheKey, promise);
  return promise;
}

export async function sampleCommitTimestamps({
  repos,
  login,
  year,
  tzOffsetMinutes = 420,
  token,
  maxRepos = 8,
  perRepo = 100,
  now = new Date(),
}) {
  const isUnauth = !token;
  let effectiveMaxRepos = maxRepos;

  // Preserve scarce unauthenticated REST quota for profile lookups when remaining calls run low.
  if (isUnauth) {
    const { remaining } = getRestRateLimitState();
    if (remaining !== null) {
      if (remaining < 10) effectiveMaxRepos = 0;
      else if (remaining < 20) effectiveMaxRepos = Math.min(1, maxRepos);
      else if (remaining < 35) effectiveMaxRepos = Math.min(2, maxRepos);
      else effectiveMaxRepos = Math.min(3, maxRepos);
    } else {
      effectiveMaxRepos = Math.min(3, maxRepos);
    }
  }

  const baseCandidates = (repos || []).filter(
    (r) => r && r.nameWithOwner && (token || !r.isPrivate) && repoMightHaveCommitsInYear(r, year)
  );
  const effectiveCandidates = baseCandidates.slice(0, effectiveMaxRepos);

  if (effectiveCandidates.length === 0) {
    return {
      hourCounts: null,
      prefixCounts: null,
      sampling: { commitCount: 0, repoCount: 0, isPartial: baseCandidates.length > 0 },
    };
  }

  const isCurrentYear = year === now.getUTCFullYear();
  const since = `${year}-01-01T00:00:00Z`;
  const until = isCurrentYear ? now.toISOString() : `${year}-12-31T23:59:59Z`;
  const headers = buildHeaders(token);

  const hourCounts = Array(24).fill(0);
  const prefixCounts = Object.fromEntries([...CONVENTIONAL_TYPES, 'other'].map((k) => [k, 0]));
  let totalCommits = 0;
  let reposWithCommits = 0;
  let isPartial = false;

  const concurrency = isUnauth ? 2 : 3;
  for (let i = 0; i < effectiveCandidates.length; i += concurrency) {
    const chunk = effectiveCandidates.slice(i, i + concurrency);
    const results = await Promise.allSettled(
      chunk.map((repo) =>
        fetchRepoCommitsRaw({
          repo,
          login,
          year,
          since,
          until,
          perRepo,
          headers,
          isUnauth,
        })
      )
    );

    for (const res of results) {
      if (res.status !== 'fulfilled') {
        isPartial = true;
        continue;
      }
      const commits = res.value;
      if (commits.length === perRepo) {
        isPartial = true;
      }
      if (commits.length > 0) {
        reposWithCommits += 1;
      }
      for (const item of commits) {
        const shifted = shiftDateToOffset(item?.date, tzOffsetMinutes);
        if (!shifted) continue;
        if (!shifted.date.startsWith(`${year}-`)) continue;
        hourCounts[shifted.hour] += 1;
        const prefix = classifyCommitPrefix(item?.message);
        prefixCounts[prefix] = (prefixCounts[prefix] || 0) + 1;
        totalCommits += 1;
      }
    }
  }

  if (effectiveCandidates.length < (repos || []).length) {
    isPartial = true;
  }

  if (totalCommits === 0) {
    return {
      hourCounts: null,
      prefixCounts: null,
      sampling: { commitCount: 0, repoCount: 0, isPartial },
    };
  }

  return {
    hourCounts,
    prefixCounts,
    sampling: {
      commitCount: totalCommits,
      repoCount: reposWithCommits,
      isPartial,
    },
  };
}

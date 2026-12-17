import { env } from '../../config/env.js';
import {
  findStalePublicSnapshot,
  getCached,
  getStaleCached,
  setCached,
} from '../../utils/cache.js';
import { sha256Short } from '../../utils/crypto.js';
import { getCurrentYear } from '../../utils/validation.js';
import { fetchWrappedGraphQL } from '../github/graphqlClient.js';
import {
  fetchPublicProfileAndRepos,
  getLanguageColor,
  sampleCommitTimestamps,
} from '../github/restClient.js';
import { fetchPublicContributionCalendar } from '../github/calendarFallback.js';
import {
  buildCommitPrefixSummary,
  buildPeakHourSummary,
  computeLanguagesFromGraphQL,
  computeLanguagesFromRestRepos,
  computeMonthlyAndPeak,
  computePersona,
  computeStreaks,
  flattenCalendarDays,
} from './metricsBuilder.js';

const inFlightWrapped = new Map();

function normalizeRepoContributions(collection, viewerLogin) {
  const map = new Map();
  const addEntry = (repo, field, count) => {
    if (!repo?.nameWithOwner) return;
    const key = repo.nameWithOwner;
    const existing = map.get(key) || {
      nameWithOwner: repo.nameWithOwner,
      name: repo.name || repo.nameWithOwner.split('/')[1] || repo.nameWithOwner,
      owner: repo.owner?.login || repo.nameWithOwner.split('/')[0] || '',
      url: repo.url || `https://github.com/${repo.nameWithOwner}`,
      description: repo.description || '',
      isPrivate: Boolean(repo.isPrivate),
      isFork: Boolean(repo.isFork),
      stars: Number(repo.stargazerCount) || 0,
      forks: Number(repo.forkCount) || 0,
      language: repo.primaryLanguage?.name || null,
      languageColor: repo.primaryLanguage?.name
        ? getLanguageColor(repo.primaryLanguage.name, repo.primaryLanguage.color)
        : null,
      commits: 0,
      pullRequests: 0,
      reviews: 0,
      issues: 0,
      totalContributions: 0,
      isExternal:
        Boolean(repo.owner?.login) &&
        repo.owner.login.toLowerCase() !== String(viewerLogin).toLowerCase(),
    };
    existing[field] += Number(count) || 0;
    existing.totalContributions =
      existing.commits + existing.pullRequests + existing.reviews + existing.issues;
    map.set(key, existing);
  };

  for (const item of collection?.commitContributionsByRepository || []) {
    addEntry(item.repository, 'commits', item.contributions?.totalCount || 0);
  }
  for (const item of collection?.pullRequestContributionsByRepository || []) {
    addEntry(item.repository, 'pullRequests', item.contributions?.totalCount || 0);
  }
  for (const item of collection?.pullRequestReviewContributionsByRepository || []) {
    addEntry(item.repository, 'reviews', item.contributions?.totalCount || 0);
  }
  for (const item of collection?.issueContributionsByRepository || []) {
    addEntry(item.repository, 'issues', item.contributions?.totalCount || 0);
  }

  return Array.from(map.values()).sort((a, b) => b.totalContributions - a.totalContributions);
}

function buildAvailableYears(createdAtIso, now = new Date()) {
  const maxYear = getCurrentYear(now);
  const parsed = Date.parse(createdAtIso || '');
  const minYear = Number.isFinite(parsed)
    ? Math.max(2008, new Date(parsed).getUTCFullYear())
    : Math.max(2008, maxYear - 5);
  const years = [];
  for (let y = maxYear; y >= minYear; y -= 1) {
    years.push(y);
  }
  return years;
}

async function buildFromGraphQL({ login, year, tzOffsetMinutes, token, dataSource, now }) {
  const user = await fetchWrappedGraphQL({ login, year, token, now });
  const collection = user.contributionsCollection;
  const calendarWeeks = collection?.contributionCalendar?.weeks || [];
  const days = flattenCalendarDays(calendarWeeks, year);
  const streaks = computeStreaks(days, year, now);
  const monthlyAndPeak = computeMonthlyAndPeak(days);
  const ownerRepos = user.repositories?.nodes || [];
  const languages = computeLanguagesFromGraphQL(ownerRepos);
  const contributedRepos = normalizeRepoContributions(collection, user.login);
  const externalReposCount = contributedRepos.filter((r) => r.isExternal).length;

  const newReposInYear = ownerRepos.filter((r) =>
    String(r?.createdAt || '').startsWith(`${year}-`)
  ).length;

  const totals = {
    contributions: Number(collection?.contributionCalendar?.totalContributions) || 0,
    commits: Number(collection?.totalCommitContributions) || 0,
    pullRequests: Number(collection?.totalPullRequestContributions) || 0,
    reviews: Number(collection?.totalPullRequestReviewContributions) || 0,
    issues: Number(collection?.totalIssueContributions) || 0,
    newRepositories: Number(collection?.totalRepositoryContributions) || newReposInYear,
    restrictedContributions: Number(collection?.restrictedContributionsCount) || 0,
    externalRepositories: externalReposCount,
    totalStarsOwned: ownerRepos
      .filter((r) => r && !r.isFork)
      .reduce((acc, r) => acc + (Number(r.stargazerCount) || 0), 0),
    publicAndVisibleRepos: Number(user.repositories?.totalCount) || ownerRepos.length,
  };

  const sampleResult = await sampleCommitTimestamps({
    repos: contributedRepos.length > 0 ? contributedRepos : ownerRepos,
    login: user.login,
    year,
    tzOffsetMinutes,
    token,
    maxRepos: env.sampling.maxRepos,
    perRepo: env.sampling.perRepo,
    now,
  });

  const hours = buildPeakHourSummary(sampleResult.hourCounts);
  const commitPrefixes = buildCommitPrefixSummary(sampleResult.prefixCounts);
  const persona = computePersona({
    totalContributions: totals.contributions,
    longestStreakDays: streaks.longestStreak.days,
    weekendShare: monthlyAndPeak.weekendShare,
    totals,
    languages,
    hourCounts: sampleResult.hourCounts,
  });

  return {
    meta: {
      year,
      tzOffsetMinutes,
      dataSource,
      includesPrivate: dataSource === 'oauth-private',
      calendarAvailable: days.length > 0,
      breakdownAvailable: true,
      generatedAt: now.toISOString(),
      availableYears: buildAvailableYears(user.createdAt, now),
    },
    profile: {
      login: user.login,
      name: user.name || user.login,
      avatarUrl: `/api/avatar/${encodeURIComponent(user.login)}`,
      bio: user.bio || '',
      company: user.company || '',
      location: user.location || '',
      profileUrl: user.url || `https://github.com/${user.login}`,
      createdAt: user.createdAt,
      followers: Number(user.followers?.totalCount) || 0,
      following: Number(user.following?.totalCount) || 0,
    },
    totals,
    calendar: {
      totalContributions: totals.contributions,
      days,
    },
    streaks,
    monthly: monthlyAndPeak.monthly,
    peakMonth: monthlyAndPeak.peakMonth,
    peakDay: monthlyAndPeak.peakDay,
    weekdayDistribution: monthlyAndPeak.weekdayDistribution,
    weekendShare: Number((monthlyAndPeak.weekendShare * 100).toFixed(1)),
    hours,
    commitPrefixes,
    sampling: sampleResult.sampling,
    languages,
    topRepositories: contributedRepos.slice(0, 8),
    persona,
  };
}

function assemblePublicFallbackPayload({ user, repos, calendar, year, tzOffsetMinutes, now, sampleResult = null }) {
  const days = calendar.available ? flattenCalendarDays(calendar.weeks, year) : [];
  const streaks = computeStreaks(days, year, now);
  const monthlyAndPeak = computeMonthlyAndPeak(days);
  const languages = computeLanguagesFromRestRepos(repos, year);

  const nonForkRepos = (repos || []).filter((r) => r && !r.fork);
  const activeRepos = (repos || [])
    .filter((r) => {
      const pushed = String(r.pushed_at || '');
      return pushed.startsWith(`${year}-`) || String(r.updated_at || '').startsWith(`${year}-`);
    })
    .sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0));

  const newReposInYear = (repos || []).filter((r) =>
    String(r?.created_at || '').startsWith(`${year}-`)
  ).length;

  const repoListSource = activeRepos.length > 0 ? activeRepos : nonForkRepos;
  const topRepositories = repoListSource.slice(0, 8).map((r) => ({
    nameWithOwner: r.full_name,
    name: r.name,
    owner: r.owner?.login || user.login,
    url: r.html_url,
    description: r.description || '',
    isPrivate: false,
    isFork: Boolean(r.fork),
    stars: Number(r.stargazers_count) || 0,
    forks: Number(r.forks_count) || 0,
    language: r.language || null,
    languageColor: r.language ? getLanguageColor(r.language) : null,
    commits: null,
    pullRequests: null,
    reviews: null,
    issues: null,
    totalContributions: null,
    pushedAt: r.pushed_at || null,
    isExternal: false,
  }));

  const totals = {
    contributions: calendar.available ? calendar.totalContributions : null,
    commits: null,
    pullRequests: null,
    reviews: null,
    issues: null,
    newRepositories: newReposInYear,
    restrictedContributions: null,
    externalRepositories: null,
    totalStarsOwned: nonForkRepos.reduce((acc, r) => acc + (Number(r.stargazers_count) || 0), 0),
    publicAndVisibleRepos: Number(user.public_repos) || (repos || []).length,
  };

  const hours = sampleResult ? buildPeakHourSummary(sampleResult.hourCounts) : null;
  const commitPrefixes = sampleResult ? buildCommitPrefixSummary(sampleResult.prefixCounts) : [];
  const persona = computePersona({
    totalContributions: totals.contributions || 0,
    longestStreakDays: streaks.longestStreak.days,
    weekendShare: monthlyAndPeak.weekendShare,
    totals: { pullRequests: 0, reviews: 0 },
    languages,
    hourCounts: sampleResult?.hourCounts || null,
  });

  return {
    meta: {
      year,
      tzOffsetMinutes,
      dataSource: 'public-fallback',
      includesPrivate: false,
      calendarAvailable: calendar.available,
      breakdownAvailable: false,
      generatedAt: now.toISOString(),
      availableYears: buildAvailableYears(user.created_at, now),
    },
    profile: {
      login: user.login,
      name: user.name || user.login,
      avatarUrl: `/api/avatar/${encodeURIComponent(user.login)}`,
      bio: user.bio || '',
      company: user.company || '',
      location: user.location || '',
      profileUrl: user.html_url || `https://github.com/${user.login}`,
      createdAt: user.created_at,
      followers: Number(user.followers) || 0,
      following: Number(user.following) || 0,
    },
    totals,
    calendar: {
      totalContributions: totals.contributions,
      days,
    },
    streaks,
    monthly: monthlyAndPeak.monthly,
    peakMonth: monthlyAndPeak.peakMonth,
    peakDay: monthlyAndPeak.peakDay,
    weekdayDistribution: monthlyAndPeak.weekdayDistribution,
    weekendShare: Number((monthlyAndPeak.weekendShare * 100).toFixed(1)),
    hours,
    commitPrefixes,
    sampling: sampleResult?.sampling || { commitCount: 0, repoCount: 0, isPartial: true },
    languages,
    topRepositories,
    persona,
  };
}

function buildFromCalendarOnly({
  login,
  year,
  tzOffsetMinutes,
  calendar,
  now,
  rateLimitResetAt = null,
  knownProfile = null,
  knownAvailableYears = null,
}) {
  const days = flattenCalendarDays(calendar.weeks, year);
  const streaks = computeStreaks(days, year, now);
  const monthlyAndPeak = computeMonthlyAndPeak(days);
  const totalContributions = calendar.totalContributions;
  const maxYear = getCurrentYear(now);
  const fallbackYears = [];
  for (let y = maxYear; y >= Math.max(2008, Math.min(year, maxYear - 5)); y -= 1) {
    fallbackYears.push(y);
  }
  const availableYears =
    Array.isArray(knownAvailableYears) && knownAvailableYears.length > 0
      ? knownAvailableYears
      : knownProfile?.createdAt
        ? buildAvailableYears(knownProfile.createdAt, now)
        : fallbackYears;

  const resolvedLogin = knownProfile?.login || login;
  const persona = computePersona({
    totalContributions,
    longestStreakDays: streaks.longestStreak.days,
    weekendShare: monthlyAndPeak.weekendShare,
    totals: { pullRequests: 0, reviews: 0 },
    languages: { items: [] },
    hourCounts: null,
  });

  return {
    meta: {
      year,
      tzOffsetMinutes,
      dataSource: 'public-calendar-only',
      includesPrivate: false,
      calendarAvailable: days.length > 0,
      breakdownAvailable: false,
      rateLimitLimited: true,
      rateLimitResetAt,
      cacheHit: false,
      generatedAt: now.toISOString(),
      availableYears,
    },
    profile: {
      login: resolvedLogin,
      name: knownProfile?.name || resolvedLogin,
      avatarUrl: `/api/avatar/${encodeURIComponent(resolvedLogin)}`,
      bio: knownProfile?.bio || '',
      company: knownProfile?.company || '',
      location: knownProfile?.location || '',
      profileUrl: knownProfile?.profileUrl || `https://github.com/${encodeURIComponent(resolvedLogin)}`,
      createdAt: knownProfile?.createdAt || null,
      followers: knownProfile?.followers ?? null,
      following: knownProfile?.following ?? null,
    },
    totals: {
      contributions: totalContributions,
      commits: null,
      pullRequests: null,
      reviews: null,
      issues: null,
      newRepositories: null,
      restrictedContributions: null,
      externalRepositories: null,
      totalStarsOwned: null,
      publicAndVisibleRepos: null,
    },
    calendar: {
      totalContributions,
      days,
    },
    streaks,
    monthly: monthlyAndPeak.monthly,
    peakMonth: monthlyAndPeak.peakMonth,
    peakDay: monthlyAndPeak.peakDay,
    weekdayDistribution: monthlyAndPeak.weekdayDistribution,
    weekendShare: Number((monthlyAndPeak.weekendShare * 100).toFixed(1)),
    hours: null,
    commitPrefixes: [],
    sampling: { commitCount: 0, repoCount: 0, isPartial: true },
    languages: { basis: 'repos', items: [] },
    topRepositories: [],
    persona,
  };
}

async function buildFromPublicFallback({ login, year, tzOffsetMinutes, now }) {
  const [{ user, repos }, calendar] = await Promise.all([
    fetchPublicProfileAndRepos({ login, token: null }),
    fetchPublicContributionCalendar({ login, year }),
  ]);

  const previewPayload = assemblePublicFallbackPayload({
    user,
    repos,
    calendar,
    year,
    tzOffsetMinutes,
    now,
    sampleResult: null,
  });

  // Sample commits conservatively based on remaining unauthenticated REST quota
  const sampleResult = await sampleCommitTimestamps({
    repos: previewPayload.topRepositories,
    login: user.login,
    year,
    tzOffsetMinutes,
    token: null,
    maxRepos: Math.min(3, env.sampling.maxRepos),
    perRepo: 60,
    now,
  });

  return assemblePublicFallbackPayload({
    user,
    repos,
    calendar,
    year,
    tzOffsetMinutes,
    now,
    sampleResult,
  });
}

async function tryPublicRateLimitFallback({ login, year, tzOffsetMinutes, cacheKey, now, err }) {
  const normalizedLogin = login.toLowerCase();
  const rateLimitResetAt = err?.resetAt || null;

  // 1. Exact stale wrapped cache or any stale public wrapped entry for (login, year)
  const exactStale = await getStaleCached(cacheKey, { persistToDisk: true });
  const staleWrapped =
    exactStale || (await findStalePublicSnapshot({ login: normalizedLogin, year }));
  if (staleWrapped?.meta && staleWrapped?.profile) {
    return {
      ...staleWrapped,
      meta: {
        ...staleWrapped.meta,
        cacheHit: true,
        staleFallback: true,
        rateLimitLimited: true,
        rateLimitResetAt,
      },
    };
  }

  // 2. Stale profile+repos paired with live/cached public contribution calendar HTML
  const calendar = await fetchPublicContributionCalendar({ login, year });
  const staleProfileRepos = await getStaleCached(`pub:profile_repos:${normalizedLogin}`, {
    persistToDisk: true,
  });
  if (staleProfileRepos?.user && Array.isArray(staleProfileRepos?.repos)) {
    const payload = assemblePublicFallbackPayload({
      user: staleProfileRepos.user,
      repos: staleProfileRepos.repos,
      calendar,
      year,
      tzOffsetMinutes,
      now,
      sampleResult: null,
    });
    return {
      ...payload,
      meta: {
        ...payload.meta,
        cacheHit: true,
        staleFallback: true,
        rateLimitLimited: true,
        rateLimitResetAt,
      },
    };
  }

  // 3. Any cached profile metadata from another year + live/cached contribution calendar HTML
  if (calendar.available) {
    const anyUserSnapshot = await findStalePublicSnapshot({ login: normalizedLogin, year: null });
    return buildFromCalendarOnly({
      login,
      year,
      tzOffsetMinutes,
      calendar,
      now,
      rateLimitResetAt,
      knownProfile: anyUserSnapshot?.profile || null,
      knownAvailableYears: anyUserSnapshot?.meta?.availableYears || null,
    });
  }

  throw err;
}

export async function getWrappedData({
  login,
  year,
  tzOffsetMinutes = 420,
  refresh = false,
  session = null,
}) {
  const normalizedLogin = login.toLowerCase();
  const isPrivateViewer = Boolean(
    session?.accessToken &&
      session?.user?.login &&
      (session.includePrivate || session.user.login.toLowerCase() === normalizedLogin)
  );

  const token = isPrivateViewer ? session.accessToken : env.github.token || null;
  const dataSource = isPrivateViewer
    ? session.includePrivate && session.user.login.toLowerCase() === normalizedLogin
      ? 'oauth-private'
      : 'oauth-public'
    : token
      ? 'server-graphql'
      : 'public-fallback';

  const persistToDisk = !isPrivateViewer;
  const viewerScope = isPrivateViewer ? `priv:${sha256Short(session.accessToken)}` : 'pub';
  const cacheKey = `${viewerScope}:${normalizedLogin}:${year}:${tzOffsetMinutes}:${dataSource}`;

  if (!refresh) {
    const cached = await getCached(cacheKey, { persistToDisk });
    if (cached) {
      return { ...cached, meta: { ...cached.meta, cacheHit: true } };
    }
  }

  if (inFlightWrapped.has(cacheKey)) {
    return inFlightWrapped.get(cacheKey);
  }

  const run = (async () => {
    const now = new Date();
    let result;
    try {
      if (token) {
        result = await buildFromGraphQL({
          login,
          year,
          tzOffsetMinutes,
          token,
          dataSource,
          now,
        });
      } else {
        result = await buildFromPublicFallback({
          login,
          year,
          tzOffsetMinutes,
          now,
        });
      }
    } catch (err) {
      const canUsePublicFallback =
        !isPrivateViewer &&
        (err?.code === 'GITHUB_RATE_LIMITED' || err?.code === 'GITHUB_UPSTREAM_ERROR');
      if (canUsePublicFallback) {
        return tryPublicRateLimitFallback({
          login,
          year,
          tzOffsetMinutes,
          cacheKey,
          now,
          err,
        });
      }
      throw err;
    }

    const ttl = isPrivateViewer ? env.cache.privateTtlSeconds : env.cache.ttlSeconds;
    await setCached(cacheKey, result, ttl, { persistToDisk });
    return { ...result, meta: { ...result.meta, cacheHit: false } };
  })().finally(() => {
    inFlightWrapped.delete(cacheKey);
  });

  inFlightWrapped.set(cacheKey, run);
  return run;
}

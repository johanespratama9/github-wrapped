import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Check,
  Code2,
  ExternalLink,
  Layers,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { api, extractApiError } from '../services/api.js';
import { useLanguage } from '../hooks/useLanguage.jsx';
import { COPY } from '../features/wrapped/recapCopy.js';
import {
  formatHourRange,
  formatIsoDate,
  formatMonthLong,
  formatMonthShort,
  formatNumber,
  formatPercent,
  formatTzLabel,
  formatWeekdayLong,
  formatWeekdayShort,
} from '../utils/formatters.js';
import AvatarImage from '../components/AvatarImage.jsx';
import CountUpNumber from '../components/CountUpNumber.jsx';
import ContributionHeatmap from '../components/ContributionHeatmap.jsx';
import ReadmeEmbedModal from '../components/ReadmeEmbedModal.jsx';
import { EmptyWrappedState, ErrorState, LoadingState } from '../components/StateViews.jsx';

export default function DashboardPage() {
  const { username = '', year: yearParam } = useParams();
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const t = COPY[lang].dashboard;
  const sourceLabels = COPY[lang].sources;

  const currentYear = new Date().getUTCFullYear();
  const selectedYear = useMemo(() => {
    const parsed = Number.parseInt(yearParam || '', 10);
    return Number.isFinite(parsed) && parsed >= 2008 && parsed <= currentYear ? parsed : currentYear;
  }, [yearParam, currentYear]);

  const tzOffset = useMemo(() => -new Date().getTimezoneOffset(), []);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [readmeOpen, setReadmeOpen] = useState(false);
  const [repoSort, setRepoSort] = useState('contrib');

  const fetchData = useCallback(
    async ({ forceRefresh = false } = {}) => {
      if (!username) return;
      if (forceRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const resp = await api.get(`/wrapped/${encodeURIComponent(username)}`, {
          params: { year: selectedYear, tz: tzOffset, refresh: forceRefresh ? 1 : 0 },
        });
        setData(resp.data);
        setRepoSort(resp.data?.meta?.breakdownAvailable ? 'contrib' : 'stars');
      } catch (err) {
        setError(extractApiError(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [username, selectedYear, tzOffset]
  );

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (data?.profile?.login) {
      document.title = `@${data.profile.login} (${selectedYear}) | GitWrap`;
    } else {
      document.title = `GitWrap: Rekap Tahunan Aktivitas GitHub`;
    }
  }, [data, selectedYear]);

  const handleCopyShare = async () => {
    const shareUrl = `${window.location.origin}/u/${encodeURIComponent(data?.profile?.login || username)}/${selectedYear}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const sortedRepos = useMemo(() => {
    const list = [...(data?.topRepositories || [])];
    if (repoSort === 'stars') {
      list.sort((a, b) => (b.stars || 0) - (a.stars || 0));
    } else {
      list.sort((a, b) => (b.totalContributions ?? b.stars ?? 0) - (a.totalContributions ?? a.stars ?? 0));
    }
    return list;
  }, [data, repoSort]);

  if (loading) {
    return (
      <main id="main-content" className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <LoadingState username={username} year={selectedYear} />
      </main>
    );
  }

  if (error) {
    return (
      <main id="main-content" className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <ErrorState
          code={error.code}
          message={error.message}
          resetAt={error.resetAt}
          onRetry={() => fetchData({ forceRefresh: true })}
        />
      </main>
    );
  }

  if (!data) return null;

  const isZeroYear = data.meta.calendarAvailable && data.totals.contributions === 0;
  const availableYears = data.meta.availableYears || [selectedYear];
  const monthlyChartData = (data.monthly || []).map((m) => ({
    label: formatMonthShort(m.month, lang),
    fullLabel: formatMonthLong(m.month, lang),
    contributions: m.contributions,
    isPeak: data.peakMonth?.month === m.month && m.contributions > 0,
  }));
  const weekdayChartData = (data.weekdayDistribution || []).map((w) => ({
    label: formatWeekdayShort(w.weekday, lang),
    fullLabel: formatWeekdayLong(w.weekday, lang),
    contributions: w.contributions,
  }));
  const peakWeekdayCount = Math.max(0, ...weekdayChartData.map((w) => w.contributions));
  const hourChartData = (data.hours?.distribution || []).map((h) => ({
    label: String(h.hour).padStart(2, '0'),
    range: formatHourRange(h.hour),
    count: h.count,
    isPeak: data.hours?.peakHour === h.hour && h.count > 0,
  }));
  const personaCopy = data.persona ? COPY[lang].personas[data.persona.id] : null;
  const breakdownItems = [
    { label: t.commits, value: data.totals.commits },
    { label: t.pullRequests, value: data.totals.pullRequests },
    { label: t.reviews, value: data.totals.reviews },
    { label: t.issues, value: data.totals.issues },
    { label: t.newRepos, value: data.totals.newRepositories },
    { label: t.externalRepos, value: data.totals.externalRepositories },
    {
      label: t.restricted,
      value: data.totals.restrictedContributions > 0 ? data.totals.restrictedContributions : null,
    },
  ].filter((item) => item.value !== null && item.value !== undefined);

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
      <section className="flex flex-col gap-6 border-b border-[var(--border-subtle)] pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-start gap-4 sm:gap-5">
          <AvatarImage
            src={data.profile.avatarUrl}
            name={data.profile.name || data.profile.login}
            size={84}
            priority
          />
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)] sm:text-4xl">
              {data.profile.name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--ink-muted)]">
              <a
                href={data.profile.profileUrl}
                target="_blank"
                rel="noreferrer"
                className="font-mono-data inline-flex items-center gap-1 text-[var(--accent-text)] hover:underline"
              >
                @{data.profile.login}
                <ExternalLink size={13} aria-hidden="true" />
              </a>
              <span className="font-mono-data text-xs">
                {sourceLabels[data.meta.dataSource] || data.meta.dataSource}
              </span>
              <span className="font-mono-data text-xs">
                {data.meta.cacheHit ? t.cachedNote : t.liveNote}
              </span>
            </div>
            {data.profile.bio && (
              <p className="mt-2 max-w-xl text-sm text-[var(--ink-muted)]">{data.profile.bio}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="dash-year-select" className="sr-only">
            {lang === 'id' ? 'Pilih tahun' : 'Select year'}
          </label>
          <select
            id="dash-year-select"
            value={selectedYear}
            onChange={(e) => navigate(`/u/${encodeURIComponent(data.profile.login)}/${e.target.value}`)}
            className="font-mono-data min-h-[44px] rounded-lg border border-[var(--border-control)] bg-[var(--bg-panel)] px-3 text-sm text-[var(--ink)]"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <Link
            to={`/u/${encodeURIComponent(data.profile.login)}/${selectedYear}/story`}
            className="btn-primary text-sm"
          >
            <Layers size={16} aria-hidden="true" />
            <span>{t.openStory}</span>
          </Link>

          <button
            type="button"
            onClick={() => setReadmeOpen(true)}
            className="btn-secondary text-sm"
          >
            <Code2 size={16} aria-hidden="true" />
            <span>{t.exportReadme}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyShare}
            className="btn-secondary text-sm"
            aria-live="polite"
          >
            {copiedShare ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
            <span>{copiedShare ? t.copied : t.copyShare}</span>
          </button>

          <button
            type="button"
            onClick={() => fetchData({ forceRefresh: true })}
            disabled={refreshing}
            className="btn-ghost text-sm"
            aria-label={t.refresh}
          >
            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} aria-hidden="true" />
          </button>
        </div>
      </section>

      {data.meta.staleFallback && (
        <div className="mt-6 rounded-xl border border-[#6E5C26] bg-[var(--warn-bg)] px-4 py-3 text-sm text-[var(--warn-ink)]">
          {t.staleNotice(
            data.meta.rateLimitResetAt
              ? new Date(data.meta.rateLimitResetAt).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US')
              : ''
          )}
        </div>
      )}

      {data.meta.dataSource === 'public-calendar-only' && !data.meta.staleFallback && (
        <div className="mt-6 rounded-xl border border-[#6E5C26] bg-[var(--warn-bg)] px-4 py-3 text-sm text-[var(--warn-ink)]">
          {t.calendarOnlyNotice(
            data.meta.rateLimitResetAt
              ? new Date(data.meta.rateLimitResetAt).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US')
              : ''
          )}
        </div>
      )}

      {data.meta.dataSource === 'public-fallback' && !data.meta.staleFallback && (
        <div className="mt-6 rounded-xl border border-[#6E5C26] bg-[var(--warn-bg)] px-4 py-3 text-sm text-[var(--warn-ink)]">
          {t.fallbackNotice}
        </div>
      )}

      {isZeroYear ? (
        <EmptyWrappedState username={data.profile.login} year={selectedYear} onBackHome />
      ) : (
        <>
          <section className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
            <div className="surface-panel flex flex-col justify-between p-6 lg:col-span-5">
              <div className="text-sm font-medium text-[var(--ink-muted)]">{t.kpiContributions}</div>
              <div className="mt-3 text-[clamp(3rem,7vw,4.5rem)] font-bold leading-none text-[var(--accent-text)]">
                {data.totals.contributions !== null ? (
                  <CountUpNumber value={data.totals.contributions} lang={lang} />
                ) : (
                  <span className="font-mono-data">-</span>
                )}
              </div>
              {data.peakDay && (
                <p className="font-mono-data mt-4 text-xs text-[var(--ink-muted)]">
                  {lang === 'id' ? 'Puncak harian' : 'Daily peak'}:{' '}
                  <span className="text-[var(--ink)]">{formatNumber(data.peakDay.count, lang)}</span>{' '}
                  ({formatIsoDate(data.peakDay.date, lang)})
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7">
              <div className="surface-panel flex flex-col justify-between p-5">
                <div className="text-xs font-medium text-[var(--ink-muted)]">{t.kpiStreak}</div>
                <div className="font-mono-data mt-3 text-3xl font-bold text-[var(--ink)]">
                  {data.streaks.longestStreak.days}{' '}
                  <span className="text-sm font-medium text-[var(--ink-muted)]">{t.daysUnit}</span>
                </div>
                <div className="font-mono-data mt-2 text-xs text-[var(--ink-muted)]">
                  {data.streaks.longestStreak.startDate
                    ? `${formatIsoDate(data.streaks.longestStreak.startDate, lang)}`
                    : '-'}
                </div>
              </div>

              <div className="surface-panel flex flex-col justify-between p-5">
                <div className="text-xs font-medium text-[var(--ink-muted)]">{t.kpiActiveDays}</div>
                <div className="font-mono-data mt-3 text-3xl font-bold text-[var(--ink)]">
                  {formatNumber(data.streaks.activeDays, lang)}
                </div>
                <div className="font-mono-data mt-2 text-xs text-[var(--ink-muted)]">
                  {t.ofDays} {formatNumber(data.streaks.totalDaysInPeriod, lang)} {t.daysUnit}
                </div>
              </div>

              <div className="surface-panel flex flex-col justify-between p-5">
                <div className="text-xs font-medium text-[var(--ink-muted)]">{t.kpiPeakMonth}</div>
                <div className="mt-3 text-2xl font-extrabold text-[var(--ink)]">
                  {data.peakMonth ? formatMonthLong(data.peakMonth.month, lang) : '-'}
                </div>
                <div className="font-mono-data mt-2 text-xs text-[var(--ink-muted)]">
                  {data.peakMonth
                    ? `${formatNumber(data.peakMonth.contributions, lang)} ${lang === 'id' ? 'kontribusi' : 'contributions'}`
                    : '-'}
                </div>
              </div>
            </div>
          </section>

          {data.meta.calendarAvailable && data.calendar.days.length > 0 && (
            <section className="surface-panel mt-6 p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-bold text-[var(--ink)]">{t.heatmapTitle}</h2>
                <span className="font-mono-data text-xs text-[var(--ink-muted)]">
                  {selectedYear} | {formatTzLabel(data.meta.tzOffsetMinutes)}
                </span>
              </div>
              <ContributionHeatmap
                days={data.calendar.days}
                lang={lang}
                legendLess={t.heatmapLegendLess}
                legendMore={t.heatmapLegendMore}
              />
            </section>
          )}

          <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="surface-panel p-5 sm:p-6 lg:col-span-7">
              <h2 className="mb-4 text-lg font-bold text-[var(--ink)]">{t.monthlyTitle}</h2>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#B8BEB9', fontSize: 12, fontFamily: 'IBM Plex Mono, monospace' }}
                      axisLine={{ stroke: '#2B3530' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#B8BEB9', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(242,239,233,0.06)' }}
                      contentStyle={{
                        backgroundColor: '#141917',
                        border: '1px solid #6B7870',
                        borderRadius: '8px',
                        color: '#F2EFE9',
                        fontSize: '12px',
                      }}
                      labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel || ''}
                    />
                    <Bar dataKey="contributions" radius={[4, 4, 0, 0]}>
                      {monthlyChartData.map((entry) => (
                        <Cell key={entry.label} fill={entry.isPeak ? '#3DDC84' : '#4E5D55'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="surface-panel p-5 sm:p-6 lg:col-span-5">
              <h2 className="mb-4 text-lg font-bold text-[var(--ink)]">{t.weekdayTitle}</h2>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weekdayChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#B8BEB9', fontSize: 12, fontFamily: 'IBM Plex Mono, monospace' }}
                      axisLine={{ stroke: '#2B3530' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#B8BEB9', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(242,239,233,0.06)' }}
                      contentStyle={{
                        backgroundColor: '#141917',
                        border: '1px solid #6B7870',
                        borderRadius: '8px',
                        color: '#F2EFE9',
                        fontSize: '12px',
                      }}
                      labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel || ''}
                    />
                    <Bar dataKey="contributions" radius={[4, 4, 0, 0]}>
                      {weekdayChartData.map((entry) => (
                        <Cell
                          key={entry.label}
                          fill={entry.contributions === peakWeekdayCount && peakWeekdayCount > 0 ? '#3DDC84' : '#4E5D55'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="surface-panel p-5 sm:p-6 lg:col-span-7">
              <h2 className="text-lg font-bold text-[var(--ink)]">{t.hourTitle}</h2>
              {hourChartData.length === 24 ? (
                <>
                  <div className="mt-4 h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={hourChartData} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
                        <XAxis
                          dataKey="label"
                          interval={2}
                          tick={{ fill: '#B8BEB9', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                          axisLine={{ stroke: '#2B3530' }}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: '#B8BEB9', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                          axisLine={false}
                          tickLine={false}
                          allowDecimals={false}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(242,239,233,0.06)' }}
                          contentStyle={{
                            backgroundColor: '#141917',
                            border: '1px solid #6B7870',
                            borderRadius: '8px',
                            color: '#F2EFE9',
                            fontSize: '12px',
                          }}
                          labelFormatter={(_, payload) => payload?.[0]?.payload?.range || ''}
                        />
                        <Bar dataKey="count" radius={[3, 3, 0, 0]}>
                          {hourChartData.map((entry) => (
                            <Cell key={entry.label} fill={entry.isPeak ? '#3DDC84' : '#4E5D55'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="font-mono-data mt-3 text-xs text-[var(--ink-muted)]">
                    {t.sampleCaption(data.sampling.commitCount, data.sampling.repoCount, formatTzLabel(data.meta.tzOffsetMinutes))}
                  </p>
                </>
              ) : (
                <p className="mt-3 text-sm text-[var(--ink-muted)]">{t.hourEmpty}</p>
              )}
            </div>

            <div className="surface-panel p-5 sm:p-6 lg:col-span-5">
              <h2 className="text-lg font-bold text-[var(--ink)]">{t.languagesTitle}</h2>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                {data.languages.basis === 'bytes' ? t.languagesBasisBytes : t.languagesBasisRepos}
              </p>
              {data.languages.items.length > 0 ? (
                <div className="mt-5 space-y-3.5">
                  {data.languages.items.map((item, idx) => (
                    <div key={item.name}>
                      <div className="mb-1.5 flex items-baseline justify-between text-sm">
                        <span className="font-semibold text-[var(--ink)]">{item.name}</span>
                        <span className="font-mono-data text-xs text-[var(--ink-muted)]">
                          {formatPercent(item.percentage)}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[rgba(242,239,233,0.1)]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(3, item.percentage)}%`,
                            backgroundColor: idx === 0 ? '#3DDC84' : item.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-[var(--ink-muted)]">
                  {data.meta.rateLimitLimited ? t.rateLimitEmptySection : '-'}
                </p>
              )}
            </div>
          </section>

          <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="surface-panel p-5 sm:p-6 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-[var(--ink)]">{t.reposTitle}</h2>
                {sortedRepos.length > 1 && (
                  <div className="flex gap-2">
                    {data.meta.breakdownAvailable && (
                      <button
                        type="button"
                        onClick={() => setRepoSort('contrib')}
                        aria-pressed={repoSort === 'contrib'}
                        className={`min-h-[44px] rounded-md px-3.5 text-xs font-semibold ${
                          repoSort === 'contrib'
                            ? 'bg-[var(--accent)] text-[var(--ink-on-accent)]'
                            : 'border border-[var(--border-control)] text-[var(--ink-muted)]'
                        }`}
                      >
                        {t.sortContrib}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setRepoSort('stars')}
                      aria-pressed={repoSort === 'stars'}
                      className={`min-h-[44px] rounded-md px-3.5 text-xs font-semibold ${
                        repoSort === 'stars'
                          ? 'bg-[var(--accent)] text-[var(--ink-on-accent)]'
                          : 'border border-[var(--border-control)] text-[var(--ink-muted)]'
                      }`}
                    >
                      {t.sortStars}
                    </button>
                  </div>
                )}
              </div>

              {sortedRepos.length > 0 ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--ink-muted)]">
                        <th className="py-2.5 pr-4 font-semibold">{t.reposColRepo}</th>
                        <th className="py-2.5 pr-4 font-semibold">{t.reposColLang}</th>
                        {data.meta.breakdownAvailable && (
                          <th className="py-2.5 pr-4 text-right font-semibold">{t.reposColContrib}</th>
                        )}
                        <th className="py-2.5 pr-4 text-right font-semibold">{t.reposColStars}</th>
                        <th className="py-2.5 text-right font-semibold">{t.reposColForks}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {sortedRepos.map((repo) => (
                        <tr key={repo.nameWithOwner}>
                          <td className="py-3 pr-4">
                            <a
                              href={repo.url}
                              target="_blank"
                              rel="noreferrer"
                              className="font-semibold text-[var(--ink)] hover:text-[var(--accent-text)] hover:underline"
                            >
                              {repo.nameWithOwner}
                            </a>
                            {repo.description && (
                              <p className="mt-0.5 line-clamp-1 max-w-sm text-xs text-[var(--ink-muted)]">
                                {repo.description}
                              </p>
                            )}
                          </td>
                          <td className="font-mono-data py-3 pr-4 text-xs text-[var(--ink-muted)]">
                            {repo.language || '-'}
                          </td>
                          {data.meta.breakdownAvailable && (
                            <td className="font-mono-data py-3 pr-4 text-right font-semibold text-[var(--accent-text)]">
                              {formatNumber(repo.totalContributions, lang)}
                            </td>
                          )}
                          <td className="font-mono-data py-3 pr-4 text-right text-[var(--ink)]">
                            {formatNumber(repo.stars, lang)}
                          </td>
                          <td className="font-mono-data py-3 text-right text-[var(--ink-muted)]">
                            {formatNumber(repo.forks, lang)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-4 text-sm text-[var(--ink-muted)]">
                  {data.meta.rateLimitLimited ? t.rateLimitEmptySection : '-'}
                </p>
              )}
            </div>

            <div className="space-y-6 lg:col-span-4">
              {personaCopy && (
                <div className="surface-panel p-5">
                  <div className="text-xs font-medium text-[var(--ink-muted)]">{t.personaTitle}</div>
                  <div className="mt-2 text-2xl font-extrabold text-[var(--accent-text)]">
                    {personaCopy.label}
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">
                    {personaCopy.describe(data.persona.evidence)}
                  </p>
                </div>
              )}

              {breakdownItems.length > 0 && (
                <div className="surface-panel p-5">
                  <h2 className="text-base font-bold text-[var(--ink)]">{t.collabTitle}</h2>
                  <dl className="mt-3 divide-y divide-[var(--border-subtle)] text-sm">
                    {breakdownItems.map((item) => (
                      <div key={item.label} className="flex items-center justify-between py-2.5">
                        <dt className="text-[var(--ink-muted)]">{item.label}</dt>
                        <dd className="font-mono-data font-semibold text-[var(--ink)]">
                          {formatNumber(item.value, lang)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {(data.commitPrefixes?.length || 0) > 0 && (
                <div className="surface-panel p-5">
                  <h2 className="text-base font-bold text-[var(--ink)]">{t.prefixTitle}</h2>
                  <div className="mt-3 space-y-2 text-sm">
                    {data.commitPrefixes.map((p) => (
                      <div key={p.type} className="flex items-center justify-between">
                        <span className="font-mono-data text-[var(--accent-text)]">{p.type}:</span>
                        <span className="font-mono-data text-xs text-[var(--ink-muted)]">
                          {p.count} ({formatPercent(p.percentage)})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        </>
      )}

      <ReadmeEmbedModal
        open={readmeOpen}
        onClose={() => setReadmeOpen(false)}
        username={data.profile.login}
        year={selectedYear}
      />
    </main>
  );
}

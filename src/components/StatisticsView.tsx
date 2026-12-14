import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { DerivedStatistics } from '../types/focus';

interface StatisticsViewProps {
  stats: DerivedStatistics;
  hasSessions: boolean;
  onGoToFocus: () => void;
}

type ChartGranularity = 'day' | 'week';

function formatHoursAndMinutes(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function StatisticsView({
  stats,
  hasSessions,
  onGoToFocus,
}: StatisticsViewProps) {
  const [granularity, setGranularity] = useState<ChartGranularity>('day');

  if (!hasSessions) {
    return (
      <section className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-12 sm:px-8">
        <div className="glass-surface mx-auto my-auto w-full max-w-md rounded-2xl p-7 sm:p-8 text-center">
          <h1 className="text-xl font-semibold text-slate-950 dark:text-white">
            No focus data yet
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Complete your first session to see your focused minutes, daily
            consistency, and top projects.
          </p>
          <button
            type="button"
            onClick={onGoToFocus}
            className="depth-btn-primary mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 transition-colors whitespace-nowrap"
          >
            <span>Start First Session</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>
    );
  }

  const buckets =
    granularity === 'day'
      ? stats.dailyBuckets.map((b) => ({
          key: b.dateKey,
          label: b.label,
          minutes: b.minutes,
          sessionsCount: b.sessionsCount,
        }))
      : stats.weeklyBuckets.map((b) => ({
          key: b.weekKey,
          label: b.label,
          minutes: b.minutes,
          sessionsCount: b.sessionsCount,
        }));

  const maxBucketMinutes = Math.max(1, ...buckets.map((b) => b.minutes));
  const maxProjectMinutes = Math.max(
    1,
    ...stats.topProjects.map((p) => p.totalMinutes)
  );

  const summaryItems = [
    {
      label: 'Total focused',
      value: formatHoursAndMinutes(stats.totalFocusedMinutes),
      sub: `${stats.totalFocusedMinutes} min`,
      featuredMobile: true,
    },
    {
      label: 'Completed sessions',
      value: String(stats.completedSessions),
      sub:
        stats.interruptedSessions > 0
          ? `${stats.interruptedSessions} ended early`
          : 'All completed',
      featuredMobile: false,
    },
    {
      label: 'Average length',
      value: `${stats.averageSessionMinutes} min`,
      sub: 'Per session',
      featuredMobile: false,
    },
    {
      label: 'Current streak',
      value: `${stats.currentStreakDays} ${stats.currentStreakDays === 1 ? 'day' : 'days'}`,
      sub: 'Active run',
      featuredMobile: false,
    },
    {
      label: 'Longest streak',
      value: `${stats.longestStreakDays} ${stats.longestStreakDays === 1 ? 'day' : 'days'}`,
      sub: 'Personal best',
      featuredMobile: false,
    },
  ];

  return (
    <section className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-8 sm:py-10">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
          Statistics
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Stored locally on this device.
        </p>
      </div>

      {/* Balanced 5-metric grid: 1 full-width + 2x2 on iPhone, 3+2 on Tablet, 5-across on Desktop */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {summaryItems.map((item) => (
          <div
            key={item.label}
            className={`glass-surface rounded-xl px-4 py-4 sm:px-5 ${
              item.featuredMobile ? 'col-span-2 sm:col-span-1' : ''
            }`}
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {item.label}
            </p>
            <p className="mt-1.5 font-mono-tabular text-xl sm:text-2xl font-semibold text-slate-950 dark:text-white">
              {item.value}
            </p>
            <p className="mt-1 font-mono-tabular text-xs text-slate-400 dark:text-slate-500">
              {item.sub}
            </p>
          </div>
        ))}
      </div>

      {/* Focus Time by Day / Week */}
      <div className="glass-surface mt-6 sm:mt-8 rounded-2xl p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-950 dark:text-white">
              Focus time
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {granularity === 'day'
                ? 'Last 7 days on mobile · 14 days on desktop'
                : 'Last 8 weeks'}
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-white/[0.08] dark:bg-white/[0.03]">
            <button
              type="button"
              onClick={() => setGranularity('day')}
              className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                granularity === 'day'
                  ? 'depth-btn-secondary bg-white text-slate-950 dark:bg-white/14 dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Day
            </button>
            <button
              type="button"
              onClick={() => setGranularity('week')}
              className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                granularity === 'week'
                  ? 'depth-btn-secondary bg-white text-slate-950 dark:bg-white/14 dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Week
            </button>
          </div>
        </div>

        <div className="mt-7 flex h-44 sm:h-48 items-end gap-2 sm:gap-3">
          {buckets.map((bucket, idx) => {
            const hideOlderOnMobile =
              granularity === 'day' && idx < buckets.length - 7;
            const hideAlternatingWeekLabelOnMobile =
              granularity === 'week' && idx % 2 === 1 && idx !== buckets.length - 1;
            const heightPct =
              bucket.minutes > 0
                ? Math.max(8, Math.round((bucket.minutes / maxBucketMinutes) * 100))
                : 4;

            return (
              <div
                key={bucket.key}
                className={`${
                  hideOlderOnMobile ? 'hidden sm:flex' : 'flex'
                } group h-full min-w-0 flex-1 flex-col items-center justify-end`}
                title={`${bucket.label}: ${bucket.minutes} min (${bucket.sessionsCount} sessions)`}
              >
                <span className="mb-1.5 font-mono-tabular text-[11px] text-slate-400 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity dark:text-slate-400">
                  {bucket.minutes > 0 ? `${bucket.minutes}m` : ''}
                </span>
                <div className="flex w-full flex-1 items-end justify-center">
                  <div
                    style={{ height: `${heightPct}%` }}
                    className={`w-full max-w-[34px] rounded-t-md transition-all duration-200 ${
                      bucket.minutes > 0
                        ? 'bg-slate-800 group-hover:bg-amber-600 dark:bg-amber-500/85 dark:group-hover:bg-amber-400'
                        : 'bg-slate-200/70 dark:bg-white/[0.06]'
                    }`}
                  />
                </div>
                <span
                  className={`mt-2.5 w-full truncate text-center text-[11px] text-slate-500 dark:text-slate-400 ${
                    hideAlternatingWeekLabelOnMobile ? 'invisible sm:visible' : ''
                  }`}
                >
                  {bucket.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Top focus names */}
      <div className="glass-surface mt-6 sm:mt-8 rounded-2xl p-5 sm:p-7">
        <h2 className="text-base font-semibold text-slate-950 dark:text-white">
          Focus breakdown
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Projects and tasks with the most focused time
        </p>

        {stats.topProjects.length === 0 ? (
          <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">
            No project totals available yet.
          </p>
        ) : (
          <div className="mt-6 divide-y divide-slate-200/70 dark:divide-white/[0.06]">
            {stats.topProjects.map((project) => {
              const widthPct = Math.max(
                4,
                Math.round((project.totalMinutes / maxProjectMinutes) * 100)
              );
              return (
                <div key={project.focusName} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {project.focusName}
                    </span>
                    <div className="flex items-center gap-2 font-mono-tabular text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {formatHoursAndMinutes(project.totalMinutes)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {project.sessionsCount}{' '}
                        {project.sessionsCount === 1 ? 'session' : 'sessions'}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/[0.06]">
                    <div
                      style={{ width: `${widthPct}%` }}
                      className="h-full rounded-full bg-slate-800 dark:bg-amber-400/85"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

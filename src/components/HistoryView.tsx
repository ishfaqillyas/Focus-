import { useMemo, useState } from 'react';
import { ArrowRight, Search, Trash2 } from 'lucide-react';
import { FocusSession } from '../types/focus';
import { formatDurationLabel } from '../utils/timerEngine';

interface HistoryViewProps {
  sessions: FocusSession[];
  onDeleteSession: (sessionId: string) => void;
  onGoToFocus: () => void;
}

type StatusFilter = 'all' | 'completed' | 'interrupted';

export function HistoryView({
  sessions,
  onDeleteSession,
  onGoToFocus,
}: HistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const filteredSessions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) {
        return false;
      }
      if (!query) return true;
      return (
        s.focusName.toLowerCase().includes(query) ||
        Boolean(s.reflection?.accomplished?.toLowerCase().includes(query)) ||
        Boolean(s.reflection?.distractedBy?.toLowerCase().includes(query))
      );
    });
  }, [sessions, searchQuery, statusFilter]);

  if (sessions.length === 0) {
    return (
      <section className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-12 sm:px-8">
        <div className="glass-surface mx-auto my-auto w-full max-w-md rounded-2xl p-7 sm:p-8 text-center">
          <h1 className="text-xl font-semibold text-slate-950 dark:text-white">
            No session history yet
          </h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Finished and stopped sessions appear here with their duration and
            optional reflections.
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

  return (
    <section className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-8 sm:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
            History
          </h1>
          <p className="mt-1 font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
            {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'} logged
          </p>
        </div>

        {/* Search & Filter (16px on mobile prevents iOS Safari zoom) */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sessions..."
              aria-label="Search sessions"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white/85 pl-9 pr-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none sm:w-52 dark:border-white/10 dark:bg-white/[0.04] dark:text-white dark:placeholder:text-slate-500"
            />
          </div>

          <div className="grid grid-cols-3 sm:flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-white/[0.08] dark:bg-white/[0.03]">
            {(['all', 'completed', 'interrupted'] as StatusFilter[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab
                    ? 'depth-btn-secondary bg-white text-slate-950 dark:bg-white/14 dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Session List */}
      <div className="glass-surface mt-6 divide-y divide-slate-200/80 rounded-2xl dark:divide-white/[0.06]">
        {filteredSessions.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No sessions match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="mt-3 min-h-[40px] px-3 text-xs font-medium text-amber-700 hover:underline dark:text-amber-400"
            >
              Clear filters
            </button>
          </div>
        ) : (
          filteredSessions.map((session) => {
            const dateStr = new Date(session.startedAt).toLocaleDateString(
              undefined,
              {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              }
            );
            const timeStr = new Date(session.startedAt).toLocaleTimeString(
              undefined,
              {
                hour: 'numeric',
                minute: '2-digit',
              }
            );
            const isCompleted = session.status === 'completed';

            return (
              <div
                key={session.id}
                className="flex items-start justify-between gap-3 px-4 py-4 sm:px-6"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-950 dark:text-white">
                    {session.focusName}
                  </p>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono-tabular">
                      {dateStr} · {timeStr}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {formatDurationLabel(session.actualFocusedMs)}
                      {!isCompleted &&
                        ` / ${formatDurationLabel(session.plannedDurationMs)}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        isCompleted
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }
                    >
                      {isCompleted ? 'Completed' : 'Interrupted'}
                    </span>
                  </div>

                  {(session.reflection?.accomplished ||
                    session.reflection?.distractedBy) && (
                    <div className="mt-2.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {session.reflection.accomplished && (
                        <p className="break-words">
                          <span className="text-slate-400 dark:text-slate-500">
                            Accomplished:{' '}
                          </span>
                          {session.reflection.accomplished}
                        </p>
                      )}
                      {session.reflection.distractedBy && (
                        <p className="break-words">
                          <span className="text-slate-400 dark:text-slate-500">
                            Distracted by:{' '}
                          </span>
                          {session.reflection.distractedBy}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteSession(session.id)}
                  aria-label={`Delete session ${session.focusName}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-red-500/10 hover:text-red-600 dark:text-slate-500 dark:hover:text-red-400 transition-colors shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

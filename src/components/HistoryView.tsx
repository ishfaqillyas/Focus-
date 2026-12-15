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
          <h1 className="text-xl font-semibold text-[#17191F] dark:text-[#F5F6F8]">
            No session history yet
          </h1>
          <p className="mt-2 text-sm text-[#474D5C] dark:text-[#A6ADBB]">
            Finished and stopped sessions appear here with their duration and
            optional reflections.
          </p>
          <button
            type="button"
            onClick={onGoToFocus}
            className="depth-btn-primary mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap"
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
          <h1 className="text-2xl font-semibold tracking-tight text-[#17191F] dark:text-[#F5F6F8]">
            History
          </h1>
          <p className="mt-1 font-mono-tabular text-xs text-[#636A7B] dark:text-[#A6ADBB]">
            {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'} logged
          </p>
        </div>

        {/* Search & Filter (16px on mobile prevents iOS Safari zoom) */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#636A7B] dark:text-[#7C8494]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sessions..."
              aria-label="Search sessions"
              className="min-h-[44px] w-full rounded-xl border border-[#17191F]/12 bg-white/90 pl-9 pr-3 text-base sm:text-sm text-[#17191F] placeholder:text-[#7C8494] focus:border-[#0D6E8D] focus:outline-none sm:w-52 dark:border-white/12 dark:bg-[#17191F]/70 dark:text-[#F5F6F8] dark:placeholder:text-[#7C8494] dark:focus:border-[#F5C542]"
            />
          </div>

          <div className="grid grid-cols-3 sm:flex items-center gap-1 rounded-xl border border-[#17191F]/10 bg-[#EAECEF]/85 p-1 dark:border-white/[0.08] dark:bg-white/[0.04]">
            {(['all', 'completed', 'interrupted'] as StatusFilter[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab
                    ? 'depth-btn-secondary bg-white text-[#17191F] dark:bg-[#F5C542]/18 dark:text-[#F5C542]'
                    : 'text-[#474D5C] hover:text-[#17191F] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Session List */}
      <div className="glass-surface mt-6 divide-y divide-[#17191F]/10 rounded-2xl dark:divide-white/[0.06]">
        {filteredSessions.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-[#474D5C] dark:text-[#A6ADBB]">
              No sessions match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="mt-3 min-h-[40px] px-3 text-xs font-medium text-[#8A6400] hover:underline dark:text-[#F5C542]"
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
                  <p className="truncate text-sm font-medium text-[#17191F] dark:text-[#F5F6F8]">
                    {session.focusName}
                  </p>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#636A7B] dark:text-[#A6ADBB]">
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
                          ? 'font-medium text-[#0D6E8D] dark:text-[#69C8E8]'
                          : 'font-medium text-[#8A6400] dark:text-[#F5C542]'
                      }
                    >
                      {isCompleted ? 'Completed' : 'Interrupted'}
                    </span>
                  </div>

                  {(session.reflection?.accomplished ||
                    session.reflection?.distractedBy) && (
                    <div className="mt-2.5 space-y-1 text-xs text-[#474D5C] dark:text-[#A6ADBB]">
                      {session.reflection.accomplished && (
                        <p className="break-words">
                          <span className="text-[#636A7B] dark:text-[#7C8494]">
                            Accomplished:{' '}
                          </span>
                          {session.reflection.accomplished}
                        </p>
                      )}
                      {session.reflection.distractedBy && (
                        <p className="break-words">
                          <span className="text-[#636A7B] dark:text-[#7C8494]">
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
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#636A7B] hover:bg-red-500/10 hover:text-red-600 dark:text-[#7C8494] dark:hover:text-red-400 transition-colors shrink-0"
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

import {
  DailyFocusBucket,
  DerivedStatistics,
  FocusSession,
  ProjectFocusSummary,
  WeeklyFocusBucket,
} from '../types/focus';

function toLocalDayKey(timestamp: number): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDaysToDayKey(dayKey: string, deltaDays: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const date = new Date(y, m - 1, d + deltaDays);
  return toLocalDayKey(date.getTime());
}

function getStartOfWeek(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfWeek = copy.getDay(); // 0 = Sun, 1 = Mon
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  copy.setDate(copy.getDate() + diffToMonday);
  return copy;
}

export function deriveStatistics(
  sessions: FocusSession[],
  now: number = Date.now()
): DerivedStatistics {
  const totalFocusedMs = sessions.reduce((acc, s) => acc + s.actualFocusedMs, 0);
  const totalFocusedMinutes = Math.round(totalFocusedMs / 60_000);

  const completed = sessions.filter((s) => s.status === 'completed');
  const interrupted = sessions.filter((s) => s.status === 'interrupted');

  const averageSessionMinutes =
    completed.length > 0
      ? Math.round(
          completed.reduce((acc, s) => acc + s.actualFocusedMs, 0) /
            completed.length /
            60_000
        )
      : sessions.length > 0
        ? Math.round(totalFocusedMs / sessions.length / 60_000)
        : 0;

  // Streaks based on calendar days with at least one completed session (or >= 5 min focused)
  const qualifyingDayKeys = new Set<string>();
  for (const s of sessions) {
    if (s.status === 'completed' || s.actualFocusedMs >= 5 * 60_000) {
      qualifyingDayKeys.add(toLocalDayKey(s.startedAt));
    }
  }

  const todayKey = toLocalDayKey(now);
  const yesterdayKey = addDaysToDayKey(todayKey, -1);

  let currentStreakDays = 0;
  if (qualifyingDayKeys.has(todayKey) || qualifyingDayKeys.has(yesterdayKey)) {
    let cursor = qualifyingDayKeys.has(todayKey) ? todayKey : yesterdayKey;
    while (qualifyingDayKeys.has(cursor)) {
      currentStreakDays += 1;
      cursor = addDaysToDayKey(cursor, -1);
    }
  }

  const sortedDays = Array.from(qualifyingDayKeys).sort();
  let longestStreakDays = 0;
  let running = 0;
  let prevDay: string | null = null;
  for (const dayKey of sortedDays) {
    if (prevDay && addDaysToDayKey(prevDay, 1) === dayKey) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreakDays) {
      longestStreakDays = running;
    }
    prevDay = dayKey;
  }

  // Last 14 days daily buckets
  const dailyMap = new Map<string, { ms: number; count: number }>();
  for (const s of sessions) {
    const key = toLocalDayKey(s.startedAt);
    const existing = dailyMap.get(key) ?? { ms: 0, count: 0 };
    existing.ms += s.actualFocusedMs;
    existing.count += 1;
    dailyMap.set(key, existing);
  }

  const dailyBuckets: DailyFocusBucket[] = [];
  const todayDate = new Date(now);
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(
      todayDate.getFullYear(),
      todayDate.getMonth(),
      todayDate.getDate() - i
    );
    const key = toLocalDayKey(d.getTime());
    const entry = dailyMap.get(key);
    const label = d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
    dailyBuckets.push({
      dateKey: key,
      label,
      minutes: entry ? Math.round(entry.ms / 60_000) : 0,
      sessionsCount: entry?.count ?? 0,
    });
  }

  // Last 8 weeks weekly buckets
  const weeklyMap = new Map<string, { ms: number; count: number }>();
  for (const s of sessions) {
    const weekStart = getStartOfWeek(new Date(s.startedAt));
    const weekKey = toLocalDayKey(weekStart.getTime());
    const existing = weeklyMap.get(weekKey) ?? { ms: 0, count: 0 };
    existing.ms += s.actualFocusedMs;
    existing.count += 1;
    weeklyMap.set(weekKey, existing);
  }

  const currentWeekStart = getStartOfWeek(todayDate);
  const weeklyBuckets: WeeklyFocusBucket[] = [];
  for (let w = 7; w >= 0; w -= 1) {
    const start = new Date(
      currentWeekStart.getFullYear(),
      currentWeekStart.getMonth(),
      currentWeekStart.getDate() - w * 7
    );
    const key = toLocalDayKey(start.getTime());
    const entry = weeklyMap.get(key);
    const label =
      w === 0
        ? 'This week'
        : start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    weeklyBuckets.push({
      weekKey: key,
      label,
      minutes: entry ? Math.round(entry.ms / 60_000) : 0,
      sessionsCount: entry?.count ?? 0,
    });
  }

  // Top projects / focus names
  const projectMap = new Map<
    string,
    { displayName: string; ms: number; sessionsCount: number; completedCount: number }
  >();
  for (const s of sessions) {
    const normalized = s.focusName.trim().toLowerCase() || 'deep work';
    const existing = projectMap.get(normalized) ?? {
      displayName: s.focusName.trim() || 'Deep Work',
      ms: 0,
      sessionsCount: 0,
      completedCount: 0,
    };
    existing.ms += s.actualFocusedMs;
    existing.sessionsCount += 1;
    if (s.status === 'completed') {
      existing.completedCount += 1;
    }
    projectMap.set(normalized, existing);
  }

  const topProjects: ProjectFocusSummary[] = Array.from(projectMap.values())
    .map((p) => ({
      focusName: p.displayName,
      totalMinutes: Math.round(p.ms / 60_000),
      sessionsCount: p.sessionsCount,
      completedCount: p.completedCount,
    }))
    .sort((a, b) => b.totalMinutes - a.totalMinutes || b.sessionsCount - a.sessionsCount)
    .slice(0, 8);

  return {
    totalFocusedMinutes,
    completedSessions: completed.length,
    interruptedSessions: interrupted.length,
    averageSessionMinutes,
    currentStreakDays,
    longestStreakDays,
    dailyBuckets,
    weeklyBuckets,
    topProjects,
  };
}

export function getRecentFocusNames(sessions: FocusSession[], limit = 6): string[] {
  const seen = new Set<string>();
  const recent: string[] = [];
  for (const session of sessions) {
    const clean = session.focusName.trim();
    if (!clean || clean === 'Rest & Reset') continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      recent.push(clean);
      if (recent.length >= limit) break;
    }
  }
  return recent;
}

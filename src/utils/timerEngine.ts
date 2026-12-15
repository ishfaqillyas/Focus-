import { ActiveSessionSnapshot, FocusSession, SessionMode } from '../types/focus';

export const ACTIVE_SESSION_SCHEMA_VERSION = 3;

export function generateSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `focus_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createActiveSnapshot(params: {
  focusName: string;
  durationMinutes: number;
  mode: SessionMode;
  shieldEnabled: boolean;
  blockedDomains?: string[];
  blockedAppNames?: string[];
  now?: number;
}): ActiveSessionSnapshot {
  const now = params.now ?? Date.now();
  const safeMinutes = Math.max(1, Math.min(240, Math.round(params.durationMinutes)));
  const plannedDurationMs = safeMinutes * 60_000;
  const trimmedName = params.focusName.trim();
  const isShielded = params.mode === 'focus' && params.shieldEnabled;

  return {
    id: generateSessionId(),
    mode: params.mode,
    status: 'running',
    focusName:
      params.mode === 'break'
        ? 'Rest & Reset'
        : trimmedName || 'Deep Work',
    plannedDurationMs,
    startedAt: now,
    targetEndAt: now + plannedDurationMs,
    pausedAt: null,
    accumulatedPausedMs: 0,
    updatedAt: now,
    schemaVersion: ACTIVE_SESSION_SCHEMA_VERSION,
    shieldActive: isShielded,
    blockedDomains: isShielded ? [...(params.blockedDomains ?? [])] : [],
    blockedAppNames: isShielded ? [...(params.blockedAppNames ?? [])] : [],
    tabSwitchesDuringFocus: 0,
  };
}

/**
 * Computes remaining milliseconds using real wall-clock timestamps.
 * Supports an optional monotonic floor (maxObservedNow) so backward system
 * clock steps during a running session never inflate remaining time.
 */
export function computeRemainingMs(
  snapshot: ActiveSessionSnapshot,
  now: number = Date.now(),
  minMonotonicNow?: number
): number {
  const effectiveClock =
    minMonotonicNow !== undefined ? Math.max(now, minMonotonicNow) : now;
  const referenceNow =
    snapshot.pausedAt !== null ? snapshot.pausedAt : effectiveClock;
  const clampedNow = Math.max(referenceNow, snapshot.startedAt);
  const rawRemaining = snapshot.targetEndAt - clampedNow;
  return Math.max(0, Math.min(snapshot.plannedDurationMs, rawRemaining));
}

export function computeElapsedFocusedMs(
  snapshot: ActiveSessionSnapshot,
  now: number = Date.now(),
  minMonotonicNow?: number
): number {
  const remaining = computeRemainingMs(snapshot, now, minMonotonicNow);
  return Math.max(0, snapshot.plannedDurationMs - remaining);
}

export function pauseSnapshot(
  snapshot: ActiveSessionSnapshot,
  now: number = Date.now(),
  minMonotonicNow?: number
): ActiveSessionSnapshot {
  if (snapshot.pausedAt !== null) return snapshot;
  const effectiveClock =
    minMonotonicNow !== undefined ? Math.max(now, minMonotonicNow) : now;
  const safeNow = Math.max(effectiveClock, snapshot.startedAt);
  return {
    ...snapshot,
    status: 'paused',
    pausedAt: safeNow,
    updatedAt: safeNow,
  };
}

export function resumeSnapshot(
  snapshot: ActiveSessionSnapshot,
  now: number = Date.now()
): ActiveSessionSnapshot {
  if (snapshot.pausedAt === null) return snapshot;
  const pauseDelta = Math.max(0, now - snapshot.pausedAt);
  return {
    ...snapshot,
    status: 'running',
    pausedAt: null,
    accumulatedPausedMs: snapshot.accumulatedPausedMs + pauseDelta,
    targetEndAt: snapshot.targetEndAt + pauseDelta,
    updatedAt: now,
  };
}

export function restartSnapshot(
  snapshot: ActiveSessionSnapshot,
  now: number = Date.now()
): ActiveSessionSnapshot {
  return {
    ...snapshot,
    id: generateSessionId(),
    status: 'running',
    startedAt: now,
    targetEndAt: now + snapshot.plannedDurationMs,
    pausedAt: null,
    accumulatedPausedMs: 0,
    updatedAt: now,
    tabSwitchesDuringFocus: 0,
  };
}

export function finalizeSnapshotToSession(
  snapshot: ActiveSessionSnapshot,
  status: 'completed' | 'interrupted',
  now: number = Date.now(),
  minMonotonicNow?: number
): FocusSession {
  const actualFocusedMs =
    status === 'completed'
      ? snapshot.plannedDurationMs
      : computeElapsedFocusedMs(snapshot, now, minMonotonicNow);
  const endedAt =
    status === 'completed'
      ? snapshot.targetEndAt
      : Math.max(snapshot.startedAt, snapshot.pausedAt ?? now);

  return {
    id: snapshot.id,
    focusName: snapshot.focusName,
    plannedDurationMs: snapshot.plannedDurationMs,
    actualFocusedMs,
    startedAt: snapshot.startedAt,
    endedAt,
    status,
    tabSwitchesDuringFocus: snapshot.tabSwitchesDuringFocus,
  };
}

export function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDurationLabel(ms: number): string {
  const totalMinutes = Math.round(ms / 60_000);
  if (totalMinutes < 1) {
    const secs = Math.max(1, Math.round(ms / 1000));
    return `${secs} sec`;
  }
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

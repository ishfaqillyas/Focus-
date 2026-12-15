export type AppPhase = 'READY' | 'FOCUSING' | 'COMPLETE';

export type AppView = 'focus' | 'statistics' | 'history' | 'settings';

export type SessionStatus = 'completed' | 'interrupted';

export type ActiveSessionStatus = 'running' | 'paused';

export type SessionMode = 'focus' | 'break';

export type ThemeMode = 'dark' | 'light';

export type AmbientSoundType = 'none' | 'rain' | 'brown-noise' | 'soft-drift';

export type AppCategory = 'video' | 'social' | 'games' | 'messaging' | 'custom';

export type PlatformKind = 'ios' | 'android' | 'desktop';

export type BlockingEnforcementLevel =
  | 'inactive'
  | 'enforced-companion'
  | 'browser-guard-only'
  | 'companion-required';

export interface BlockedAppTarget {
  id: string;
  name: string;
  category: AppCategory;
  desktopProcesses: string[];
  iosHint: string;
  androidPackage: string;
  enabled: boolean;
  isCustom?: boolean;
}

export interface CompanionHealthResponse {
  ok: boolean;
  version: string;
  platform: string;
  active: boolean;
  paused?: boolean;
  sessionId?: string | null;
  focusName?: string;
  blockedDomainsCount: number;
  blockedAppsCount: number;
  targetEndAt: number | null;
  hostsApplied?: boolean;
  hostsError?: string | null;
  processesWatched?: number;
}

export interface Reflection {
  accomplished?: string;
  distractedBy?: string;
}

export interface FocusSession {
  id: string;
  focusName: string;
  plannedDurationMs: number;
  actualFocusedMs: number;
  startedAt: number;
  endedAt: number;
  status: SessionStatus;
  tabSwitchesDuringFocus: number;
  reflection?: Reflection;
}

export interface ActiveSessionSnapshot {
  id: string;
  mode: SessionMode;
  status: ActiveSessionStatus;
  focusName: string;
  plannedDurationMs: number;
  startedAt: number;
  targetEndAt: number;
  pausedAt: number | null;
  accumulatedPausedMs: number;
  updatedAt: number;
  schemaVersion: number;
  shieldActive: boolean;
  blockedDomains: string[];
  blockedAppNames: string[];
  tabSwitchesDuringFocus: number;
}

export interface Settings {
  defaultDurationMinutes: number;
  breakDurationMinutes: number;
  soundEnabled: boolean;
  ambientSound: AmbientSoundType;
  volume: number;
  theme: ThemeMode;
  shieldEnabledByDefault: boolean;
  blockedDomains: string[];
  blockedApps: BlockedAppTarget[];
  companionBridgeEnabled: boolean;
  companionBridgeUrl: string;
}

export interface PersistedWorkspaceData {
  version: number;
  sessions: FocusSession[];
  activeSession: ActiveSessionSnapshot | null;
  settings: Settings;
  recoveredFromCorruption?: boolean;
  storageUnavailable?: boolean;
  migratedFromVersion?: number;
}

export interface WorkspaceBackupPayload {
  schemaVersion: number;
  exportedAt: string;
  sessions: FocusSession[];
  settings: Settings;
}

export interface DailyFocusBucket {
  dateKey: string;
  label: string;
  minutes: number;
  sessionsCount: number;
}

export interface WeeklyFocusBucket {
  weekKey: string;
  label: string;
  minutes: number;
  sessionsCount: number;
}

export interface ProjectFocusSummary {
  focusName: string;
  totalMinutes: number;
  sessionsCount: number;
  completedCount: number;
}

export interface DerivedStatistics {
  totalFocusedMinutes: number;
  completedSessions: number;
  interruptedSessions: number;
  averageSessionMinutes: number;
  currentStreakDays: number;
  longestStreakDays: number;
  dailyBuckets: DailyFocusBucket[];
  weeklyBuckets: WeeklyFocusBucket[];
  topProjects: ProjectFocusSummary[];
}

import {
  ActiveSessionSnapshot,
  BlockedAppTarget,
  FocusSession,
  PersistedWorkspaceData,
  Settings,
  WorkspaceBackupPayload,
} from '../types/focus';

export const DEFAULT_BLOCKED_DOMAINS = [
  'youtube.com',
  'instagram.com',
  'tiktok.com',
  'reddit.com',
  'facebook.com',
];

export const DEFAULT_BLOCKED_APPS: BlockedAppTarget[] = [
  {
    id: 'app-youtube',
    name: 'YouTube',
    category: 'video',
    desktopProcesses: ['YouTube'],
    iosHint: 'YouTube (Screen Time Picker)',
    androidPackage: 'com.google.android.youtube',
    enabled: true,
  },
  {
    id: 'app-instagram',
    name: 'Instagram',
    category: 'social',
    desktopProcesses: ['Instagram'],
    iosHint: 'Instagram (Screen Time Picker)',
    androidPackage: 'com.instagram.android',
    enabled: true,
  },
  {
    id: 'app-tiktok',
    name: 'TikTok',
    category: 'video',
    desktopProcesses: ['TikTok'],
    iosHint: 'TikTok (Screen Time Picker)',
    androidPackage: 'com.zhiliaoapp.musically',
    enabled: true,
  },
  {
    id: 'app-facebook',
    name: 'Facebook',
    category: 'social',
    desktopProcesses: ['Facebook'],
    iosHint: 'Facebook (Screen Time Picker)',
    androidPackage: 'com.facebook.katana',
    enabled: true,
  },
  {
    id: 'app-reddit',
    name: 'Reddit',
    category: 'social',
    desktopProcesses: ['Reddit'],
    iosHint: 'Reddit (Screen Time Picker)',
    androidPackage: 'com.reddit.frontpage',
    enabled: true,
  },
  {
    id: 'app-discord',
    name: 'Discord',
    category: 'messaging',
    desktopProcesses: ['Discord', 'Discord.exe'],
    iosHint: 'Discord (Screen Time Picker)',
    androidPackage: 'com.discord',
    enabled: false,
  },
  {
    id: 'app-steam',
    name: 'Steam & Games',
    category: 'games',
    desktopProcesses: ['steam', 'steam.exe', 'Steam', 'EpicGamesLauncher'],
    iosHint: 'Games Category (Screen Time)',
    androidPackage: 'com.valvesoftware.android.steam.community',
    enabled: false,
  },
];

export const DEFAULT_COMPANION_URL = 'http://127.0.0.1:47291';

export const DEFAULT_SETTINGS: Settings = {
  defaultDurationMinutes: 50,
  breakDurationMinutes: 10,
  soundEnabled: false,
  ambientSound: 'none',
  volume: 0.4,
  theme: 'dark',
  shieldEnabledByDefault: false,
  blockedDomains: [...DEFAULT_BLOCKED_DOMAINS],
  blockedApps: DEFAULT_BLOCKED_APPS.map((a) => ({ ...a })),
  companionBridgeEnabled: false,
  companionBridgeUrl: DEFAULT_COMPANION_URL,
};

/**
 * StorageAdapter defines a clean persistence boundary so an optional cloud
 * synchronization adapter can be introduced later without rewriting core logic.
 */
export interface StorageAdapter {
  loadAll(): Promise<PersistedWorkspaceData>;
  saveSessions(sessions: FocusSession[]): Promise<void>;
  saveActiveSession(snapshot: ActiveSessionSnapshot | null): Promise<void>;
  saveSettings(settings: Settings): Promise<void>;
  clearAll(): Promise<void>;
}

export const STORAGE_KEYS = {
  VERSION: 'focus_app_version_v1',
  SESSIONS: 'focus_app_sessions_v1',
  ACTIVE: 'focus_app_active_session_v1',
  SETTINGS: 'focus_app_settings_v1',
} as const;

export const CURRENT_SCHEMA_VERSION = 3;

function isValidNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function sanitizeSession(raw: unknown): FocusSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  if (
    typeof item.id !== 'string' ||
    typeof item.focusName !== 'string' ||
    !isValidNumber(item.plannedDurationMs) ||
    !isValidNumber(item.actualFocusedMs) ||
    !isValidNumber(item.startedAt) ||
    !isValidNumber(item.endedAt) ||
    (item.status !== 'completed' && item.status !== 'interrupted')
  ) {
    return null;
  }

  let reflection: FocusSession['reflection'];
  if (item.reflection && typeof item.reflection === 'object') {
    const r = item.reflection as Record<string, unknown>;
    const accomplished =
      typeof r.accomplished === 'string' && r.accomplished.trim()
        ? r.accomplished.trim()
        : undefined;
    const distractedBy =
      typeof r.distractedBy === 'string' && r.distractedBy.trim()
        ? r.distractedBy.trim()
        : undefined;
    if (accomplished || distractedBy) {
      reflection = { accomplished, distractedBy };
    }
  }

  const plannedDurationMs = Math.max(60_000, item.plannedDurationMs);
  const actualFocusedMs = Math.max(
    0,
    Math.min(plannedDurationMs, item.actualFocusedMs)
  );
  const startedAt = item.startedAt;
  const endedAt = Math.max(startedAt, item.endedAt);

  return {
    id: item.id,
    focusName: item.focusName.trim() || 'Deep Work',
    plannedDurationMs,
    actualFocusedMs,
    startedAt,
    endedAt,
    status: item.status,
    tabSwitchesDuringFocus: isValidNumber(item.tabSwitchesDuringFocus)
      ? Math.max(0, Math.floor(item.tabSwitchesDuringFocus))
      : 0,
    reflection,
  };
}

export function sanitizeActiveSnapshot(raw: unknown): ActiveSessionSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  if (
    typeof item.id !== 'string' ||
    (item.mode !== 'focus' && item.mode !== 'break') ||
    typeof item.focusName !== 'string' ||
    !isValidNumber(item.plannedDurationMs) ||
    !isValidNumber(item.startedAt) ||
    !isValidNumber(item.targetEndAt) ||
    (item.pausedAt !== null && item.pausedAt !== undefined && !isValidNumber(item.pausedAt)) ||
    (item.accumulatedPausedMs !== undefined && !isValidNumber(item.accumulatedPausedMs))
  ) {
    return null;
  }

  const pausedAt = item.pausedAt === undefined ? null : (item.pausedAt as number | null);
  const status =
    item.status === 'paused' || pausedAt !== null ? 'paused' : 'running';

  const blockedDomains = Array.isArray(item.blockedDomains)
    ? item.blockedDomains.filter((d): d is string => typeof d === 'string')
    : [];
  const blockedAppNames = Array.isArray(item.blockedAppNames)
    ? item.blockedAppNames.filter((a): a is string => typeof a === 'string')
    : [];

  return {
    id: item.id,
    mode: item.mode,
    status,
    focusName:
      item.focusName.trim() ||
      (item.mode === 'break' ? 'Rest & Reset' : 'Deep Work'),
    plannedDurationMs: Math.max(60_000, item.plannedDurationMs),
    startedAt: item.startedAt,
    targetEndAt: item.targetEndAt,
    pausedAt,
    accumulatedPausedMs: isValidNumber(item.accumulatedPausedMs)
      ? Math.max(0, item.accumulatedPausedMs)
      : 0,
    updatedAt: isValidNumber(item.updatedAt) ? item.updatedAt : item.startedAt,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    shieldActive: Boolean(item.shieldActive),
    blockedDomains,
    blockedAppNames,
    tabSwitchesDuringFocus: isValidNumber(item.tabSwitchesDuringFocus)
      ? Math.max(0, Math.floor(item.tabSwitchesDuringFocus))
      : 0,
  };
}

function sanitizeBlockedApp(raw: unknown): BlockedAppTarget | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  if (typeof item.id !== 'string' || typeof item.name !== 'string') return null;
  const name = item.name.trim();
  if (!name) return null;

  const category =
    item.category === 'video' ||
    item.category === 'social' ||
    item.category === 'games' ||
    item.category === 'messaging' ||
    item.category === 'custom'
      ? item.category
      : 'custom';

  const desktopProcesses = Array.isArray(item.desktopProcesses)
    ? item.desktopProcesses
        .filter((p): p is string => typeof p === 'string')
        .map((p) => p.trim())
        .filter(Boolean)
    : [name];

  return {
    id: item.id,
    name,
    category,
    desktopProcesses: desktopProcesses.length > 0 ? desktopProcesses : [name],
    iosHint:
      typeof item.iosHint === 'string' && item.iosHint.trim()
        ? item.iosHint.trim()
        : `${name} (Screen Time Picker)`,
    androidPackage:
      typeof item.androidPackage === 'string' ? item.androidPackage.trim() : '',
    enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
    isCustom: Boolean(item.isCustom),
  };
}

export function sanitizeSettings(raw: unknown): Settings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SETTINGS,
      blockedDomains: [...DEFAULT_BLOCKED_DOMAINS],
      blockedApps: DEFAULT_BLOCKED_APPS.map((a) => ({ ...a })),
    };
  }
  const item = raw as Record<string, unknown>;

  const defaultDurationMinutes =
    isValidNumber(item.defaultDurationMinutes) &&
    item.defaultDurationMinutes >= 1 &&
    item.defaultDurationMinutes <= 240
      ? Math.round(item.defaultDurationMinutes)
      : DEFAULT_SETTINGS.defaultDurationMinutes;

  const breakDurationMinutes =
    isValidNumber(item.breakDurationMinutes) &&
    item.breakDurationMinutes >= 1 &&
    item.breakDurationMinutes <= 60
      ? Math.round(item.breakDurationMinutes)
      : DEFAULT_SETTINGS.breakDurationMinutes;

  const ambientSound =
    item.ambientSound === 'none' ||
    item.ambientSound === 'rain' ||
    item.ambientSound === 'brown-noise' ||
    item.ambientSound === 'soft-drift'
      ? item.ambientSound
      : DEFAULT_SETTINGS.ambientSound;

  const volume =
    isValidNumber(item.volume) && item.volume >= 0 && item.volume <= 1
      ? item.volume
      : DEFAULT_SETTINGS.volume;

  const theme =
    item.theme === 'dark' || item.theme === 'light'
      ? item.theme
      : DEFAULT_SETTINGS.theme;

  const blockedDomains = Array.isArray(item.blockedDomains)
    ? Array.from(
        new Set(
          item.blockedDomains
            .filter((d): d is string => typeof d === 'string')
            .map((d) => d.trim().toLowerCase())
            .filter(Boolean)
        )
      )
    : [...DEFAULT_BLOCKED_DOMAINS];

  const blockedApps = Array.isArray(item.blockedApps)
    ? item.blockedApps
        .map(sanitizeBlockedApp)
        .filter((a): a is BlockedAppTarget => a !== null)
    : DEFAULT_BLOCKED_APPS.map((a) => ({ ...a }));

  const companionBridgeUrl =
    typeof item.companionBridgeUrl === 'string' &&
    /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(
      item.companionBridgeUrl.trim()
    )
      ? item.companionBridgeUrl.trim()
      : DEFAULT_COMPANION_URL;

  return {
    defaultDurationMinutes,
    breakDurationMinutes,
    soundEnabled:
      typeof item.soundEnabled === 'boolean'
        ? item.soundEnabled
        : DEFAULT_SETTINGS.soundEnabled,
    ambientSound,
    volume,
    theme,
    shieldEnabledByDefault:
      typeof item.shieldEnabledByDefault === 'boolean'
        ? item.shieldEnabledByDefault
        : DEFAULT_SETTINGS.shieldEnabledByDefault,
    blockedDomains,
    blockedApps,
    companionBridgeEnabled:
      typeof item.companionBridgeEnabled === 'boolean'
        ? item.companionBridgeEnabled
        : DEFAULT_SETTINGS.companionBridgeEnabled,
    companionBridgeUrl,
  };
}

/**
 * Pure migration pipeline converting v1/v2 stored payloads safely to v3
 * without losing user sessions, reflections, custom apps, or domains.
 */
export function migrateWorkspacePayload(params: {
  storedVersion: number;
  rawSessions: unknown;
  rawActive: unknown;
  rawSettings: unknown;
}): {
  version: number;
  migratedFromVersion?: number;
  sessions: FocusSession[];
  activeSession: ActiveSessionSnapshot | null;
  settings: Settings;
  recoveredFromCorruption: boolean;
} {
  let recoveredFromCorruption = false;

  let sessions: FocusSession[] = [];
  if (params.rawSessions !== undefined && params.rawSessions !== null) {
    if (Array.isArray(params.rawSessions)) {
      const seenIds = new Set<string>();
      sessions = params.rawSessions
        .map(sanitizeSession)
        .filter((s): s is FocusSession => {
          if (!s || seenIds.has(s.id)) return false;
          seenIds.add(s.id);
          return true;
        })
        .sort((a, b) => b.startedAt - a.startedAt);
    } else {
      recoveredFromCorruption = true;
    }
  }

  let activeSession: ActiveSessionSnapshot | null = null;
  if (params.rawActive !== undefined && params.rawActive !== null) {
    activeSession = sanitizeActiveSnapshot(params.rawActive);
    if (!activeSession) {
      recoveredFromCorruption = true;
    }
  }

  let settings: Settings = {
    ...DEFAULT_SETTINGS,
    blockedDomains: [...DEFAULT_BLOCKED_DOMAINS],
    blockedApps: DEFAULT_BLOCKED_APPS.map((a) => ({ ...a })),
  };
  if (params.rawSettings !== undefined && params.rawSettings !== null) {
    if (typeof params.rawSettings === 'object' && !Array.isArray(params.rawSettings)) {
      settings = sanitizeSettings(params.rawSettings);
      // Migrate v1 settings that lacked blockedApps cleanly without overwriting user domains
      if (params.storedVersion < 2 && settings.blockedApps.length === 0) {
        settings.blockedApps = DEFAULT_BLOCKED_APPS.map((a) => ({ ...a }));
      }
    } else {
      recoveredFromCorruption = true;
    }
  }

  const migratedFromVersion =
    params.storedVersion > 0 && params.storedVersion < CURRENT_SCHEMA_VERSION
      ? params.storedVersion
      : undefined;

  return {
    version: CURRENT_SCHEMA_VERSION,
    migratedFromVersion,
    sessions,
    activeSession,
    settings,
    recoveredFromCorruption,
  };
}

export function exportWorkspaceBackup(
  sessions: FocusSession[],
  settings: Settings
): string {
  const payload: WorkspaceBackupPayload = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    sessions,
    settings,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseWorkspaceBackup(rawJson: string): {
  sessions: FocusSession[];
  settings: Settings;
} | null {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    if (!Array.isArray(parsed.sessions)) return null;
    const migrated = migrateWorkspacePayload({
      storedVersion:
        typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 1,
      rawSessions: parsed.sessions,
      rawActive: null,
      rawSettings: parsed.settings ?? null,
    });
    return {
      sessions: migrated.sessions,
      settings: migrated.settings,
    };
  } catch {
    return null;
  }
}

export class LocalStorageAdapter implements StorageAdapter {
  private memoryFallback = new Map<string, string>();

  private isStorageWritable(): boolean {
    try {
      const testKey = '__focus_storage_probe__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      return true;
    } catch {
      return false;
    }
  }

  private safeGet(key: string): string | null {
    try {
      return window.localStorage.getItem(key) ?? this.memoryFallback.get(key) ?? null;
    } catch {
      return this.memoryFallback.get(key) ?? null;
    }
  }

  private safeSet(key: string, value: string): void {
    this.memoryFallback.set(key, value);
    try {
      window.localStorage.setItem(key, value);
    } catch (error) {
      throw new Error(
        error instanceof Error
          ? `Unable to persist data locally: ${error.message}`
          : 'Unable to persist data to browser storage.'
      );
    }
  }

  private safeRemove(key: string): void {
    this.memoryFallback.delete(key);
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore removal error if storage is unavailable
    }
  }

  async loadAll(): Promise<PersistedWorkspaceData> {
    let parseError = false;
    const storageAvailable = this.isStorageWritable();

    const rawVersionStr = this.safeGet(STORAGE_KEYS.VERSION);
    const parsedVersion = rawVersionStr ? Number.parseInt(rawVersionStr, 10) : 1;
    const storedVersion = Number.isFinite(parsedVersion) ? parsedVersion : 1;

    let rawSessions: unknown = null;
    const rawSessionsStr = this.safeGet(STORAGE_KEYS.SESSIONS);
    if (rawSessionsStr) {
      try {
        rawSessions = JSON.parse(rawSessionsStr);
      } catch {
        parseError = true;
      }
    }

    let rawActive: unknown = null;
    const rawActiveStr = this.safeGet(STORAGE_KEYS.ACTIVE);
    if (rawActiveStr) {
      try {
        rawActive = JSON.parse(rawActiveStr);
      } catch {
        parseError = true;
        this.safeRemove(STORAGE_KEYS.ACTIVE);
      }
    }

    let rawSettings: unknown = null;
    const rawSettingsStr = this.safeGet(STORAGE_KEYS.SETTINGS);
    if (rawSettingsStr) {
      try {
        rawSettings = JSON.parse(rawSettingsStr);
      } catch {
        parseError = true;
      }
    }

    const migrated = migrateWorkspacePayload({
      storedVersion,
      rawSessions,
      rawActive,
      rawSettings,
    });

    if (rawActiveStr && !migrated.activeSession) {
      this.safeRemove(STORAGE_KEYS.ACTIVE);
    }

    if (storageAvailable && storedVersion < CURRENT_SCHEMA_VERSION) {
      try {
        if (migrated.activeSession) {
          window.localStorage.setItem(
            STORAGE_KEYS.ACTIVE,
            JSON.stringify(migrated.activeSession)
          );
        }
        window.localStorage.setItem(
          STORAGE_KEYS.SETTINGS,
          JSON.stringify(migrated.settings)
        );
        window.localStorage.setItem(
          STORAGE_KEYS.VERSION,
          String(CURRENT_SCHEMA_VERSION)
        );
      } catch {
        // Non-fatal
      }
    } else if (storageAvailable) {
      try {
        window.localStorage.setItem(
          STORAGE_KEYS.VERSION,
          String(CURRENT_SCHEMA_VERSION)
        );
      } catch {
        // Non-fatal
      }
    }

    return {
      version: migrated.version,
      migratedFromVersion: migrated.migratedFromVersion,
      sessions: migrated.sessions,
      activeSession: migrated.activeSession,
      settings: migrated.settings,
      recoveredFromCorruption: parseError || migrated.recoveredFromCorruption,
      storageUnavailable: !storageAvailable,
    };
  }

  async saveSessions(sessions: FocusSession[]): Promise<void> {
    this.safeSet(STORAGE_KEYS.SESSIONS, JSON.stringify(sessions));
  }

  async saveActiveSession(snapshot: ActiveSessionSnapshot | null): Promise<void> {
    if (!snapshot) {
      this.safeRemove(STORAGE_KEYS.ACTIVE);
      return;
    }
    this.safeSet(STORAGE_KEYS.ACTIVE, JSON.stringify(snapshot));
  }

  async saveSettings(settings: Settings): Promise<void> {
    this.safeSet(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  }

  async clearAll(): Promise<void> {
    this.safeRemove(STORAGE_KEYS.SESSIONS);
    this.safeRemove(STORAGE_KEYS.ACTIVE);
    this.safeRemove(STORAGE_KEYS.SETTINGS);
  }
}

export const defaultStorageAdapter: StorageAdapter = new LocalStorageAdapter();

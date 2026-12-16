import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  StorageAdapter,
  defaultStorageAdapter,
  exportWorkspaceBackup,
  parseWorkspaceBackup,
  sanitizeActiveSnapshot,
  sanitizeSession,
  sanitizeSettings,
} from '../storage/storageAdapter';
import {
  ActiveSessionSnapshot,
  AmbientSoundType,
  AppPhase,
  AppView,
  BlockingEnforcementLevel,
  CompanionHealthResponse,
  DerivedStatistics,
  FocusSession,
  PlatformKind,
  Reflection,
  Settings,
} from '../types/focus';
import {
  activateCompanionShield,
  deactivateCompanionShield,
  deriveBlockingEnforcementLevel,
  detectPlatformKind,
  pauseCompanionShield,
  probeCompanionBridge,
  resumeCompanionShield,
} from '../utils/companionBridge';
import { soundEngine } from '../utils/soundEngine';
import { deriveStatistics, getRecentFocusNames } from '../utils/stats';
import {
  computeRemainingMs,
  createActiveSnapshot,
  finalizeSnapshotToSession,
  formatCountdown,
  pauseSnapshot,
  restartSnapshot,
  resumeSnapshot,
} from '../utils/timerEngine';

export interface ToastNotice {
  id: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'neutral' | 'warning' | 'error';
}

type SyncChannelMessage =
  | { type: 'active-updated'; snapshot: ActiveSessionSnapshot | null }
  | { type: 'sessions-updated'; sessions: FocusSession[] }
  | { type: 'settings-updated'; settings: Settings };

const SYNC_CHANNEL_NAME = 'focus-session-sync';

export function useFocusApp(adapter: StorageAdapter = defaultStorageAdapter) {
  const [isLoading, setIsLoading] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [phase, setPhase] = useState<AppPhase>('READY');
  const [activeView, setActiveView] = useState<AppView>('focus');

  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [activeSnapshot, setActiveSnapshot] =
    useState<ActiveSessionSnapshot | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);

  // Ready form state
  const [focusNameInput, setFocusNameInput] = useState('');
  const [selectedDurationMinutes, setSelectedDurationMinutes] = useState<number>(
    DEFAULT_SETTINGS.defaultDurationMinutes
  );
  const [shieldToggleForNext, setShieldToggleForNext] = useState<boolean>(
    DEFAULT_SETTINGS.shieldEnabledByDefault
  );

  // Companion bridge & platform capability state
  const [platformKind] = useState<PlatformKind>(() => detectPlatformKind());
  const [companionHealth, setCompanionHealth] =
    useState<CompanionHealthResponse | null>(null);
  const [isProbingCompanion, setIsProbingCompanion] = useState(false);

  // Completion state
  const [lastCompletedSession, setLastCompletedSession] =
    useState<FocusSession | null>(null);

  // Focus mode interactive prompts
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showTabReturnBanner, setShowTabReturnBanner] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const toastSeqRef = useRef<number>(0);
  const activeSnapshotRef = useRef<ActiveSessionSnapshot | null>(null);
  activeSnapshotRef.current = activeSnapshot;

  const sessionsRef = useRef<FocusSession[]>([]);
  sessionsRef.current = sessions;

  const settingsRef = useRef<Settings>(settings);
  settingsRef.current = settings;

  const completingIdRef = useRef<string | null>(null);
  const startingRef = useRef<boolean>(false);
  const monotonicNowRef = useRef<number>(0);
  const companionWasConnectedRef = useRef<boolean>(false);
  const syncChannelRef = useRef<BroadcastChannel | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const broadcastSync = useCallback((msg: SyncChannelMessage) => {
    try {
      syncChannelRef.current?.postMessage(msg);
    } catch {
      // BroadcastChannel closed or unsupported
    }
  }, []);

  const showToast = useCallback(
    (notice: Omit<ToastNotice, 'id'>, durationMs = 4500) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastSeqRef.current += 1;
      const id = `${Date.now()}_${toastSeqRef.current}`;
      setToast({ ...notice, id });
      toastTimerRef.current = window.setTimeout(() => {
        toastTimerRef.current = null;
        setToast((prev) => (prev?.id === id ? null : prev));
      }, durationMs);
    },
    []
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  const refreshCompanionStatus = useCallback(async (forceProbe = false) => {
    const currentSettings = settingsRef.current;
    if (
      (!forceProbe && !currentSettings.companionBridgeEnabled) ||
      platformKind !== 'desktop'
    ) {
      setCompanionHealth(null);
      return null;
    }
    setIsProbingCompanion(true);
    try {
      const result = await probeCompanionBridge(
        currentSettings.companionBridgeUrl
      );
      companionWasConnectedRef.current = Boolean(result?.ok);
      setCompanionHealth(result);
      if (result?.ok && !currentSettings.companionBridgeEnabled) {
        const nextSettings: Settings = {
          ...currentSettings,
          companionBridgeEnabled: true,
        };
        settingsRef.current = nextSettings;
        setSettings(nextSettings);
        void adapter.saveSettings(nextSettings).catch(() => {});
      }
      return result;
    } finally {
      setIsProbingCompanion(false);
    }
  }, [adapter, platformKind]);

  // Sync theme class & theme-color meta tag using Deep Graphite / Light Porcelain
  useEffect(() => {
    const root = document.documentElement;
    const isDark = settings.theme === 'dark';
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#17191F' : '#F4F5F7');
    }
  }, [settings.theme]);

  // Helper to activate companion shield when desktop bridge is enabled
  const syncActivateCompanion = useCallback(
    async (snapshot: ActiveSessionSnapshot) => {
      const currentSettings = settingsRef.current;
      if (
        !snapshot.shieldActive ||
        !currentSettings.companionBridgeEnabled ||
        platformKind !== 'desktop'
      ) {
        return;
      }

      const enabledApps = currentSettings.blockedApps.filter((a) => a.enabled);
      const desktopProcesses = enabledApps.flatMap((a) => a.desktopProcesses);
      const { health, error } = await activateCompanionShield({
        baseUrl: currentSettings.companionBridgeUrl,
        sessionId: snapshot.id,
        focusName: snapshot.focusName,
        targetEndAt: snapshot.targetEndAt,
        domains: snapshot.blockedDomains,
        appNames: snapshot.blockedAppNames,
        desktopProcesses,
      });

      if (health?.ok) {
        companionWasConnectedRef.current = true;
        setCompanionHealth(health);
        if (health.hostsApplied === false && snapshot.blockedDomains.length > 0) {
          showToast(
            {
              message:
                'Companion active for apps, but /etc/hosts lacked write permission. Use the Chromium extension for site blocking.',
              tone: 'warning',
            },
            5500
          );
        }
      } else {
        setCompanionHealth(null);
        if (companionWasConnectedRef.current || error?.includes('HTTP')) {
          companionWasConnectedRef.current = false;
          showToast(
            {
              message:
                error || 'Desktop Companion disconnected during activation.',
              tone: 'warning',
            },
            5000
          );
        }
      }
    },
    [platformKind, showToast]
  );

  const syncPauseCompanion = useCallback(async () => {
    const currentSettings = settingsRef.current;
    if (!currentSettings.companionBridgeEnabled || platformKind !== 'desktop') {
      return;
    }
    const { health } = await pauseCompanionShield(currentSettings.companionBridgeUrl);
    if (health?.ok) {
      setCompanionHealth(health);
    } else {
      setCompanionHealth((prev) =>
        prev ? { ...prev, paused: true } : null
      );
    }
  }, [platformKind]);

  const syncResumeCompanion = useCallback(
    async (snapshot: ActiveSessionSnapshot) => {
      const currentSettings = settingsRef.current;
      if (
        !snapshot.shieldActive ||
        !currentSettings.companionBridgeEnabled ||
        platformKind !== 'desktop'
      ) {
        return;
      }
      const { health } = await resumeCompanionShield(
        currentSettings.companionBridgeUrl,
        snapshot.targetEndAt
      );
      if (health?.ok) {
        setCompanionHealth(health);
      } else {
        // Fallback to full activate if companion restarted while paused
        await syncActivateCompanion(snapshot);
      }
    },
    [platformKind, syncActivateCompanion]
  );

  // Helper to deactivate companion shield cleanly when session ends
  const syncDeactivateCompanion = useCallback(async () => {
    const currentSettings = settingsRef.current;
    if (!currentSettings.companionBridgeEnabled || platformKind !== 'desktop') {
      return;
    }
    const result = await deactivateCompanionShield(
      currentSettings.companionBridgeUrl
    );
    if (!result.ok && companionWasConnectedRef.current) {
      showToast(
        {
          message:
            result.error ||
            'Could not verify Desktop Companion shield cleanup.',
          tone: 'warning',
        },
        5000
      );
    }
    setCompanionHealth((prev) =>
      prev
        ? {
            ...prev,
            active: false,
            paused: false,
            targetEndAt: null,
            hostsApplied: false,
            hostsError: result.error ?? null,
          }
        : null
    );
  }, [platformKind, showToast]);

  // Complete session safely with deduplication & persistence verification
  const completeActiveSession = useCallback(
    async (snapshot: ActiveSessionSnapshot, completedNaturally: boolean) => {
      if (completingIdRef.current === snapshot.id) return;
      completingIdRef.current = snapshot.id;

      soundEngine.stopAmbient();
      if (completedNaturally && settingsRef.current.soundEnabled) {
        soundEngine.playCompletionChime(settingsRef.current.volume);
      }
      setShowExitConfirm(false);
      setShowTabReturnBanner(false);

      if (snapshot.shieldActive) {
        void syncDeactivateCompanion();
      }

      try {
        await adapter.saveActiveSession(null);
        broadcastSync({ type: 'active-updated', snapshot: null });
      } catch (err) {
        setStorageError(
          err instanceof Error ? err.message : 'Could not update local storage.'
        );
      }

      activeSnapshotRef.current = null;
      setActiveSnapshot(null);
      setRemainingMs(0);

      if (snapshot.mode === 'break') {
        setPhase('READY');
        setActiveView('focus');
        showToast({
          message: completedNaturally
            ? 'Break complete. Ready for another session.'
            : 'Break ended.',
        });
        completingIdRef.current = null;
        return;
      }

      const finalized = finalizeSnapshotToSession(
        snapshot,
        completedNaturally ? 'completed' : 'interrupted',
        Date.now(),
        monotonicNowRef.current || undefined
      );

      const existing = sessionsRef.current.filter((s) => s.id !== finalized.id);
      const nextSessions = [finalized, ...existing];

      sessionsRef.current = nextSessions;
      setSessions(nextSessions);
      try {
        await adapter.saveSessions(nextSessions);
        broadcastSync({ type: 'sessions-updated', sessions: nextSessions });
      } catch (err) {
        setStorageError(
          err instanceof Error
            ? err.message
            : 'Failed to save session to local storage.'
        );
      }

      setLastCompletedSession(finalized);
      setPhase('COMPLETE');
      setActiveView('focus');
      completingIdRef.current = null;
    },
    [adapter, broadcastSync, showToast, syncDeactivateCompanion]
  );

  // Initial hydration & browser/PWA close/refresh recovery
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      try {
        const data = await adapter.loadAll();
        if (cancelled) return;

        sessionsRef.current = data.sessions;
        setSessions(data.sessions);
        settingsRef.current = data.settings;
        setSettings(data.settings);
        setSelectedDurationMinutes(data.settings.defaultDurationMinutes);
        setShieldToggleForNext(data.settings.shieldEnabledByDefault);

        if (data.storageUnavailable) {
          setStorageError(
            'Browser storage is restricted. Sessions will remain active during this tab session only.'
          );
        } else if (data.recoveredFromCorruption) {
          showToast({
            message: 'Some corrupted local data was safely reset.',
            tone: 'warning',
          });
        }

        if (data.activeSession) {
          const now = Date.now();
          monotonicNowRef.current = now;
          const remaining = computeRemainingMs(data.activeSession, now);

          if (data.activeSession.pausedAt === null && remaining <= 0) {
            await completeActiveSession(data.activeSession, true);
          } else {
            activeSnapshotRef.current = data.activeSession;
            setActiveSnapshot(data.activeSession);
            setRemainingMs(remaining);
            setPhase('FOCUSING');
            setActiveView('focus');
            if (data.activeSession.mode === 'focus') {
              setFocusNameInput(data.activeSession.focusName);
              if (
                data.activeSession.shieldActive &&
                data.activeSession.pausedAt === null
              ) {
                void syncActivateCompanion(data.activeSession);
              }
            }
          }
        } else {
          void refreshCompanionStatus();
        }
      } catch (err) {
        if (!cancelled) {
          setStorageError(
            err instanceof Error
              ? err.message
              : 'Unable to load saved sessions from browser storage.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [
    adapter,
    completeActiveSession,
    refreshCompanionStatus,
    showToast,
    syncActivateCompanion,
  ]);

  // Cross-tab synchronization via BroadcastChannel + storage event
  useEffect(() => {
    const applyIncomingSnapshot = (snap: ActiveSessionSnapshot | null) => {
      if (!snap) {
        if (activeSnapshotRef.current) {
          soundEngine.stopAmbient();
          activeSnapshotRef.current = null;
          setActiveSnapshot(null);
          setRemainingMs(0);
          setPhase('READY');
        }
        return;
      }
      const now = Date.now();
      monotonicNowRef.current = Math.max(monotonicNowRef.current, now);
      activeSnapshotRef.current = snap;
      setActiveSnapshot(snap);
      setRemainingMs(computeRemainingMs(snap, now, monotonicNowRef.current));
      setPhase('FOCUSING');
    };

    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      syncChannelRef.current = channel;
      channel.onmessage = (event: MessageEvent<SyncChannelMessage>) => {
        const msg = event.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'active-updated') {
          const sanitized = msg.snapshot ? sanitizeActiveSnapshot(msg.snapshot) : null;
          applyIncomingSnapshot(sanitized);
        } else if (msg.type === 'sessions-updated' && Array.isArray(msg.sessions)) {
          const valid = msg.sessions
            .map(sanitizeSession)
            .filter((s): s is FocusSession => s !== null);
          sessionsRef.current = valid;
          setSessions(valid);
        } else if (msg.type === 'settings-updated' && msg.settings) {
          const next = sanitizeSettings(msg.settings);
          settingsRef.current = next;
          setSettings(next);
        }
      };
    }

    const handleStorage = (event: StorageEvent) => {
      if (!event.key) return;
      if (event.key === STORAGE_KEYS.SESSIONS && event.newValue) {
        try {
          const parsed = JSON.parse(event.newValue);
          if (Array.isArray(parsed)) {
            const valid = parsed
              .map(sanitizeSession)
              .filter((s): s is FocusSession => s !== null);
            sessionsRef.current = valid;
            setSessions(valid);
          }
        } catch {
          // Ignore malformed write
        }
      } else if (event.key === STORAGE_KEYS.SETTINGS && event.newValue) {
        try {
          const next = sanitizeSettings(JSON.parse(event.newValue));
          settingsRef.current = next;
          setSettings(next);
        } catch {
          // Ignore malformed write
        }
      } else if (event.key === STORAGE_KEYS.ACTIVE) {
        if (!event.newValue) {
          applyIncomingSnapshot(null);
        } else {
          try {
            const snap = sanitizeActiveSnapshot(JSON.parse(event.newValue));
            if (snap) applyIncomingSnapshot(snap);
          } catch {
            // Ignore malformed write
          }
        }
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
      syncChannelRef.current?.close();
      syncChannelRef.current = null;
    };
  }, []);

  // Screen Wake Lock during active running Focus session (cleanly released on pause/exit/hide)
  useEffect(() => {
    const isRunningFocus =
      phase === 'FOCUSING' &&
      activeSnapshot !== null &&
      activeSnapshot.pausedAt === null;

    const releaseWakeLock = async () => {
      if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {
          // Ignore already-released lock
        }
        wakeLockRef.current = null;
      }
    };

    const requestWakeLock = async () => {
      if (
        !isRunningFocus ||
        typeof document === 'undefined' ||
        document.visibilityState !== 'visible' ||
        typeof navigator === 'undefined' ||
        !('wakeLock' in navigator)
      ) {
        return;
      }
      try {
        if (!wakeLockRef.current) {
          wakeLockRef.current = await navigator.wakeLock.request('screen');
          wakeLockRef.current.addEventListener('release', () => {
            wakeLockRef.current = null;
          });
        }
      } catch {
        // Wake lock unsupported or denied by battery saver
      }
    };

    if (isRunningFocus) {
      void requestWakeLock();
    } else {
      void releaseWakeLock();
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && isRunningFocus) {
        void requestWakeLock();
      } else if (document.visibilityState === 'hidden') {
        void releaseWakeLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      void releaseWakeLock();
    };
  }, [phase, activeSnapshot]);

  // Ambient sound synchronization (strictly opt-in; silent by default)
  useEffect(() => {
    const isRunningFocus =
      phase === 'FOCUSING' &&
      activeSnapshot !== null &&
      activeSnapshot.pausedAt === null;

    if (
      isRunningFocus &&
      settings.soundEnabled &&
      settings.ambientSound !== 'none'
    ) {
      soundEngine.startAmbient(settings.ambientSound, settings.volume);
    } else {
      soundEngine.stopAmbient();
    }
  }, [
    phase,
    activeSnapshot,
    settings.soundEnabled,
    settings.ambientSound,
    settings.volume,
  ]);

  useEffect(() => {
    return () => {
      soundEngine.stopAmbient();
    };
  }, []);

  // Timestamp-driven tick loop + visibility/sleep recovery (strictly notification-free)
  useEffect(() => {
    if (phase !== 'FOCUSING' || !activeSnapshot) {
      return;
    }

    const syncTick = () => {
      const snap = activeSnapshotRef.current;
      if (!snap || completingIdRef.current === snap.id) return;

      const now = Date.now();
      monotonicNowRef.current = Math.max(monotonicNowRef.current, now);

      const remaining = computeRemainingMs(snap, now, monotonicNowRef.current);
      setRemainingMs(remaining);

      if (snap.pausedAt === null && remaining <= 0) {
        void completeActiveSession(snap, true);
      }
    };

    syncTick();
    const intervalId =
      activeSnapshot.pausedAt === null
        ? window.setInterval(syncTick, 250)
        : null;

    const handleVisibilityOrFocus = () => {
      const snap = activeSnapshotRef.current;
      if (!snap) return;

      if (
        document.visibilityState === 'hidden' &&
        snap.mode === 'focus' &&
        snap.shieldActive &&
        snap.pausedAt === null
      ) {
        const updated: ActiveSessionSnapshot = {
          ...snap,
          updatedAt: Date.now(),
          tabSwitchesDuringFocus: snap.tabSwitchesDuringFocus + 1,
        };
        activeSnapshotRef.current = updated;
        setActiveSnapshot(updated);
        void adapter.saveActiveSession(updated).catch(() => {});
      } else if (document.visibilityState === 'visible') {
        if (
          snap.mode === 'focus' &&
          snap.shieldActive &&
          snap.tabSwitchesDuringFocus > 0 &&
          snap.pausedAt === null
        ) {
          setShowTabReturnBanner(true);
        }
        syncTick();
      }
    };

    const handlePageHide = () => {
      const snap = activeSnapshotRef.current;
      if (snap) {
        void adapter.saveActiveSession(snap).catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', syncTick);
    window.addEventListener('pageshow', syncTick);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', syncTick);
      window.removeEventListener('pageshow', syncTick);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [
    phase,
    activeSnapshot?.id,
    activeSnapshot?.pausedAt,
    adapter,
    completeActiveSession,
  ]);

  // Browser close protection during active session
  useEffect(() => {
    if (phase !== 'FOCUSING' || !activeSnapshot) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [phase, activeSnapshot]);

  // Synchronized document title
  useEffect(() => {
    if (phase === 'FOCUSING' && activeSnapshot) {
      const prefix =
        activeSnapshot.pausedAt !== null
          ? 'Paused'
          : formatCountdown(remainingMs);
      document.title = `${prefix} · ${activeSnapshot.focusName} — FOCUS`;
    } else if (phase === 'COMPLETE') {
      document.title = 'Session Complete — FOCUS';
    } else {
      document.title = 'FOCUS — Deep Work Session Timer';
    }
  }, [phase, activeSnapshot, remainingMs]);

  // Actions
  const startFocusSession = useCallback(
    async (overrideName?: string, overrideMinutes?: number) => {
      if (activeSnapshotRef.current || startingRef.current) return;
      startingRef.current = true;

      try {
        const focusName =
          (overrideName ?? focusNameInput).trim() || 'Deep Work';
        const rawMinutes = overrideMinutes ?? selectedDurationMinutes;
        const durationMinutes = Math.max(
          1,
          Math.min(240, Math.round(rawMinutes))
        );
        const now = Date.now();
        monotonicNowRef.current = now;

        const currentSettings = settingsRef.current;
        const enabledApps = currentSettings.blockedApps
          .filter((a) => a.enabled)
          .map((a) => a.name);

        const snapshot = createActiveSnapshot({
          focusName,
          durationMinutes,
          mode: 'focus',
          shieldEnabled: shieldToggleForNext,
          blockedDomains: currentSettings.blockedDomains,
          blockedAppNames: enabledApps,
          now,
        });

        activeSnapshotRef.current = snapshot;
        setFocusNameInput(focusName);
        setSelectedDurationMinutes(durationMinutes);
        setActiveSnapshot(snapshot);
        setRemainingMs(snapshot.plannedDurationMs);
        setPhase('FOCUSING');
        setActiveView('focus');
        setShowExitConfirm(false);
        setShowTabReturnBanner(false);

        try {
          await adapter.saveActiveSession(snapshot);
          broadcastSync({ type: 'active-updated', snapshot });
        } catch (err) {
          setStorageError(
            err instanceof Error
              ? err.message
              : 'Unable to persist active session.'
          );
        }

        if (snapshot.shieldActive) {
          void syncActivateCompanion(snapshot);
        }
      } finally {
        startingRef.current = false;
      }
    },
    [
      adapter,
      broadcastSync,
      focusNameInput,
      selectedDurationMinutes,
      shieldToggleForNext,
      syncActivateCompanion,
    ]
  );

  const startBreakSession = useCallback(async () => {
    if (activeSnapshotRef.current || startingRef.current) return;
    startingRef.current = true;

    try {
      const breakMinutes = settingsRef.current.breakDurationMinutes;
      const now = Date.now();
      monotonicNowRef.current = now;

      const snapshot = createActiveSnapshot({
        focusName: 'Rest & Reset',
        durationMinutes: breakMinutes,
        mode: 'break',
        shieldEnabled: false,
        now,
      });

      activeSnapshotRef.current = snapshot;
      setActiveSnapshot(snapshot);
      setRemainingMs(snapshot.plannedDurationMs);
      setPhase('FOCUSING');
      setActiveView('focus');
      setShowExitConfirm(false);
      setShowTabReturnBanner(false);

      try {
        await adapter.saveActiveSession(snapshot);
        broadcastSync({ type: 'active-updated', snapshot });
      } catch (err) {
        setStorageError(
          err instanceof Error
            ? err.message
            : 'Unable to persist break timer.'
        );
      }
    } finally {
      startingRef.current = false;
    }
  }, [adapter, broadcastSync]);

  const togglePauseResume = useCallback(async () => {
    const snap = activeSnapshotRef.current;
    if (!snap) return;

    const now = Date.now();
    monotonicNowRef.current = Math.max(monotonicNowRef.current, now);
    const updated =
      snap.pausedAt === null
        ? pauseSnapshot(snap, now, monotonicNowRef.current)
        : resumeSnapshot(snap, now);

    if (snap.pausedAt !== null) {
      monotonicNowRef.current = now;
    }

    activeSnapshotRef.current = updated;
    setActiveSnapshot(updated);
    setRemainingMs(computeRemainingMs(updated, now, monotonicNowRef.current));

    if (updated.shieldActive) {
      if (updated.pausedAt !== null) {
        void syncPauseCompanion();
      } else {
        void syncResumeCompanion(updated);
      }
    }

    try {
      await adapter.saveActiveSession(updated);
      broadcastSync({ type: 'active-updated', snapshot: updated });
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Unable to save timer state.'
      );
    }
  }, [adapter, broadcastSync, syncPauseCompanion, syncResumeCompanion]);

  const restartActiveSession = useCallback(async () => {
    const snap = activeSnapshotRef.current;
    if (!snap) return;

    const now = Date.now();
    monotonicNowRef.current = now;
    const restarted = restartSnapshot(snap, now);

    activeSnapshotRef.current = restarted;
    setActiveSnapshot(restarted);
    setRemainingMs(restarted.plannedDurationMs);
    setShowExitConfirm(false);
    setShowTabReturnBanner(false);
    if (restarted.shieldActive) {
      void syncActivateCompanion(restarted);
    }
    showToast({ message: 'Session restarted.' }, 2500);

    try {
      await adapter.saveActiveSession(restarted);
      broadcastSync({ type: 'active-updated', snapshot: restarted });
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Unable to restart session.'
      );
    }
  }, [adapter, broadcastSync, showToast, syncActivateCompanion]);

  const stopActiveSession = useCallback(
    async (discardShortSession = false) => {
      const snap = activeSnapshotRef.current;
      if (!snap) return;

      if (discardShortSession || snap.mode === 'break') {
        soundEngine.stopAmbient();
        if (snap.shieldActive) {
          void syncDeactivateCompanion();
        }
        setShowExitConfirm(false);
        setShowTabReturnBanner(false);
        activeSnapshotRef.current = null;
        setActiveSnapshot(null);
        setRemainingMs(0);
        setPhase('READY');
        setActiveView('focus');
        try {
          await adapter.saveActiveSession(null);
          broadcastSync({ type: 'active-updated', snapshot: null });
        } catch (err) {
          setStorageError(
            err instanceof Error ? err.message : 'Unable to clear session.'
          );
        }
        return;
      }

      await completeActiveSession(snap, false);
    },
    [adapter, broadcastSync, completeActiveSession, syncDeactivateCompanion]
  );

  const updateSessionReflection = useCallback(
    async (sessionId: string, reflection: Reflection) => {
      const cleanAccomplished = reflection.accomplished?.trim() || undefined;
      const cleanDistracted = reflection.distractedBy?.trim() || undefined;
      const nextReflection =
        cleanAccomplished || cleanDistracted
          ? { accomplished: cleanAccomplished, distractedBy: cleanDistracted }
          : undefined;

      const nextSessions = sessionsRef.current.map((s) =>
        s.id === sessionId ? { ...s, reflection: nextReflection } : s
      );

      sessionsRef.current = nextSessions;
      setSessions(nextSessions);
      setLastCompletedSession((prev) =>
        prev && prev.id === sessionId
          ? { ...prev, reflection: nextReflection }
          : prev
      );

      try {
        await adapter.saveSessions(nextSessions);
        broadcastSync({ type: 'sessions-updated', sessions: nextSessions });
      } catch (err) {
        setStorageError(
          err instanceof Error
            ? err.message
            : 'Unable to save session reflection.'
        );
      }
    },
    [adapter, broadcastSync]
  );

  const finishCompletionScreen = useCallback(() => {
    setLastCompletedSession(null);
    setPhase('READY');
    setActiveView('focus');
  }, []);

  const startAnotherFromComplete = useCallback(() => {
    const targetName =
      lastCompletedSession?.focusName || focusNameInput || 'Deep Work';
    setLastCompletedSession(null);
    void startFocusSession(targetName, selectedDurationMinutes);
  }, [
    focusNameInput,
    lastCompletedSession,
    selectedDurationMinutes,
    startFocusSession,
  ]);

  const deleteSessionRecord = useCallback(
    async (sessionId: string) => {
      const current = sessionsRef.current;
      const targetIndex = current.findIndex((s) => s.id === sessionId);
      if (targetIndex === -1) return;
      const deletedRecord = current[targetIndex];
      const next = current.filter((s) => s.id !== sessionId);

      sessionsRef.current = next;
      setSessions(next);
      showToast({
        message: `Removed "${deletedRecord.focusName}" from history.`,
        actionLabel: 'Undo',
        onAction: () => {
          const latest = sessionsRef.current;
          if (latest.some((item) => item.id === deletedRecord.id)) {
            dismissToast();
            return;
          }
          const restored = [...latest];
          restored.splice(
            Math.min(targetIndex, restored.length),
            0,
            deletedRecord
          );
          sessionsRef.current = restored;
          setSessions(restored);
          dismissToast();
          void adapter
            .saveSessions(restored)
            .then(() => {
              broadcastSync({ type: 'sessions-updated', sessions: restored });
            })
            .catch((err) => {
              setStorageError(
                err instanceof Error
                  ? err.message
                  : 'Unable to restore deleted session.'
              );
            });
        },
      });

      try {
        await adapter.saveSessions(next);
        broadcastSync({ type: 'sessions-updated', sessions: next });
      } catch (err) {
        setStorageError(
          err instanceof Error
            ? err.message
            : 'Unable to delete session record.'
        );
      }
    },
    [adapter, broadcastSync, dismissToast, showToast]
  );

  const updateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      const next: Settings = { ...settingsRef.current, ...patch };
      settingsRef.current = next;
      setSettings(next);

      if (patch.defaultDurationMinutes !== undefined && phase === 'READY') {
        setSelectedDurationMinutes(patch.defaultDurationMinutes);
      }
      if (patch.shieldEnabledByDefault !== undefined && phase === 'READY') {
        setShieldToggleForNext(patch.shieldEnabledByDefault);
      }

      try {
        await adapter.saveSettings(next);
        broadcastSync({ type: 'settings-updated', settings: next });
      } catch (err) {
        setStorageError(
          err instanceof Error ? err.message : 'Unable to save settings.'
        );
      }
    },
    [adapter, broadcastSync, phase]
  );

  const setAmbientQuick = useCallback(
    (ambientSound: AmbientSoundType) => {
      void updateSettings({
        ambientSound,
        soundEnabled: ambientSound !== 'none',
      });
    },
    [updateSettings]
  );

  const getBackupJson = useCallback(() => {
    return exportWorkspaceBackup(sessionsRef.current, settingsRef.current);
  }, []);

  const restoreBackupJson = useCallback(
    async (rawJson: string): Promise<{ ok: boolean; error?: string }> => {
      const parsed = parseWorkspaceBackup(rawJson);
      if (!parsed) {
        return { ok: false, error: 'Invalid FOCUS backup file.' };
      }
      const existingIds = new Set(sessionsRef.current.map((s) => s.id));
      const merged = [
        ...sessionsRef.current,
        ...parsed.sessions.filter((s) => !existingIds.has(s.id)),
      ].sort((a, b) => b.startedAt - a.startedAt);

      try {
        await adapter.saveSessions(merged);
        await adapter.saveSettings(parsed.settings);
        sessionsRef.current = merged;
        settingsRef.current = parsed.settings;
        setSessions(merged);
        setSettings(parsed.settings);
        broadcastSync({ type: 'sessions-updated', sessions: merged });
        broadcastSync({ type: 'settings-updated', settings: parsed.settings });
        showToast({
          message: `Restored ${parsed.sessions.length} sessions cleanly.`,
        });
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Could not write restored backup locally.',
        };
      }
    },
    [adapter, broadcastSync, showToast]
  );

  const resetAllData = useCallback(async () => {
    soundEngine.stopAmbient();
    void syncDeactivateCompanion();
    try {
      await adapter.clearAll();
      sessionsRef.current = [];
      setSessions([]);
      activeSnapshotRef.current = null;
      setActiveSnapshot(null);
      setLastCompletedSession(null);
      settingsRef.current = { ...DEFAULT_SETTINGS };
      setSettings({ ...DEFAULT_SETTINGS });
      setSelectedDurationMinutes(DEFAULT_SETTINGS.defaultDurationMinutes);
      setShieldToggleForNext(DEFAULT_SETTINGS.shieldEnabledByDefault);
      setFocusNameInput('');
      setPhase('READY');
      setActiveView('focus');
      broadcastSync({ type: 'active-updated', snapshot: null });
      broadcastSync({ type: 'sessions-updated', sessions: [] });
      broadcastSync({ type: 'settings-updated', settings: DEFAULT_SETTINGS });
      showToast({ message: 'All local data has been cleared.' });
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Unable to clear local data.'
      );
    }
  }, [adapter, broadcastSync, showToast, syncDeactivateCompanion]);

  // Global keyboard shortcuts: Space, Esc, R, N
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const isEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);
      const isInteractiveControl =
        target instanceof HTMLButtonElement ||
        target instanceof HTMLAnchorElement ||
        target?.getAttribute('role') === 'button' ||
        target?.getAttribute('role') === 'switch';

      if (event.key === 'Escape') {
        if (phase === 'FOCUSING') {
          event.preventDefault();
          setShowExitConfirm((prev) => !prev);
        }
        return;
      }

      if (isEditable) return;

      if (event.code === 'Space') {
        if (isInteractiveControl) return;
        if (phase === 'FOCUSING') {
          event.preventDefault();
          void togglePauseResume();
        } else if (phase === 'READY' && activeView === 'focus') {
          event.preventDefault();
          void startFocusSession();
        }
        return;
      }

      if ((event.key === 'r' || event.key === 'R') && phase === 'FOCUSING') {
        event.preventDefault();
        void restartActiveSession();
        return;
      }

      if ((event.key === 'n' || event.key === 'N') && phase === 'COMPLETE') {
        event.preventDefault();
        startAnotherFromComplete();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    activeView,
    phase,
    restartActiveSession,
    startAnotherFromComplete,
    startFocusSession,
    togglePauseResume,
  ]);

  const statistics: DerivedStatistics = useMemo(
    () => deriveStatistics(sessions),
    [sessions]
  );

  const recentFocusNames = useMemo(
    () => getRecentFocusNames(sessions, 5),
    [sessions]
  );

  const enabledAppsCount = useMemo(
    () => settings.blockedApps.filter((a) => a.enabled).length,
    [settings.blockedApps]
  );

  const enforcementLevel: BlockingEnforcementLevel = useMemo(
    () =>
      deriveBlockingEnforcementLevel({
        shieldActive: Boolean(activeSnapshot?.shieldActive),
        companionHealth,
        hasBlockedApps: (activeSnapshot?.blockedAppNames.length ?? 0) > 0,
      }),
    [activeSnapshot, companionHealth]
  );

  return {
    isLoading,
    storageError,
    clearStorageError: () => setStorageError(null),
    phase,
    activeView,
    setActiveView,
    sessions,
    settings,
    activeSnapshot,
    remainingMs,
    focusNameInput,
    setFocusNameInput,
    selectedDurationMinutes,
    setSelectedDurationMinutes,
    shieldToggleForNext,
    setShieldToggleForNext,
    platformKind,
    companionHealth,
    isProbingCompanion,
    refreshCompanionStatus,
    enabledAppsCount,
    enforcementLevel,
    lastCompletedSession,
    showExitConfirm,
    setShowExitConfirm,
    showTabReturnBanner,
    dismissTabReturnBanner: () => setShowTabReturnBanner(false),
    toast,
    dismissToast,
    statistics,
    recentFocusNames,
    startFocusSession,
    startBreakSession,
    togglePauseResume,
    restartActiveSession,
    stopActiveSession,
    updateSessionReflection,
    finishCompletionScreen,
    startAnotherFromComplete,
    deleteSessionRecord,
    updateSettings,
    setAmbientQuick,
    getBackupJson,
    restoreBackupJson,
    resetAllData,
  };
}

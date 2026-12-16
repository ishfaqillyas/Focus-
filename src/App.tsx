import { Suspense, lazy, useMemo } from 'react';
import { X } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/PWAControls';
import { ReadyView } from './components/ReadyView';
import { TopBar } from './components/TopBar';
import { useFocusApp } from './hooks/useFocusApp';

const FocusModeView = lazy(() =>
  import('./components/FocusModeView').then((m) => ({
    default: m.FocusModeView,
  }))
);
const CompleteView = lazy(() =>
  import('./components/CompleteView').then((m) => ({
    default: m.CompleteView,
  }))
);
const StatisticsView = lazy(() =>
  import('./components/StatisticsView').then((m) => ({
    default: m.StatisticsView,
  }))
);
const HistoryView = lazy(() =>
  import('./components/HistoryView').then((m) => ({
    default: m.HistoryView,
  }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({
    default: m.SettingsView,
  }))
);

function ViewLoadingFallback() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading view"
      className="flex flex-1 flex-col px-4 py-6 sm:px-8 sm:py-10"
    >
      <div className="glass-surface mx-auto my-auto h-[360px] w-full max-w-xl animate-pulse rounded-[28px]" />
    </section>
  );
}

export default function App() {
  const {
    isLoading,
    storageError,
    clearStorageError,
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
    dismissTabReturnBanner,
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
  } = useFocusApp();

  const todayFocusedMinutes = useMemo(() => {
    const lastDay = statistics.dailyBuckets[statistics.dailyBuckets.length - 1];
    return lastDay?.minutes ?? 0;
  }, [statistics.dailyBuckets]);

  if (isLoading) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="focus-canvas flex min-h-[100dvh] flex-col bg-[#F4F5F7] text-[#17191F] dark:bg-[#17191F] dark:text-[#F5F6F8]">
          <div className="h-14 sm:h-16 w-full shrink-0" />
          <main className="flex flex-1 flex-col px-4 py-6">
            <div className="glass-surface mx-auto my-auto h-[440px] w-full max-w-xl lg:max-w-4xl animate-pulse rounded-[28px]" />
          </main>
        </div>
      </MotionConfig>
    );
  }

  const showChrome = phase !== 'FOCUSING';

  return (
    <ErrorBoundary label="App">
      <MotionConfig reducedMotion="user">
        <div className="focus-canvas relative flex min-h-[100dvh] flex-col bg-[#F4F5F7] text-[#17191F] transition-colors duration-200 dark:bg-[#17191F] dark:text-[#F5F6F8]">
          <OfflineIndicator />

          {/* Storage Error Banner */}
          {storageError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-4 border-b border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              <span>{storageError}</span>
              <button
                type="button"
                onClick={clearStorageError}
                aria-label="Dismiss error"
                className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded p-1 hover:bg-red-500/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Hide floating navigation completely during Focus Mode */}
          {showChrome && (
            <TopBar
              activeView={activeView}
              onSelectView={setActiveView}
              onQuickStart={() => {
                if (phase === 'COMPLETE') {
                  startAnotherFromComplete();
                } else {
                  void startFocusSession();
                }
              }}
            />
          )}

          <main
            className={`flex flex-1 flex-col ${
              showChrome
                ? 'pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:pb-10'
                : ''
            }`}
          >
            <Suspense fallback={<ViewLoadingFallback />}>
              {phase === 'FOCUSING' && activeSnapshot ? (
                <FocusModeView
                  snapshot={activeSnapshot}
                  remainingMs={remainingMs}
                  enforcementLevel={enforcementLevel}
                  theme={settings.theme}
                  soundEnabled={settings.soundEnabled}
                  ambientSound={settings.ambientSound}
                  onToggleSound={() =>
                    void updateSettings({ soundEnabled: !settings.soundEnabled })
                  }
                  onSelectAmbient={setAmbientQuick}
                  onTogglePause={() => void togglePauseResume()}
                  onRestart={() => void restartActiveSession()}
                  onStopSession={(discard) => void stopActiveSession(discard)}
                  showExitConfirm={showExitConfirm}
                  onSetShowExitConfirm={setShowExitConfirm}
                  showTabReturnBanner={showTabReturnBanner}
                  onDismissTabReturnBanner={dismissTabReturnBanner}
                />
              ) : phase === 'COMPLETE' && lastCompletedSession ? (
                <CompleteView
                  key={lastCompletedSession.id}
                  session={lastCompletedSession}
                  breakDurationMinutes={settings.breakDurationMinutes}
                  onSaveReflection={(id, reflection) =>
                    void updateSessionReflection(id, reflection)
                  }
                  onStartAnother={startAnotherFromComplete}
                  onStartBreak={() => void startBreakSession()}
                  onFinish={finishCompletionScreen}
                />
              ) : activeView === 'statistics' ? (
                <StatisticsView
                  stats={statistics}
                  hasSessions={sessions.length > 0}
                  onGoToFocus={() => setActiveView('focus')}
                />
              ) : activeView === 'history' ? (
                <HistoryView
                  sessions={sessions}
                  onDeleteSession={(id) => void deleteSessionRecord(id)}
                  onGoToFocus={() => setActiveView('focus')}
                />
              ) : activeView === 'settings' ? (
                <SettingsView
                  settings={settings}
                  platformKind={platformKind}
                  companionHealth={companionHealth}
                  isProbingCompanion={isProbingCompanion}
                  onRefreshCompanion={() => void refreshCompanionStatus(true)}
                  onUpdateSettings={(patch) => void updateSettings(patch)}
                  onGetBackupJson={getBackupJson}
                  onRestoreBackupJson={restoreBackupJson}
                  onResetAllData={() => void resetAllData()}
                />
              ) : (
                <ReadyView
                  focusName={focusNameInput}
                  onFocusNameChange={setFocusNameInput}
                  durationMinutes={selectedDurationMinutes}
                  onDurationChange={setSelectedDurationMinutes}
                  shieldEnabled={shieldToggleForNext}
                  onToggleShield={setShieldToggleForNext}
                  blockedDomainsCount={settings.blockedDomains.length}
                  blockedAppsCount={enabledAppsCount}
                  companionConnected={Boolean(companionHealth?.ok)}
                  platformKind={platformKind}
                  theme={settings.theme}
                  soundEnabled={settings.soundEnabled}
                  ambientSound={settings.ambientSound}
                  onAmbientChange={setAmbientQuick}
                  recentFocusNames={recentFocusNames}
                  todayFocusedMinutes={todayFocusedMinutes}
                  onStartFocus={(mins) => void startFocusSession(undefined, mins)}
                />
              )}
            </Suspense>
          </main>

          {/* Toast Notice positioned clear of floating mobile dock & Home Indicator */}
          {toast && (
            <div
              role="status"
              className={`fixed left-4 right-4 z-50 flex items-center justify-between gap-3 rounded-2xl border border-[#17191F]/12 bg-white/95 px-4 py-3 text-xs text-[#17191F] shadow-lg backdrop-blur-md sm:left-auto sm:right-6 sm:max-w-sm dark:border-white/12 dark:bg-[#1E2129]/95 dark:text-[#F5F6F8] ${
                showChrome
                  ? 'bottom-[calc(6rem+env(safe-area-inset-bottom))] md:bottom-6'
                  : 'bottom-[max(1.25rem,env(safe-area-inset-bottom))]'
              }`}
            >
              <span className="min-w-0 break-words">{toast.message}</span>
              <div className="flex items-center gap-2 shrink-0">
                {toast.actionLabel && toast.onAction && (
                  <button
                    type="button"
                    onClick={toast.onAction}
                    className="min-h-[32px] px-1.5 font-semibold text-[#8A6400] hover:underline dark:text-[#F5C542]"
                  >
                    {toast.actionLabel}
                  </button>
                )}
                <button
                  type="button"
                  onClick={dismissToast}
                  aria-label="Dismiss notification"
                  className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded p-0.5 text-[#636A7B] hover:text-[#17191F] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </MotionConfig>
    </ErrorBoundary>
  );
}

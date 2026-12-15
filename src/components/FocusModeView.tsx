import { useEffect, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  Shield,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  ActiveSessionSnapshot,
  AmbientSoundType,
  BlockingEnforcementLevel,
  ThemeMode,
} from '../types/focus';
import { formatCountdown } from '../utils/timerEngine';
import { FocusScene3D } from './FocusScene3D';

interface FocusModeViewProps {
  snapshot: ActiveSessionSnapshot;
  remainingMs: number;
  enforcementLevel: BlockingEnforcementLevel;
  theme: ThemeMode;
  soundEnabled: boolean;
  ambientSound: AmbientSoundType;
  onToggleSound: () => void;
  onSelectAmbient: (sound: AmbientSoundType) => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onStopSession: (discardShortSession: boolean) => void;
  showExitConfirm: boolean;
  onSetShowExitConfirm: (open: boolean) => void;
  showTabReturnBanner: boolean;
  onDismissTabReturnBanner: () => void;
}

const AMBIENT_CHOICES: { id: AmbientSoundType; label: string }[] = [
  { id: 'none', label: 'Off' },
  { id: 'rain', label: 'Rain' },
  { id: 'brown-noise', label: 'Brown noise' },
  { id: 'soft-drift', label: 'Soft drift' },
];

export function FocusModeView({
  snapshot,
  remainingMs,
  enforcementLevel,
  theme,
  soundEnabled,
  ambientSound,
  onToggleSound,
  onSelectAmbient,
  onTogglePause,
  onRestart,
  onStopSession,
  showExitConfirm,
  onSetShowExitConfirm,
  showTabReturnBanner,
  onDismissTabReturnBanner,
}: FocusModeViewProps) {
  const [soundMenuOpen, setSoundMenuOpen] = useState(false);

  useEffect(() => {
    if (!soundMenuOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setSoundMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc, true);
    return () => window.removeEventListener('keydown', handleEsc, true);
  }, [soundMenuOpen]);

  const isPaused = snapshot.pausedAt !== null;
  const isBreak = snapshot.mode === 'break';
  const progress = Math.max(
    0,
    Math.min(1, 1 - remainingMs / snapshot.plannedDurationMs)
  );
  const elapsedMs = Math.max(0, snapshot.plannedDurationMs - remainingMs);
  const isVeryShort = elapsedMs < 15_000;
  const formattedTime = formatCountdown(remainingMs);
  const hasHours = formattedTime.length > 5;
  const progressPercent = Math.round(progress * 100);
  const dialContextLabel = isBreak
    ? 'Break Time'
    : isPaused
      ? 'Paused'
      : 'Time Remaining';

  const shieldLabel =
    enforcementLevel === 'enforced-companion'
      ? `Shield enforcing ${snapshot.blockedAppNames.length} apps · ${snapshot.blockedDomains.length} sites`
      : enforcementLevel === 'companion-required'
        ? `Browser guard active · Companion needed for ${snapshot.blockedAppNames.length} apps`
        : 'Browser tab guard active';

  return (
    <motion.section
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Focus Mode"
      className="relative flex min-h-[100dvh] flex-1 flex-col px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))] sm:px-8"
    >
      {/* Calm ambient glow clipped safely to viewport */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div
          className={`liquid-orb absolute left-1/2 top-1/2 h-72 w-72 sm:h-[440px] sm:w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl ${
            isBreak
              ? 'bg-[#69C8E8]/14 dark:bg-[#69C8E8]/15'
              : 'bg-[#F5C542]/12 dark:bg-[#F5C542]/12'
          }`}
        />
      </div>

      <div className="mx-auto my-auto flex w-full max-w-lg flex-col items-center">
        {/* In-app return banner when tab-switching occurred during active Focus Mode */}
        {showTabReturnBanner && snapshot.shieldActive && (
          <div
            role="status"
            className="glass-surface mb-5 sm:mb-7 flex w-full max-w-md items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-xs text-[#17191F] dark:text-[#F5F6F8]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Shield className="h-4 w-4 text-[#0D6E8D] dark:text-[#69C8E8] shrink-0" />
              <span className="truncate">
                Welcome back. Stay with{' '}
                <span className="font-medium">{snapshot.focusName}</span>.
              </span>
            </div>
            <button
              type="button"
              onClick={onDismissTabReturnBanner}
              aria-label="Dismiss reminder"
              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#636A7B] hover:text-[#17191F] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8] shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Main distraction-free centerpiece */}
        <div className="flex w-full flex-col items-center text-center">
          <div className="flex flex-wrap items-center justify-center gap-2 px-2 text-xs text-[#636A7B] dark:text-[#A6ADBB] leading-relaxed">
            <span
              className={`font-medium ${
                isBreak
                  ? 'text-[#0D6E8D] dark:text-[#69C8E8]'
                  : isPaused
                    ? 'text-[#8A6400] dark:text-[#F5C542]'
                    : 'text-[#17191F] dark:text-[#F5F6F8]'
              }`}
            >
              {isBreak ? 'Break' : isPaused ? 'Paused' : 'Focusing'}
            </span>
            {snapshot.shieldActive && (
              <>
                <span aria-hidden="true">·</span>
                <span>{shieldLabel}</span>
              </>
            )}
          </div>

          <h1 className="mt-2.5 w-full max-w-md break-words px-2 text-xl sm:text-2xl font-semibold tracking-tight text-[#17191F] dark:text-[#F5F6F8] [text-wrap:balance]">
            {snapshot.focusName}
          </h1>

          {/* 3D Physical Chronometer Instrument */}
          <div className="relative mt-6 sm:mt-8 flex aspect-square h-[268px] w-[268px] sm:h-[324px] sm:w-[324px] lg:h-[348px] lg:w-[348px] shrink-0 items-center justify-center">
            <FocusScene3D
              mode="chronometer"
              progress={progress}
              isRunning={!isPaused}
              isPaused={isPaused}
              isBreak={isBreak}
              shieldActive={snapshot.shieldActive}
              theme={theme}
            />

            {/* High-Contrast Tabular Countdown HUD constrained cleanly inside the central aperture */}
            <div className="pointer-events-none relative z-10 flex w-[53%] flex-col items-center justify-center text-center">
              <span
                className={`text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.2em] ${
                  isBreak
                    ? 'text-[#69C8E8]'
                    : isPaused
                      ? 'text-[#F5C542]'
                      : 'text-[#A6ADBB]'
                }`}
              >
                {dialContextLabel}
              </span>

              <time
                aria-live="off"
                className={`mt-1.5 font-mono-tabular font-semibold leading-none tracking-tight text-[#F5F6F8] ${
                  hasHours
                    ? 'text-[28px] sm:text-[36px] lg:text-[40px]'
                    : 'text-[36px] sm:text-[46px] lg:text-[50px]'
                }`}
              >
                {formattedTime}
              </time>

              <div className="mt-2 flex items-center justify-center gap-1.5">
                <span
                  className={`font-mono-tabular text-xs sm:text-sm font-semibold ${
                    isBreak ? 'text-[#69C8E8]' : 'text-[#F5C542]'
                  }`}
                >
                  {progressPercent}%
                </span>
                <span className="text-[11px] font-medium text-[#A6ADBB]">
                  complete
                </span>
              </div>
            </div>
          </div>

          {/* Minimal Tactile Controls */}
          <div className="mt-7 sm:mt-9 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onTogglePause}
              className="depth-btn-primary inline-flex min-h-[48px] min-w-[138px] items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold active:scale-[0.985] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C542]/80"
            >
              {isPaused ? (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="h-4 w-4" />
                  <span>Pause</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onSetShowExitConfirm(true)}
              className="depth-btn-secondary inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#17191F]/12 bg-white/90 px-5 py-3 text-sm font-medium text-[#17191F] hover:bg-white active:scale-[0.985] dark:border-white/12 dark:bg-white/[0.08] dark:text-[#F5F6F8] dark:hover:bg-white/[0.14] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#69C8E8]/80"
            >
              <Square className="h-3.5 w-3.5" />
              <span>Stop</span>
            </button>

            {/* Subtle ambient audio control */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSoundMenuOpen((prev) => !prev)}
                aria-label="Ambient sound controls"
                aria-expanded={soundMenuOpen}
                className="depth-btn-secondary inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full border border-[#17191F]/12 bg-white/90 p-3 text-[#474D5C] hover:text-[#17191F] dark:border-white/12 dark:bg-white/[0.08] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#69C8E8]/80"
              >
                {soundEnabled && ambientSound !== 'none' ? (
                  <Volume2 className="h-4 w-4 text-[#0D6E8D] dark:text-[#69C8E8]" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
              </button>

              {soundMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    aria-hidden="true"
                    onClick={() => setSoundMenuOpen(false)}
                  />
                  <div className="glass-surface fixed inset-x-4 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-40 max-h-[70dvh] overflow-y-auto rounded-2xl p-2 text-left shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-14 sm:right-0 sm:w-48 sm:rounded-2xl sm:p-1.5">
                    <div className="flex items-center justify-between px-3 py-2 text-xs text-[#636A7B] dark:text-[#A6ADBB]">
                      <span>Ambient Sound</span>
                      <button
                        type="button"
                        onClick={onToggleSound}
                        className="min-h-[32px] font-medium text-[#17191F] hover:underline dark:text-[#F5F6F8]"
                      >
                        {soundEnabled ? 'Mute' : 'Unmute'}
                      </button>
                    </div>
                    <div className="mt-1 space-y-0.5">
                      {AMBIENT_CHOICES.map((opt) => {
                        const selected =
                          (soundEnabled ? ambientSound : 'none') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              onSelectAmbient(opt.id);
                              setSoundMenuOpen(false);
                            }}
                            className={`flex min-h-[42px] w-full items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors ${
                              selected
                                ? 'bg-[#17191F] text-[#F5F6F8] dark:bg-[#F5C542]/18 dark:text-[#F5C542]'
                                : 'text-[#474D5C] hover:bg-[#17191F]/5 dark:text-[#A6ADBB] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Desktop keyboard shortcut hint */}
          <p className="mt-7 hidden sm:block text-xs text-[#636A7B] dark:text-[#7C8494]">
            <span className="font-mono-tabular">Space</span> pause ·{' '}
            <span className="font-mono-tabular">R</span> restart ·{' '}
            <span className="font-mono-tabular">Esc</span> exit
          </p>
        </div>
      </div>

      {/* Exit / Stop confirmation: bottom sheet on iPhone, centered glass modal on tablet/desktop */}
      {showExitConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-focus-title"
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/55 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur-sm"
        >
          <div className="glass-surface max-h-[85dvh] w-full max-w-sm overflow-y-auto rounded-[26px] p-6 shadow-2xl">
            <h2
              id="exit-focus-title"
              className="text-lg font-semibold text-[#17191F] dark:text-[#F5F6F8]"
            >
              {isBreak ? 'End break early?' : 'End this focus session?'}
            </h2>
            <p className="mt-2 text-sm text-[#474D5C] dark:text-[#A6ADBB]">
              {isBreak
                ? 'You can return to Ready whenever you want to start focusing.'
                : isVeryShort
                  ? 'Less than 15 seconds have elapsed. You can discard this attempt or save it.'
                  : 'Ending now will record your elapsed time as an interrupted session.'}
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => onSetShowExitConfirm(false)}
                className="depth-btn-primary min-h-[48px] w-full rounded-2xl px-4 py-2.5 text-sm font-semibold transition-colors"
              >
                Keep Focusing
              </button>

              {!isBreak && (
                <button
                  type="button"
                  onClick={() => onStopSession(false)}
                  className="min-h-[46px] w-full rounded-2xl border border-[#17191F]/12 px-4 py-2.5 text-sm font-medium text-[#17191F] hover:bg-black/5 dark:border-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/[0.06] transition-colors"
                >
                  End &amp; Save Session
                </button>
              )}

              {(isVeryShort || isBreak) && (
                <button
                  type="button"
                  onClick={() => onStopSession(true)}
                  className="min-h-[46px] w-full rounded-2xl border border-[#17191F]/12 px-4 py-2.5 text-sm font-medium text-[#474D5C] hover:bg-black/5 dark:border-white/12 dark:text-[#A6ADBB] dark:hover:bg-white/[0.06] transition-colors"
                >
                  {isBreak ? 'End Break' : 'Discard Session'}
                </button>
              )}

              <button
                type="button"
                onClick={onRestart}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-medium text-[#636A7B] hover:text-[#17191F] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8] transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restart Timer</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.section>
  );
}

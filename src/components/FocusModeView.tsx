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
} from '../types/focus';
import { formatCountdown } from '../utils/timerEngine';

interface FocusModeViewProps {
  snapshot: ActiveSessionSnapshot;
  remainingMs: number;
  enforcementLevel: BlockingEnforcementLevel;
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

const TICK_ANGLES = Array.from({ length: 36 }, (_, idx) => idx * 10);

export function FocusModeView({
  snapshot,
  remainingMs,
  enforcementLevel,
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

  // Chronometer geometry
  const radius = 128;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);
  const liquidLevelTranslatePct = Math.round((1 - progress) * 86);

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
      {/* Calm GPU-composited liquid aura clipped safely to viewport */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div
          className={`liquid-orb absolute left-1/2 top-1/2 h-72 w-72 sm:h-[420px] sm:w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl ${
            isBreak
              ? 'bg-emerald-500/12 dark:bg-emerald-500/15'
              : 'bg-amber-500/12 dark:bg-amber-500/14'
          }`}
        />
      </div>

      <div className="mx-auto my-auto flex w-full max-w-lg flex-col items-center">
        {/* In-app return banner when tab-switching occurred during active Focus Mode */}
        {showTabReturnBanner && snapshot.shieldActive && (
          <div
            role="status"
            className="glass-surface mb-5 sm:mb-7 flex w-full max-w-md items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-xs text-slate-700 dark:text-slate-200"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Shield className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">
                Welcome back. Stay with{' '}
                <span className="font-medium">{snapshot.focusName}</span>.
              </span>
            </div>
            <button
              type="button"
              onClick={onDismissTabReturnBanner}
              aria-label="Dismiss reminder"
              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Main distraction-free centerpiece */}
        <div className="flex w-full flex-col items-center text-center">
          <div className="flex flex-wrap items-center justify-center gap-2 px-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            <span>{isBreak ? 'Break' : isPaused ? 'Paused' : 'Focusing'}</span>
            {snapshot.shieldActive && (
              <>
                <span aria-hidden="true">·</span>
                <span>{shieldLabel}</span>
              </>
            )}
          </div>

          <h1 className="mt-2.5 w-full max-w-md break-words px-2 text-xl sm:text-2xl font-semibold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
            {snapshot.focusName}
          </h1>

        {/* Double-Shell Liquid Chronometer 3D Timer */}
        <div className="liquid-bezel-shell relative mt-6 sm:mt-9 flex h-[244px] w-[244px] sm:h-[308px] sm:w-[308px] items-center justify-center rounded-full p-3.5 sm:p-4">
          {/* Outer Shell Engraved Tick Marks + Precision Liquid Arc */}
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full -rotate-90 p-2"
            viewBox="0 0 300 300"
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id="focus-liquid-stroke"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop
                  offset="0%"
                  stopColor={isBreak ? '#34D399' : '#FCD34D'}
                />
                <stop
                  offset="55%"
                  stopColor={isBreak ? '#10B981' : '#F59E0B'}
                />
                <stop
                  offset="100%"
                  stopColor={isBreak ? '#059669' : '#D97706'}
                />
              </linearGradient>
            </defs>

            {/* Subtle dial ticks around outer bezel */}
            {TICK_ANGLES.map((deg) => (
              <line
                key={deg}
                x1="150"
                y1="7"
                x2="150"
                y2={deg % 30 === 0 ? '14' : '11'}
                transform={`rotate(${deg} 150 150)`}
                strokeWidth={deg % 30 === 0 ? '1.6' : '1'}
                className="stroke-slate-400/35 dark:stroke-white/15"
              />
            ))}

            {/* Recessed track */}
            <circle
              cx="150"
              cy="150"
              r={radius}
              fill="none"
              strokeWidth="5"
              className="stroke-slate-300/60 dark:stroke-white/[0.08]"
            />

            {/* Liquid refraction progress arc */}
            <circle
              cx="150"
              cy="150"
              r={radius}
              fill="none"
              strokeWidth="5.5"
              strokeLinecap="round"
              stroke="url(#focus-liquid-stroke)"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-300 ease-out"
            />
          </svg>

          {/* Inner Shell: Liquid Glass Chamber with rising meniscus wave */}
          <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-full border border-white/50 bg-gradient-to-b from-white/85 via-slate-50/80 to-slate-200/85 shadow-inner dark:border-white/12 dark:from-[#161C29]/90 dark:via-[#0E121B]/95 dark:to-[#080A0F]/95">
            {/* Top specular glass dome reflection */}
            <div className="pointer-events-none absolute inset-x-6 top-2 h-10 rounded-full bg-gradient-to-b from-white/75 to-transparent dark:from-white/18" />

            {/* Rising fluid meniscus */}
            <div
              className="pointer-events-none absolute inset-0 overflow-hidden transition-transform duration-500 ease-out"
              style={{
                transform: `translate3d(0, ${liquidLevelTranslatePct}%, 0)`,
              }}
            >
              <svg
                viewBox="0 0 240 48"
                preserveAspectRatio="none"
                className="liquid-wave-drift h-8 w-[200%]"
              >
                <path
                  d="M0 20 Q 30 8, 60 20 T 120 20 T 180 20 T 240 20 L 240 48 L 0 48 Z"
                  className={
                    isBreak
                      ? 'fill-emerald-500/20 dark:fill-emerald-400/20'
                      : 'fill-amber-500/20 dark:fill-amber-400/22'
                  }
                />
              </svg>
              <div
                className={`h-full w-full ${
                  isBreak
                    ? 'bg-emerald-500/12 dark:bg-emerald-400/14'
                    : 'bg-amber-500/12 dark:bg-amber-400/14'
                }`}
              />
            </div>

            {/* High-contrast Tabular Countdown */}
            <time
              aria-live="off"
              className="relative z-10 font-mono-tabular text-4xl sm:text-6xl font-medium tracking-tight text-slate-950 dark:text-white"
            >
              {formatCountdown(remainingMs)}
            </time>
            <span className="relative z-10 mt-2 font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
              {Math.round(progress * 100)}% complete
            </span>
          </div>
        </div>

        {/* Minimal Tactile 3D Controls */}
        <div className="mt-8 sm:mt-10 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onTogglePause}
            className="depth-btn-primary inline-flex min-h-[48px] min-w-[138px] items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white active:scale-[0.985] dark:text-slate-950 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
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
            className="depth-btn-secondary inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-slate-200 bg-white/85 px-5 py-3 text-sm font-medium text-slate-700 hover:text-slate-950 hover:bg-white active:scale-[0.985] dark:border-white/12 dark:bg-white/[0.07] dark:text-slate-200 dark:hover:bg-white/[0.12] dark:hover:text-white transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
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
              className="depth-btn-secondary inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full border border-slate-200 bg-white/85 p-3 text-slate-600 hover:text-slate-950 dark:border-white/12 dark:bg-white/[0.07] dark:text-slate-300 dark:hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
            >
              {soundEnabled && ambientSound !== 'none' ? (
                <Volume2 className="h-4 w-4 text-amber-600 dark:text-amber-400" />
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
                  <div className="flex items-center justify-between px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>Ambient Sound</span>
                    <button
                      type="button"
                      onClick={onToggleSound}
                      className="min-h-[32px] font-medium text-slate-800 hover:underline dark:text-slate-200"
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
                              ? 'bg-slate-900 text-white dark:bg-white/14 dark:text-white'
                              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.06]'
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
        <p className="mt-7 hidden sm:block text-xs text-slate-400 dark:text-slate-500">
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
              className="text-lg font-semibold text-slate-950 dark:text-white"
            >
              {isBreak ? 'End break early?' : 'End this focus session?'}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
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
                className="depth-btn-primary min-h-[48px] w-full rounded-2xl px-4 py-2.5 text-sm font-semibold text-white dark:text-slate-950 transition-colors"
              >
                Keep Focusing
              </button>

              {!isBreak && (
                <button
                  type="button"
                  onClick={() => onStopSession(false)}
                  className="min-h-[46px] w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06] transition-colors"
                >
                  End &amp; Save Session
                </button>
              )}

              {(isVeryShort || isBreak) && (
                <button
                  type="button"
                  onClick={() => onStopSession(true)}
                  className="min-h-[46px] w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/[0.06] transition-colors"
                >
                  {isBreak ? 'End Break' : 'Discard Session'}
                </button>
              )}

              <button
                type="button"
                onClick={onRestart}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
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

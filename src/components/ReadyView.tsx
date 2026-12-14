import { useEffect, useState } from 'react';
import { Play, Shield, ShieldOff, Volume2, VolumeX } from 'lucide-react';
import { motion } from 'motion/react';
import { AmbientSoundType, PlatformKind } from '../types/focus';
import { LiquidOrbHub } from './LiquidOrbHub';

interface ReadyViewProps {
  focusName: string;
  onFocusNameChange: (value: string) => void;
  durationMinutes: number;
  onDurationChange: (minutes: number) => void;
  shieldEnabled: boolean;
  onToggleShield: (enabled: boolean) => void;
  blockedDomainsCount: number;
  blockedAppsCount: number;
  companionConnected: boolean;
  platformKind: PlatformKind;
  soundEnabled: boolean;
  ambientSound: AmbientSoundType;
  onAmbientChange: (sound: AmbientSoundType) => void;
  recentFocusNames: string[];
  todayFocusedMinutes: number;
  onStartFocus: (overrideMinutes?: number) => void;
}

const PRESET_DURATIONS = [25, 50, 90] as const;

const AMBIENT_OPTIONS: { id: AmbientSoundType; label: string }[] = [
  { id: 'none', label: 'Silent' },
  { id: 'rain', label: 'Rain' },
  { id: 'brown-noise', label: 'Brown noise' },
  { id: 'soft-drift', label: 'Soft drift' },
];

export function ReadyView({
  focusName,
  onFocusNameChange,
  durationMinutes,
  onDurationChange,
  shieldEnabled,
  onToggleShield,
  blockedDomainsCount,
  blockedAppsCount,
  companionConnected,
  platformKind,
  soundEnabled,
  ambientSound,
  onAmbientChange,
  recentFocusNames,
  todayFocusedMinutes,
  onStartFocus,
}: ReadyViewProps) {
  const isPreset = PRESET_DURATIONS.includes(
    durationMinutes as (typeof PRESET_DURATIONS)[number]
  );
  const [customOpen, setCustomOpen] = useState(!isPreset);
  const [customDraft, setCustomDraft] = useState(String(durationMinutes));

  useEffect(() => {
    const presetMatch = PRESET_DURATIONS.includes(
      durationMinutes as (typeof PRESET_DURATIONS)[number]
    );
    setCustomDraft(String(durationMinutes));
    if (!presetMatch) {
      setCustomOpen(true);
    }
  }, [durationMinutes]);

  const handleSelectPreset = (mins: number) => {
    setCustomOpen(false);
    setCustomDraft(String(mins));
    onDurationChange(mins);
  };

  const handleOpenCustom = () => {
    setCustomOpen(true);
    setCustomDraft(String(durationMinutes));
  };

  const handleCustomInputChange = (raw: string) => {
    setCustomDraft(raw);
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 240) {
      onDurationChange(parsed);
    }
  };

  const handleCustomBlur = () => {
    const parsed = Number.parseInt(customDraft, 10);
    if (Number.isNaN(parsed) || parsed < 1) {
      setCustomDraft('25');
      onDurationChange(25);
    } else if (parsed > 240) {
      setCustomDraft('240');
      onDurationChange(240);
    } else {
      setCustomDraft(String(parsed));
      onDurationChange(parsed);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (customOpen) {
      const parsed = Number.parseInt(customDraft, 10);
      const clamped = Number.isNaN(parsed)
        ? 25
        : Math.max(1, Math.min(240, parsed));
      setCustomDraft(String(clamped));
      onDurationChange(clamped);
      onStartFocus(clamped);
      return;
    }
    onStartFocus();
  };

  const totalShieldTargets = blockedDomainsCount + blockedAppsCount;
  const shieldHint = !shieldEnabled
    ? 'Off'
    : companionConnected
      ? `Companion ready (${blockedAppsCount} apps · ${blockedDomainsCount} sites)`
      : platformKind === 'desktop'
        ? `Browser guard (${blockedDomainsCount} sites · companion for apps)`
        : `Browser guard (${blockedDomainsCount} sites · native app for apps)`;

  return (
    <section className="relative flex flex-1 flex-col px-4 py-4 sm:px-8 sm:py-10">
      <motion.form
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        onSubmit={handleFormSubmit}
        className="glass-surface mx-auto my-auto w-full max-w-xl rounded-[28px] p-5 sm:p-9"
      >
        {/* Living Liquid Orb Hub */}
        <div className="mb-5 sm:mb-6 flex flex-col items-center text-center">
          <LiquidOrbHub
            durationMinutes={durationMinutes}
            shieldEnabled={shieldEnabled}
            blockedTargetsCount={totalShieldTargets}
            companionConnected={companionConnected}
          />

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Ready to focus
            </span>
            {todayFocusedMinutes > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {todayFocusedMinutes} min focused today
                </span>
              </>
            )}
          </div>

          <h1 className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
            One task. Zero noise.
          </h1>
        </div>

        {/* Single primary input */}
        <div>
          <label
            htmlFor="focus-task-input"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            What are you working on?
          </label>
          <input
            id="focus-task-input"
            type="text"
            value={focusName}
            onChange={(e) => onFocusNameChange(e.target.value)}
            placeholder="e.g., Write architecture spec"
            maxLength={120}
            enterKeyHint="go"
            className="mt-2 w-full rounded-2xl border border-slate-200/90 bg-white/85 px-4 py-3.5 text-base text-slate-950 placeholder:text-slate-400 shadow-inner focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500/20 dark:border-white/12 dark:bg-white/[0.04] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-amber-400/70 dark:focus:ring-amber-400/20 transition-colors"
          />

          {recentFocusNames.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>Recent:</span>
              {recentFocusNames.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => onFocusNameChange(name)}
                  className="min-h-[32px] max-w-[180px] truncate text-slate-600 hover:text-slate-950 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-500 dark:text-slate-400 dark:hover:text-slate-100 dark:decoration-slate-700 transition-colors"
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Duration selector: 2x2 on iPhone, 4-across on tablet/desktop */}
        <div className="mt-6">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Duration
            </span>
            <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
              {durationMinutes} min
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl border border-slate-200/80 bg-slate-100/75 p-1.5 dark:border-white/[0.08] dark:bg-white/[0.03]">
            {PRESET_DURATIONS.map((mins) => {
              const active = !customOpen && durationMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => handleSelectPreset(mins)}
                  className={`min-h-[44px] rounded-xl px-3 py-2 text-sm font-medium font-mono-tabular transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${
                    active
                      ? 'depth-btn-secondary bg-white text-slate-950 dark:bg-white/14 dark:text-white'
                      : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {mins} min
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleOpenCustom}
              className={`min-h-[44px] rounded-xl px-3 py-2 text-sm font-medium transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${
                customOpen
                  ? 'depth-btn-secondary bg-white text-slate-950 dark:bg-white/14 dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Custom
            </button>
          </div>

          {customOpen && (
            <div className="mt-3 flex items-center gap-3">
              <label
                htmlFor="custom-duration-input"
                className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap"
              >
                Minutes (1–240)
              </label>
              <input
                id="custom-duration-input"
                type="number"
                inputMode="numeric"
                min={1}
                max={240}
                value={customDraft}
                onChange={(e) => handleCustomInputChange(e.target.value)}
                onBlur={handleCustomBlur}
                className="min-h-[44px] w-28 rounded-xl border border-slate-200 bg-white px-3 py-2 text-base sm:text-sm font-mono-tabular text-slate-950 focus:border-amber-600 focus:outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
              />
            </div>
          )}
        </div>

        {/* Honest Distraction Shield & Sound controls */}
        <div className="mt-6 flex flex-col gap-3 border-t border-slate-200/80 pt-5 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.08]">
          <button
            type="button"
            onClick={() => onToggleShield(!shieldEnabled)}
            className="inline-flex min-h-[44px] min-w-0 items-start sm:items-center gap-2.5 text-left text-sm text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 rounded-xl py-1"
          >
            {shieldEnabled ? (
              <Shield
                className={`mt-0.5 sm:mt-0 h-4 w-4 shrink-0 ${
                  companionConnected
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              />
            ) : (
              <ShieldOff className="mt-0.5 sm:mt-0 h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0" />
            )}
            <span className="text-xs sm:text-sm leading-snug break-words">
              Shield{' '}
              <span className="text-slate-500 dark:text-slate-400">
                · {shieldHint}
              </span>
            </span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {soundEnabled && ambientSound !== 'none' ? (
              <Volume2 className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0" />
            )}
            <label htmlFor="ready-ambient-select" className="sr-only">
              Ambient sound
            </label>
            <select
              id="ready-ambient-select"
              value={soundEnabled ? ambientSound : 'none'}
              onChange={(e) => onAmbientChange(e.target.value as AmbientSoundType)}
              className="min-h-[44px] w-full sm:w-auto rounded-xl border border-slate-200/80 bg-white/70 px-3 py-2 text-sm sm:text-xs font-medium text-slate-700 focus:border-amber-600 focus:outline-none dark:border-white/10 dark:bg-[#12161F] dark:text-slate-200"
            >
              {AMBIENT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Dominant 3D Capsule CTA */}
        <div className="mt-6">
          <button
            type="submit"
            className="depth-btn-primary flex w-full min-h-[54px] items-center justify-center gap-2.5 rounded-2xl px-6 py-3.5 text-sm font-semibold tracking-wide text-white active:scale-[0.985] dark:text-slate-950 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090B10] whitespace-nowrap"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>START FOCUS</span>
          </button>

          <p className="mt-3 hidden sm:block text-center text-xs text-slate-400 dark:text-slate-500">
            Press <span className="font-mono-tabular">Space</span> to start when
            ready
          </p>
        </div>
      </motion.form>
    </section>
  );
}

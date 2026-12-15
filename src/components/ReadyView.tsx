import { useEffect, useState } from 'react';
import { Play, Shield, ShieldOff, Volume2, VolumeX } from 'lucide-react';
import { motion } from 'motion/react';
import { AmbientSoundType, PlatformKind, ThemeMode } from '../types/focus';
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
  theme: ThemeMode;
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
  theme,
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
    <section className="relative flex flex-1 flex-col px-4 py-4 sm:px-8 sm:py-8">
      <motion.form
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        onSubmit={handleFormSubmit}
        className="glass-surface mx-auto my-auto w-full max-w-xl lg:max-w-4xl rounded-[28px] p-5 sm:p-8 lg:p-10"
      >
        <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-[300px_1fr] lg:gap-10">
          {/* Left Studio Stage on Desktop / Top Centerpiece on Mobile */}
          <div className="flex flex-col items-center text-center">
            <LiquidOrbHub
              durationMinutes={durationMinutes}
              shieldEnabled={shieldEnabled}
              blockedTargetsCount={totalShieldTargets}
              companionConnected={companionConnected}
              theme={theme}
            />

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs text-[#636A7B] dark:text-[#A6ADBB]">
              <span className="font-medium text-[#17191F] dark:text-[#F5F6F8]">
                Ready to focus
              </span>
              {todayFocusedMinutes > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular text-[#0D6E8D] dark:text-[#69C8E8]">
                    {todayFocusedMinutes} min focused today
                  </span>
                </>
              )}
            </div>

            <h1 className="mt-1.5 text-2xl sm:text-[28px] font-semibold tracking-tight text-[#17191F] dark:text-[#F5F6F8] [text-wrap:balance]">
              One task. Zero noise.
            </h1>
          </div>

          {/* Right Session Controls */}
          <div className="min-w-0">
            {/* Single primary input */}
            <div>
              <label
                htmlFor="focus-task-input"
                className="block text-sm font-medium text-[#474D5C] dark:text-[#A6ADBB]"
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
                className="mt-2 w-full rounded-2xl border border-[#17191F]/12 bg-white/90 px-4 py-3.5 text-base text-[#17191F] placeholder:text-[#7C8494] shadow-inner focus:border-[#0D6E8D] focus:outline-none focus:ring-2 focus:ring-[#69C8E8]/30 dark:border-white/12 dark:bg-[#17191F]/70 dark:text-[#F5F6F8] dark:placeholder:text-[#7C8494] dark:focus:border-[#F5C542]/80 dark:focus:ring-[#F5C542]/25 transition-colors"
              />

              {recentFocusNames.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#636A7B] dark:text-[#A6ADBB]">
                  <span>Recent:</span>
                  {recentFocusNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => onFocusNameChange(name)}
                      className="min-h-[32px] max-w-[180px] truncate text-[#474D5C] hover:text-[#17191F] underline decoration-[#17191F]/20 underline-offset-4 hover:decoration-[#F5C542] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8] dark:decoration-white/20 transition-colors"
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
                <span className="text-sm font-medium text-[#474D5C] dark:text-[#A6ADBB]">
                  Duration
                </span>
                <span className="font-mono-tabular text-xs font-medium text-[#8A6400] dark:text-[#F5C542]">
                  {durationMinutes} min
                </span>
              </div>

              <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl border border-[#17191F]/10 bg-[#EAECEF]/80 p-1.5 dark:border-white/[0.08] dark:bg-white/[0.04]">
                {PRESET_DURATIONS.map((mins) => {
                  const active = !customOpen && durationMinutes === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => handleSelectPreset(mins)}
                      className={`min-h-[44px] rounded-xl px-3 py-2 text-sm font-medium font-mono-tabular transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C542]/70 ${
                        active
                          ? 'depth-btn-secondary bg-white text-[#17191F] dark:bg-[#F5C542]/18 dark:text-[#F5C542] dark:ring-1 dark:ring-[#F5C542]/35'
                          : 'text-[#474D5C] hover:text-[#17191F] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8]'
                      }`}
                    >
                      {mins} min
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={handleOpenCustom}
                  className={`min-h-[44px] rounded-xl px-3 py-2 text-sm font-medium transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C542]/70 ${
                    customOpen
                      ? 'depth-btn-secondary bg-white text-[#17191F] dark:bg-[#F5C542]/18 dark:text-[#F5C542] dark:ring-1 dark:ring-[#F5C542]/35'
                      : 'text-[#474D5C] hover:text-[#17191F] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8]'
                  }`}
                >
                  Custom
                </button>
              </div>

              {customOpen && (
                <div className="mt-3 flex items-center gap-3">
                  <label
                    htmlFor="custom-duration-input"
                    className="text-xs text-[#636A7B] dark:text-[#A6ADBB] whitespace-nowrap"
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
                    className="min-h-[44px] w-28 rounded-xl border border-[#17191F]/12 bg-white px-3 py-2 text-base sm:text-sm font-mono-tabular text-[#17191F] focus:border-[#0D6E8D] focus:outline-none dark:border-white/12 dark:bg-[#17191F]/70 dark:text-[#F5F6F8] dark:focus:border-[#F5C542]"
                  />
                </div>
              )}
            </div>

            {/* Honest Distraction Shield & Sound controls */}
            <div className="mt-6 flex flex-col gap-3 border-t border-[#17191F]/10 pt-5 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.08]">
              <button
                type="button"
                onClick={() => onToggleShield(!shieldEnabled)}
                className="inline-flex min-h-[44px] min-w-0 items-start sm:items-center gap-2.5 text-left text-sm text-[#17191F] hover:opacity-90 dark:text-[#F5F6F8] transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#69C8E8]/70 rounded-xl py-1"
              >
                {shieldEnabled ? (
                  <Shield
                    className={`mt-0.5 sm:mt-0 h-4 w-4 shrink-0 ${
                      companionConnected
                        ? 'text-[#0D6E8D] dark:text-[#69C8E8]'
                        : 'text-[#8A6400] dark:text-[#F5C542]'
                    }`}
                  />
                ) : (
                  <ShieldOff className="mt-0.5 sm:mt-0 h-4 w-4 text-[#636A7B] dark:text-[#7C8494] shrink-0" />
                )}
                <span className="text-xs sm:text-sm leading-snug break-words">
                  Shield{' '}
                  <span className="text-[#636A7B] dark:text-[#A6ADBB]">
                    · {shieldHint}
                  </span>
                </span>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                {soundEnabled && ambientSound !== 'none' ? (
                  <Volume2 className="h-4 w-4 text-[#0D6E8D] dark:text-[#69C8E8] shrink-0" />
                ) : (
                  <VolumeX className="h-4 w-4 text-[#636A7B] dark:text-[#7C8494] shrink-0" />
                )}
                <label htmlFor="ready-ambient-select" className="sr-only">
                  Ambient sound
                </label>
                <select
                  id="ready-ambient-select"
                  value={soundEnabled ? ambientSound : 'none'}
                  onChange={(e) => onAmbientChange(e.target.value as AmbientSoundType)}
                  className="min-h-[44px] w-full sm:w-auto rounded-xl border border-[#17191F]/12 bg-white/85 px-3 py-2 text-sm sm:text-xs font-medium text-[#17191F] focus:border-[#0D6E8D] focus:outline-none dark:border-white/12 dark:bg-[#1E2129] dark:text-[#F5F6F8] dark:focus:border-[#F5C542]"
                >
                  {AMBIENT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Dominant Primary CTA */}
            <div className="mt-6">
              <button
                type="submit"
                className="depth-btn-primary flex w-full min-h-[54px] items-center justify-center gap-2.5 rounded-2xl px-6 py-3.5 text-sm font-semibold tracking-wide active:scale-[0.985] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5C542] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#17191F] whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>START FOCUS</span>
              </button>

              <p className="mt-3 hidden sm:block text-center text-xs text-[#636A7B] dark:text-[#7C8494]">
                Press <span className="font-mono-tabular">Space</span> to start when
                ready
              </p>
            </div>
          </div>
        </div>
      </motion.form>
    </section>
  );
}

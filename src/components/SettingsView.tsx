import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Globe,
  Laptop,
  Plus,
  RefreshCw,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  AmbientSoundType,
  BlockedAppTarget,
  CompanionHealthResponse,
  PlatformKind,
  Settings,
  ThemeMode,
} from '../types/focus';
import {
  ANDROID_COMPANION_STARTER_SOURCE,
  DESKTOP_COMPANION_SOURCE,
  IOS_SCREENTIME_STARTER_SOURCE,
} from '../utils/companionStarters';
import {
  downloadTextFile,
  generateChromiumExtensionBackground,
  generateChromiumExtensionManifest,
  generateExtensionBlocklistJson,
  generateHostsBlockExport,
  normalizeDomain,
} from '../utils/shield';
import { PWAInstallButton } from './PWAControls';

interface SettingsViewProps {
  settings: Settings;
  platformKind: PlatformKind;
  companionHealth: CompanionHealthResponse | null;
  isProbingCompanion: boolean;
  onRefreshCompanion: () => void;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  onResetAllData: () => void;
}

const FOCUS_PRESETS = [25, 50, 90] as const;

export function SettingsView({
  settings,
  platformKind,
  companionHealth,
  isProbingCompanion,
  onRefreshCompanion,
  onUpdateSettings,
  onResetAllData,
}: SettingsViewProps) {
  const [shieldTab, setShieldTab] = useState<'apps' | 'websites' | 'companions'>(
    'apps'
  );
  const [domainInput, setDomainInput] = useState('');
  const [domainError, setDomainError] = useState<string | null>(null);
  const [appNameInput, setAppNameInput] = useState('');
  const [appProcessInput, setAppProcessInput] = useState('');
  const [appError, setAppError] = useState<string | null>(null);
  const [copiedHosts, setCopiedHosts] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [defaultDurationDraft, setDefaultDurationDraft] = useState(
    String(settings.defaultDurationMinutes)
  );
  const [breakDurationDraft, setBreakDurationDraft] = useState(
    String(settings.breakDurationMinutes)
  );

  useEffect(() => {
    setDefaultDurationDraft(String(settings.defaultDurationMinutes));
  }, [settings.defaultDurationMinutes]);

  useEffect(() => {
    setBreakDurationDraft(String(settings.breakDurationMinutes));
  }, [settings.breakDurationMinutes]);

  const handleAddDomain = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeDomain(domainInput);
    if (!normalized) {
      setDomainError('Enter a valid domain such as youtube.com or x.com');
      return;
    }
    if (settings.blockedDomains.includes(normalized)) {
      setDomainError('This domain is already in your blocklist.');
      return;
    }
    setDomainError(null);
    setDomainInput('');
    onUpdateSettings({
      blockedDomains: [...settings.blockedDomains, normalized],
    });
  };

  const handleRemoveDomain = (domain: string) => {
    onUpdateSettings({
      blockedDomains: settings.blockedDomains.filter((d) => d !== domain),
    });
  };

  const handleToggleApp = (id: string) => {
    onUpdateSettings({
      blockedApps: settings.blockedApps.map((app) =>
        app.id === id ? { ...app, enabled: !app.enabled } : app
      ),
    });
  };

  const handleAddCustomApp = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = appNameInput.trim();
    if (!cleanName) {
      setAppError('Enter an app name such as Steam, Slack, or Valorant.');
      return;
    }
    if (
      settings.blockedApps.some(
        (a) => a.name.toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      setAppError('This application is already in your list.');
      return;
    }
    const cleanProcess = appProcessInput.trim() || cleanName;
    const newApp: BlockedAppTarget = {
      id: `app-custom-${Date.now()}`,
      name: cleanName,
      category: 'custom',
      desktopProcesses: [cleanProcess],
      iosHint: `${cleanName} (Screen Time Picker)`,
      androidPackage: '',
      enabled: true,
      isCustom: true,
    };
    setAppError(null);
    setAppNameInput('');
    setAppProcessInput('');
    onUpdateSettings({
      blockedApps: [...settings.blockedApps, newApp],
    });
  };

  const handleRemoveCustomApp = (id: string) => {
    onUpdateSettings({
      blockedApps: settings.blockedApps.filter((a) => a.id !== id),
    });
  };

  const handleCopyHosts = async () => {
    const content = generateHostsBlockExport(settings.blockedDomains);
    try {
      await navigator.clipboard.writeText(content);
      setCopiedHosts(true);
      window.setTimeout(() => setCopiedHosts(false), 2000);
    } catch {
      downloadTextFile('focus-hosts.txt', content, 'text/plain');
    }
  };

  const enabledAppsCount = settings.blockedApps.filter((a) => a.enabled).length;

  return (
    <section className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-8 sm:py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
        Settings
      </h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Timer defaults, liquid appearance, and cross-platform distraction blocking.
      </p>

      <div className="glass-surface mt-6 divide-y divide-slate-200/80 rounded-[26px] dark:divide-white/[0.06]">
        {/* Durations */}
        <div className="p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
            Durations
          </h2>

          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-default-duration"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Default focus duration (minutes)
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {FOCUS_PRESETS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ defaultDurationMinutes: mins })
                    }
                    className={`min-h-[44px] rounded-xl border px-3.5 py-2 font-mono-tabular text-xs font-medium transition-colors whitespace-nowrap ${
                      settings.defaultDurationMinutes === mins
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-amber-400/60 dark:bg-amber-500 dark:text-slate-950'
                        : 'border-slate-200 text-slate-600 hover:text-slate-950 dark:border-white/10 dark:text-slate-300'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
                <input
                  id="settings-default-duration"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={240}
                  value={defaultDurationDraft}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setDefaultDurationDraft(raw);
                    const v = Number.parseInt(raw, 10);
                    if (!Number.isNaN(v) && v >= 1 && v <= 240) {
                      onUpdateSettings({ defaultDurationMinutes: v });
                    }
                  }}
                  onBlur={() => {
                    const v = Number.parseInt(defaultDurationDraft, 10);
                    const clamped = Number.isNaN(v)
                      ? 25
                      : Math.max(1, Math.min(240, v));
                    setDefaultDurationDraft(String(clamped));
                    onUpdateSettings({ defaultDurationMinutes: clamped });
                  }}
                  className="min-h-[44px] w-20 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono-tabular text-base sm:text-xs text-slate-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-break-duration"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Break duration (minutes)
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {[5, 10, 15].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ breakDurationMinutes: mins })
                    }
                    className={`min-h-[44px] rounded-xl border px-3.5 py-2 font-mono-tabular text-xs font-medium transition-colors whitespace-nowrap ${
                      settings.breakDurationMinutes === mins
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-amber-400/60 dark:bg-amber-500 dark:text-slate-950'
                        : 'border-slate-200 text-slate-600 hover:text-slate-950 dark:border-white/10 dark:text-slate-300'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
                <input
                  id="settings-break-duration"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={60}
                  value={breakDurationDraft}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setBreakDurationDraft(raw);
                    const v = Number.parseInt(raw, 10);
                    if (!Number.isNaN(v) && v >= 1 && v <= 60) {
                      onUpdateSettings({ breakDurationMinutes: v });
                    }
                  }}
                  onBlur={() => {
                    const v = Number.parseInt(breakDurationDraft, 10);
                    const clamped = Number.isNaN(v)
                      ? 5
                      : Math.max(1, Math.min(60, v));
                    setBreakDurationDraft(String(clamped));
                    onUpdateSettings({ breakDurationMinutes: clamped });
                  }}
                  className="min-h-[44px] w-20 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono-tabular text-base sm:text-xs text-slate-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Theme */}
        <div className="flex flex-col gap-3 p-5 sm:p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
              Theme
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Obsidian liquid glass or clean light surface
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-white/[0.08] dark:bg-white/[0.03]">
            {(['dark', 'light'] as ThemeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdateSettings({ theme: mode })}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  settings.theme === mode
                    ? 'depth-btn-secondary bg-white text-slate-950 dark:bg-white/14 dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {mode === 'dark' ? 'Obsidian Dark' : 'Clean Light'}
              </button>
            ))}
          </div>
        </div>

        {/* Optional Ambient Sound */}
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                Ambient Sound
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Silent by default. Optional offline soundscapes during Focus Mode.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Enable ambient sound"
              aria-checked={settings.soundEnabled}
              onClick={() =>
                onUpdateSettings({ soundEnabled: !settings.soundEnabled })
              }
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                settings.soundEnabled
                  ? 'bg-slate-900 dark:bg-amber-500'
                  : 'bg-slate-300 dark:bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                  settings.soundEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-ambient-type"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Ambient preset
              </label>
              <select
                id="settings-ambient-type"
                value={settings.ambientSound}
                onChange={(e) =>
                  onUpdateSettings({
                    ambientSound: e.target.value as AmbientSoundType,
                  })
                }
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-base sm:text-sm text-slate-900 dark:border-white/10 dark:bg-[#12161F] dark:text-white"
              >
                <option value="none">Silent</option>
                <option value="rain">Rain</option>
                <option value="brown-noise">Brown noise</option>
                <option value="soft-drift">Soft drift</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="settings-volume"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Volume ({Math.round(settings.volume * 100)}%)
              </label>
              <input
                id="settings-volume"
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={settings.volume}
                onChange={(e) =>
                  onUpdateSettings({ volume: Number.parseFloat(e.target.value) })
                }
                className="mt-4 h-6 w-full accent-amber-600 dark:accent-amber-400"
              />
            </div>
          </div>
        </div>

        {/* Universal Distraction Shield: Apps + Websites + Companion Bridge */}
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                Universal Distraction Shield
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Activates automatically on session start and releases when the
                session ends.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Enable Distraction Shield by default"
              aria-checked={settings.shieldEnabledByDefault}
              onClick={() =>
                onUpdateSettings({
                  shieldEnabledByDefault: !settings.shieldEnabledByDefault,
                })
              }
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                settings.shieldEnabledByDefault
                  ? 'bg-slate-900 dark:bg-amber-500'
                  : 'bg-slate-300 dark:bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                  settings.shieldEnabledByDefault
                    ? 'translate-x-6'
                    : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Honest Platform Enforcement Capability Card */}
          <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-100/60 p-4 dark:border-white/[0.08] dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Current environment:{' '}
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  {platformKind === 'ios'
                    ? 'iPhone / iPad Safari'
                    : platformKind === 'android'
                      ? 'Android Browser'
                      : 'Desktop Browser'}
                </span>
                <span aria-hidden="true"> · </span>
                <span
                  className={
                    companionHealth?.ok
                      ? 'font-medium text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }
                >
                  {companionHealth?.ok
                    ? `Desktop Companion connected (${companionHealth.platform})`
                    : platformKind === 'desktop'
                      ? 'Companion offline — browser guard active'
                      : 'Native companion required for external apps'}
                </span>
              </div>

              {platformKind === 'desktop' && (
                <button
                  type="button"
                  onClick={onRefreshCompanion}
                  disabled={isProbingCompanion}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isProbingCompanion ? 'animate-spin' : ''}`}
                  />
                  <span>Check Bridge</span>
                </button>
              )}
            </div>

            <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Web apps and iPhone Home Screen PWAs cannot terminate other
              installed apps on their own. Connect the Desktop Companion +
              Chromium Extension on laptop, or use the iOS Screen Time / Android
              Accessibility starters for native app blocking.
            </p>
            {companionHealth?.ok &&
              companionHealth.active &&
              companionHealth.hostsApplied === false && (
                <p className="mt-2 text-xs leading-relaxed text-amber-700 dark:text-amber-400">
                  Note: Desktop Companion could not edit the system hosts file
                  ({companionHealth.hostsError || 'permission required'}).
                  Install the Chromium extension or run the companion with
                  elevated permissions for website blocking.
                </p>
              )}
          </div>

          {/* Segmented Shield Sub-Tabs */}
          <div className="mt-5 grid grid-cols-3 gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 dark:border-white/[0.08] dark:bg-white/[0.03]">
            <button
              type="button"
              onClick={() => setShieldTab('apps')}
              className={`min-h-[40px] truncate rounded-lg px-1.5 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                shieldTab === 'apps'
                  ? 'depth-btn-secondary bg-white text-slate-950 dark:bg-white/14 dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Apps ({enabledAppsCount})
            </button>
            <button
              type="button"
              onClick={() => setShieldTab('websites')}
              className={`min-h-[40px] truncate rounded-lg px-1.5 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                shieldTab === 'websites'
                  ? 'depth-btn-secondary bg-white text-slate-950 dark:bg-white/14 dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Websites ({settings.blockedDomains.length})
            </button>
            <button
              type="button"
              onClick={() => setShieldTab('companions')}
              className={`min-h-[40px] truncate rounded-lg px-1.5 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                shieldTab === 'companions'
                  ? 'depth-btn-secondary bg-white text-slate-950 dark:bg-white/14 dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Companions
            </button>
          </div>

          {/* Tab 1: Applications */}
          {shieldTab === 'apps' && (
            <div className="mt-4">
              <ul className="divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/[0.08]">
                {settings.blockedApps.map((app) => (
                  <li
                    key={app.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {app.name}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {companionHealth?.ok
                          ? `Enforced via Desktop Companion (${app.desktopProcesses[0]})`
                          : platformKind === 'ios'
                            ? `Requires iOS Screen Time · ${app.iosHint}`
                            : platformKind === 'android'
                              ? `Requires Android Companion · ${app.androidPackage || 'Custom app'}`
                              : `Requires Desktop Companion (${app.desktopProcesses[0]})`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {app.isCustom && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomApp(app.id)}
                          aria-label={`Remove ${app.name}`}
                          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/10 hover:text-red-600 dark:text-slate-500 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleApp(app.id)}
                        aria-pressed={app.enabled}
                        className={`inline-flex min-h-[36px] min-w-[74px] items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                          app.enabled
                            ? 'border-amber-600/30 bg-amber-500/15 text-amber-800 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300'
                            : 'border-slate-200 text-slate-500 dark:border-white/10 dark:text-slate-400'
                        }`}
                      >
                        {app.enabled && <Check className="h-3 w-3" />}
                        <span>{app.enabled ? 'Selected' : 'Off'}</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              <form
                onSubmit={handleAddCustomApp}
                className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
              >
                <input
                  type="text"
                  value={appNameInput}
                  onChange={(e) => {
                    setAppNameInput(e.target.value);
                    if (appError) setAppError(null);
                  }}
                  placeholder="Custom app name (e.g., Slack)"
                  aria-label="Custom application name"
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-white dark:placeholder:text-slate-500"
                />
                <input
                  type="text"
                  value={appProcessInput}
                  onChange={(e) => setAppProcessInput(e.target.value)}
                  placeholder="Process name (optional)"
                  aria-label="Desktop process name"
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-white dark:placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  className="depth-btn-secondary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-white/12 dark:text-white dark:hover:bg-white/18 transition-colors whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add App</span>
                </button>
              </form>
              {appError && (
                <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                  {appError}
                </p>
              )}
            </div>
          )}

          {/* Tab 2: Websites */}
          {shieldTab === 'websites' && (
            <div className="mt-4">
              <form
                onSubmit={handleAddDomain}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={domainInput}
                  onChange={(e) => {
                    setDomainInput(e.target.value);
                    if (domainError) setDomainError(null);
                  }}
                  placeholder="Add website (e.g., x.com)"
                  aria-label="Add website to Distraction Shield blocklist"
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-white dark:placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  className="depth-btn-secondary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-white/12 dark:text-white dark:hover:bg-white/18 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Site</span>
                </button>
              </form>
              {domainError && (
                <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">
                  {domainError}
                </p>
              )}

              {settings.blockedDomains.length > 0 ? (
                <ul className="mt-4 divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/[0.08]">
                  {settings.blockedDomains.map((domain) => (
                    <li
                      key={domain}
                      className="flex items-center justify-between px-3.5 py-1.5 text-sm"
                    >
                      <span className="truncate font-mono-tabular text-xs text-slate-700 dark:text-slate-200">
                        {domain}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDomain(domain)}
                        aria-label={`Remove ${domain}`}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/10 hover:text-red-600 dark:text-slate-500 dark:hover:text-red-400 transition-colors shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  No websites in your blocklist.
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyHosts}
                  disabled={settings.blockedDomains.length === 0}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>
                    {copiedHosts ? 'Copied hosts rules' : 'Copy hosts rules'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      'focus-hosts.txt',
                      generateHostsBlockExport(settings.blockedDomains),
                      'text/plain'
                    )
                  }
                  disabled={settings.blockedDomains.length === 0}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Hosts file</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      'focus-blocklist.json',
                      generateExtensionBlocklistJson(
                        settings.blockedDomains,
                        settings.blockedApps
                      ),
                      'application/json'
                    )
                  }
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Blocklist JSON</span>
                </button>
              </div>
            </div>
          )}

          {/* Tab 3: Cross-Platform Companions */}
          {shieldTab === 'companions' && (
            <div className="mt-4 space-y-3 text-xs">
              {/* Desktop Companion */}
              <div className="rounded-xl border border-slate-200/80 p-4 dark:border-white/[0.08]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-slate-950 dark:text-white">
                    <Laptop className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <span>Desktop Companion (macOS · Windows · Linux)</span>
                  </div>
                  <span className="text-slate-500 dark:text-slate-400">
                    {companionHealth?.ok ? 'Connected' : 'Bridge at 127.0.0.1:47291'}
                  </span>
                </div>
                <p className="mt-1.5 leading-relaxed text-slate-500 dark:text-slate-400">
                  Runs locally on port 47291 to enforce desktop app termination
                  and temporary hosts blocking strictly during active Focus
                  sessions, releasing automatically on completion.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'focus-companion.mjs',
                        DESKTOP_COMPANION_SOURCE,
                        'text/javascript'
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download focus-companion.mjs</span>
                  </button>
                </div>
              </div>

              {/* Chromium MV3 Browser Extension */}
              <div className="rounded-xl border border-slate-200/80 p-4 dark:border-white/[0.08]">
                <div className="flex items-center gap-2 font-semibold text-slate-950 dark:text-white">
                  <Globe className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span>Chromium Extension (Manifest V3)</span>
                </div>
                <p className="mt-1.5 leading-relaxed text-slate-500 dark:text-slate-400">
                  Uses declarativeNetRequest dynamic rules synced with the local
                  bridge so websites are blocked across all browser tabs only
                  while focusing.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'manifest.json',
                        generateChromiumExtensionManifest(),
                        'application/json'
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>manifest.json</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'background.js',
                        generateChromiumExtensionBackground(
                          settings.blockedDomains
                        ),
                        'text/javascript'
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>background.js</span>
                  </button>
                </div>
              </div>

              {/* iOS & Android Native Starters */}
              <div className="rounded-xl border border-slate-200/80 p-4 dark:border-white/[0.08]">
                <div className="flex items-center gap-2 font-semibold text-slate-950 dark:text-white">
                  <Smartphone className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span>iOS Screen Time &amp; Android Native Starters</span>
                </div>
                <p className="mt-1.5 leading-relaxed text-slate-500 dark:text-slate-400">
                  iOS shielding requires a native Swift wrapper authorized with
                  Apple FamilyControls, ManagedSettings, and DeviceActivity on a
                  physical iOS device. Android blocking requires an installed
                  AccessibilityService companion.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'FocusScreenTimeShield.swift',
                        IOS_SCREENTIME_STARTER_SOURCE,
                        'text/plain'
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>iOS Swift Starter</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'FocusBlockerService.kt',
                        ANDROID_COMPANION_STARTER_SOURCE,
                        'text/plain'
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Android Kotlin Starter</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Install / Home Screen PWA */}
        <div className="flex flex-col gap-3 p-5 sm:p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
              App Installation
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Use FOCUS offline from your iPhone Home Screen or desktop.
            </p>
          </div>
          <PWAInstallButton />
        </div>

        {/* Local Data Reset */}
        <div className="flex flex-col gap-3 p-5 sm:p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
              Local data
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Clear all saved sessions and reset preferences on this device.
            </p>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[44px] self-start sm:self-auto rounded-xl border border-red-500/30 px-4 py-2 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400 transition-colors whitespace-nowrap"
            >
              Reset all data
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 dark:border-white/10 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  onResetAllData();
                }}
                className="min-h-[44px] rounded-xl bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700"
              >
                Confirm Reset
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

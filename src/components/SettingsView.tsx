import { useEffect, useRef, useState } from 'react';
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
  Upload,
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
  onGetBackupJson: () => string;
  onRestoreBackupJson: (raw: string) => Promise<{ ok: boolean; error?: string }>;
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
  onGetBackupJson,
  onRestoreBackupJson,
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
  const [backupError, setBackupError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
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

  const handleDownloadCompanionStarter = async (
    filename: string,
    exportKey:
      | 'DESKTOP_COMPANION_SOURCE'
      | 'IOS_LIVE_ACTIVITY_BUNDLE_SOURCE'
      | 'IOS_SCREENTIME_STARTER_SOURCE'
      | 'ANDROID_COMPANION_STARTER_SOURCE'
      | 'ANDROID_MANIFEST_SOURCE',
    mimeType: string
  ) => {
    const starters = await import('../utils/companionStarters');
    downloadTextFile(filename, starters[exportKey], mimeType);
  };

  const handleImportBackupFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = await onRestoreBackupJson(text);
      if (!result.ok) {
        setBackupError(result.error || 'Could not restore backup file.');
      } else {
        setBackupError(null);
      }
    } catch {
      setBackupError('Could not read the selected file.');
    }
  };

  const enabledAppsCount = settings.blockedApps.filter((a) => a.enabled).length;

  return (
    <section className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-8 sm:py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-[#17191F] dark:text-[#F5F6F8]">
        Settings
      </h1>
      <p className="mt-1 text-sm text-[#474D5C] dark:text-[#A6ADBB]">
        Timer defaults, theme, backups, and cross-platform distraction shielding.
      </p>

      <div className="glass-surface mt-6 divide-y divide-[#17191F]/10 rounded-[26px] dark:divide-white/[0.06]">
        {/* Durations */}
        <div className="p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-[#17191F] dark:text-[#F5F6F8]">
            Durations
          </h2>

          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-default-duration"
                className="block text-xs font-medium text-[#474D5C] dark:text-[#A6ADBB]"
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
                        ? 'border-[#17191F] bg-[#17191F] text-[#F5F6F8] dark:border-[#F5C542]/60 dark:bg-[#F5C542] dark:text-[#17191F]'
                        : 'border-[#17191F]/12 text-[#474D5C] hover:text-[#17191F] dark:border-white/12 dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8]'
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
                  className="min-h-[44px] w-20 rounded-xl border border-[#17191F]/12 bg-white px-3 py-2 font-mono-tabular text-base sm:text-xs text-[#17191F] dark:border-white/12 dark:bg-[#17191F]/70 dark:text-[#F5F6F8]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="settings-break-duration"
                className="block text-xs font-medium text-[#474D5C] dark:text-[#A6ADBB]"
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
                        ? 'border-[#17191F] bg-[#17191F] text-[#F5F6F8] dark:border-[#F5C542]/60 dark:bg-[#F5C542] dark:text-[#17191F]'
                        : 'border-[#17191F]/12 text-[#474D5C] hover:text-[#17191F] dark:border-white/12 dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8]'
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
                  className="min-h-[44px] w-20 rounded-xl border border-[#17191F]/12 bg-white px-3 py-2 font-mono-tabular text-base sm:text-xs text-[#17191F] dark:border-white/12 dark:bg-[#17191F]/70 dark:text-[#F5F6F8]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Theme */}
        <div className="flex flex-col gap-3 p-5 sm:p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#17191F] dark:text-[#F5F6F8]">
              Theme
            </h2>
            <p className="mt-0.5 text-xs text-[#636A7B] dark:text-[#A6ADBB]">
              Deep Graphite or Clean Light architectural surface
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-1 rounded-xl border border-[#17191F]/10 bg-[#EAECEF]/85 p-1 dark:border-white/[0.08] dark:bg-white/[0.04]">
            {(['dark', 'light'] as ThemeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdateSettings({ theme: mode })}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  settings.theme === mode
                    ? 'depth-btn-secondary bg-white text-[#17191F] dark:bg-[#F5C542]/18 dark:text-[#F5C542]'
                    : 'text-[#474D5C] hover:text-[#17191F] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8]'
                }`}
              >
                {mode === 'dark' ? 'Graphite Dark' : 'Clean Light'}
              </button>
            ))}
          </div>
        </div>

        {/* Optional Ambient Sound */}
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[#17191F] dark:text-[#F5F6F8]">
                Ambient Sound
              </h2>
              <p className="mt-0.5 text-xs text-[#636A7B] dark:text-[#A6ADBB]">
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
                  ? 'bg-[#17191F] dark:bg-[#F5C542]'
                  : 'bg-[#17191F]/20 dark:bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white dark:bg-[#17191F] transition-transform ${
                  settings.soundEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-ambient-type"
                className="block text-xs font-medium text-[#474D5C] dark:text-[#A6ADBB]"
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
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#17191F]/12 bg-white px-3 text-base sm:text-sm text-[#17191F] dark:border-white/12 dark:bg-[#1E2129] dark:text-[#F5F6F8]"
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
                className="block text-xs font-medium text-[#474D5C] dark:text-[#A6ADBB]"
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
                className="mt-4 h-6 w-full accent-[#17191F] dark:accent-[#F5C542]"
              />
            </div>
          </div>
        </div>

        {/* Universal Distraction Shield: Apps + Websites + Companion Bridge */}
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[#17191F] dark:text-[#F5F6F8]">
                Universal Distraction Shield
              </h2>
              <p className="mt-0.5 text-xs text-[#636A7B] dark:text-[#A6ADBB]">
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
                  ? 'bg-[#17191F] dark:bg-[#F5C542]'
                  : 'bg-[#17191F]/20 dark:bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white dark:bg-[#17191F] transition-transform ${
                  settings.shieldEnabledByDefault
                    ? 'translate-x-6'
                    : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Honest Platform Enforcement Capability Card */}
          <div className="mt-4 rounded-2xl border border-[#17191F]/10 bg-[#EAECEF]/65 p-4 dark:border-white/[0.08] dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <span className="font-semibold text-[#17191F] dark:text-[#F5F6F8]">
                  Current environment:{' '}
                </span>
                <span className="text-[#474D5C] dark:text-[#A6ADBB]">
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
                      ? 'font-medium text-[#0D6E8D] dark:text-[#69C8E8]'
                      : 'font-medium text-[#8A6400] dark:text-[#F5C542]'
                  }
                >
                  {companionHealth?.ok
                    ? `Desktop Companion connected (${companionHealth.platform})`
                    : platformKind === 'desktop'
                      ? 'Companion offline — browser guard active'
                      : 'Native companion required for external apps & lock-screen timer'}
                </span>
              </div>

              {platformKind === 'desktop' && (
                <button
                  type="button"
                  onClick={onRefreshCompanion}
                  disabled={isProbingCompanion}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#17191F]/12 bg-white px-2.5 py-1 text-xs font-medium text-[#17191F] hover:bg-white/80 dark:border-white/12 dark:bg-white/[0.06] dark:text-[#F5F6F8]"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isProbingCompanion ? 'animate-spin' : ''}`}
                  />
                  <span>Check Bridge</span>
                </button>
              )}
            </div>

            <p className="mt-2 text-xs leading-relaxed text-[#636A7B] dark:text-[#A6ADBB]">
              Browser PWAs cannot block external native apps or draw OS lock-screen
              Live Activities on their own. Connect the Desktop Companion + Chromium
              Extension on laptop, or build the native iOS Live Activity + Screen Time
              and Android Foreground Service + Accessibility modules below.
            </p>
            {companionHealth?.ok &&
              companionHealth.active &&
              companionHealth.hostsApplied === false && (
                <p className="mt-2 text-xs leading-relaxed text-[#8A6400] dark:text-[#F5C542]">
                  Note: Desktop Companion could not edit the system hosts file
                  ({companionHealth.hostsError || 'permission required'}).
                  Install the Chromium extension or run the companion with
                  elevated permissions for website blocking.
                </p>
              )}
          </div>

          {/* Segmented Shield Sub-Tabs */}
          <div className="mt-5 grid grid-cols-3 gap-1 rounded-xl border border-[#17191F]/10 bg-[#EAECEF]/85 p-1 dark:border-white/[0.08] dark:bg-white/[0.04]">
            <button
              type="button"
              onClick={() => setShieldTab('apps')}
              className={`min-h-[40px] truncate rounded-lg px-1.5 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                shieldTab === 'apps'
                  ? 'depth-btn-secondary bg-white text-[#17191F] dark:bg-[#F5C542]/18 dark:text-[#F5C542]'
                  : 'text-[#474D5C] hover:text-[#17191F] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8]'
              }`}
            >
              Apps ({enabledAppsCount})
            </button>
            <button
              type="button"
              onClick={() => setShieldTab('websites')}
              className={`min-h-[40px] truncate rounded-lg px-1.5 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                shieldTab === 'websites'
                  ? 'depth-btn-secondary bg-white text-[#17191F] dark:bg-[#F5C542]/18 dark:text-[#F5C542]'
                  : 'text-[#474D5C] hover:text-[#17191F] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8]'
              }`}
            >
              Websites ({settings.blockedDomains.length})
            </button>
            <button
              type="button"
              onClick={() => setShieldTab('companions')}
              className={`min-h-[40px] truncate rounded-lg px-1.5 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                shieldTab === 'companions'
                  ? 'depth-btn-secondary bg-white text-[#17191F] dark:bg-[#F5C542]/18 dark:text-[#F5C542]'
                  : 'text-[#474D5C] hover:text-[#17191F] dark:text-[#A6ADBB] dark:hover:text-[#F5F6F8]'
              }`}
            >
              Companions
            </button>
          </div>

          {/* Tab 1: Applications */}
          {shieldTab === 'apps' && (
            <div className="mt-4">
              <ul className="divide-y divide-[#17191F]/10 rounded-xl border border-[#17191F]/10 dark:divide-white/[0.06] dark:border-white/[0.08]">
                {settings.blockedApps.map((app) => (
                  <li
                    key={app.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#17191F] dark:text-[#F5F6F8]">
                        {app.name}
                      </p>
                      <p className="truncate text-[11px] text-[#636A7B] dark:text-[#A6ADBB]">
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
                          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-[#636A7B] hover:bg-red-500/10 hover:text-red-600 dark:text-[#7C8494] dark:hover:text-red-400"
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
                            ? 'border-[#8A6400]/30 bg-[#F5C542]/20 text-[#8A6400] dark:border-[#F5C542]/35 dark:bg-[#F5C542]/15 dark:text-[#F5C542]'
                            : 'border-[#17191F]/12 text-[#636A7B] dark:border-white/12 dark:text-[#A6ADBB]'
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
                  className="min-h-[44px] rounded-xl border border-[#17191F]/12 bg-white px-3.5 text-base sm:text-sm text-[#17191F] placeholder:text-[#7C8494] focus:border-[#0D6E8D] focus:outline-none dark:border-white/12 dark:bg-[#17191F]/70 dark:text-[#F5F6F8] dark:placeholder:text-[#7C8494]"
                />
                <input
                  type="text"
                  value={appProcessInput}
                  onChange={(e) => setAppProcessInput(e.target.value)}
                  placeholder="Process name (optional)"
                  aria-label="Desktop process name"
                  className="min-h-[44px] rounded-xl border border-[#17191F]/12 bg-white px-3.5 text-base sm:text-sm text-[#17191F] placeholder:text-[#7C8494] focus:border-[#0D6E8D] focus:outline-none dark:border-white/12 dark:bg-[#17191F]/70 dark:text-[#F5F6F8] dark:placeholder:text-[#7C8494]"
                />
                <button
                  type="submit"
                  className="depth-btn-secondary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#17191F] px-4 py-2 text-xs font-medium text-[#F5F6F8] hover:opacity-90 dark:bg-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/18 transition-colors whitespace-nowrap"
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
                  className="min-h-[44px] flex-1 rounded-xl border border-[#17191F]/12 bg-white px-3.5 text-base sm:text-sm text-[#17191F] placeholder:text-[#7C8494] focus:border-[#0D6E8D] focus:outline-none dark:border-white/12 dark:bg-[#17191F]/70 dark:text-[#F5F6F8] dark:placeholder:text-[#7C8494]"
                />
                <button
                  type="submit"
                  className="depth-btn-secondary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#17191F] px-4 py-2 text-xs font-medium text-[#F5F6F8] hover:opacity-90 dark:bg-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/18 transition-colors whitespace-nowrap shrink-0"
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
                <ul className="mt-4 divide-y divide-[#17191F]/10 rounded-xl border border-[#17191F]/10 dark:divide-white/[0.06] dark:border-white/[0.08]">
                  {settings.blockedDomains.map((domain) => (
                    <li
                      key={domain}
                      className="flex items-center justify-between px-3.5 py-1.5 text-sm"
                    >
                      <span className="truncate font-mono-tabular text-xs text-[#17191F] dark:text-[#F5F6F8]">
                        {domain}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDomain(domain)}
                        aria-label={`Remove ${domain}`}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#636A7B] hover:bg-red-500/10 hover:text-red-600 dark:text-[#7C8494] dark:hover:text-red-400 transition-colors shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-[#636A7B] dark:text-[#A6ADBB]">
                  No websites in your blocklist.
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyHosts}
                  disabled={settings.blockedDomains.length === 0}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#17191F]/12 px-3.5 py-2 text-xs font-medium text-[#17191F] hover:bg-black/5 disabled:opacity-40 dark:border-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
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
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#17191F]/12 px-3.5 py-2 text-xs font-medium text-[#17191F] hover:bg-black/5 disabled:opacity-40 dark:border-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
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
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#17191F]/12 px-3.5 py-2 text-xs font-medium text-[#17191F] hover:bg-black/5 dark:border-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap"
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
              <div className="rounded-xl border border-[#17191F]/10 p-4 dark:border-white/[0.08]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-[#17191F] dark:text-[#F5F6F8]">
                    <Laptop className="h-4 w-4 text-[#8A6400] dark:text-[#F5C542]" />
                    <span>Desktop Companion (macOS · Windows · Linux)</span>
                  </div>
                  <span className="text-[#636A7B] dark:text-[#A6ADBB]">
                    {companionHealth?.ok
                      ? 'Connected'
                      : 'Bridge at 127.0.0.1:47291'}
                  </span>
                </div>
                <p className="mt-1.5 leading-relaxed text-[#636A7B] dark:text-[#A6ADBB]">
                  Runs locally on port 47291 with crash-state recovery, pause/resume
                  sync, process enforcement, and temporary hosts blocking strictly
                  during active sessions.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleDownloadCompanionStarter(
                        'focus-companion.mjs',
                        'DESKTOP_COMPANION_SOURCE',
                        'text/javascript'
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#17191F]/12 px-3 py-1.5 font-medium text-[#17191F] hover:bg-black/5 dark:border-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/[0.06]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download focus-companion.mjs</span>
                  </button>
                </div>
              </div>

              {/* Chromium MV3 Browser Extension */}
              <div className="rounded-xl border border-[#17191F]/10 p-4 dark:border-white/[0.08]">
                <div className="flex items-center gap-2 font-semibold text-[#17191F] dark:text-[#F5F6F8]">
                  <Globe className="h-4 w-4 text-[#0D6E8D] dark:text-[#69C8E8]" />
                  <span>Chromium Extension (Manifest V3)</span>
                </div>
                <p className="mt-1.5 leading-relaxed text-[#636A7B] dark:text-[#A6ADBB]">
                  Syncs declarativeNetRequest rules with the Desktop Companion,
                  clears rules automatically on pause/stop/expiry, and shows an
                  active toolbar badge.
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
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#17191F]/12 px-3 py-1.5 font-medium text-[#17191F] hover:bg-black/5 dark:border-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/[0.06]"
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
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#17191F]/12 px-3 py-1.5 font-medium text-[#17191F] hover:bg-black/5 dark:border-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/[0.06]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>background.js</span>
                  </button>
                </div>
              </div>

              {/* iOS & Android Native Modules */}
              <div className="rounded-xl border border-[#17191F]/10 p-4 dark:border-white/[0.08]">
                <div className="flex items-center gap-2 font-semibold text-[#17191F] dark:text-[#F5F6F8]">
                  <Smartphone className="h-4 w-4 text-[#8A6400] dark:text-[#F5C542]" />
                  <span>
                    Native iOS (Live Activity + Screen Time) &amp; Android (Foreground Service + Accessibility)
                  </span>
                </div>
                <p className="mt-1.5 leading-relaxed text-[#636A7B] dark:text-[#A6ADBB]">
                  Native companions deliver Lock-Screen live countdowns, Dynamic Island
                  interactive controls, Foreground Service chronometers, and OS-level
                  application shielding on physical iOS and Android devices.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleDownloadCompanionStarter(
                        'FocusLiveActivityBundle.swift',
                        'IOS_LIVE_ACTIVITY_BUNDLE_SOURCE',
                        'text/plain'
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#17191F]/12 px-3 py-1.5 font-medium text-[#17191F] hover:bg-black/5 dark:border-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/[0.06]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>iOS Live Activity + Intents</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleDownloadCompanionStarter(
                        'FocusScreenTimeShield.swift',
                        'IOS_SCREENTIME_STARTER_SOURCE',
                        'text/plain'
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#17191F]/12 px-3 py-1.5 font-medium text-[#17191F] hover:bg-black/5 dark:border-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/[0.06]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>iOS Screen Time Shield</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleDownloadCompanionStarter(
                        'FocusAndroidCompanion.kt',
                        'ANDROID_COMPANION_STARTER_SOURCE',
                        'text/plain'
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#17191F]/12 px-3 py-1.5 font-medium text-[#17191F] hover:bg-black/5 dark:border-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/[0.06]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Android Kotlin Module</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleDownloadCompanionStarter(
                        'AndroidManifest.xml',
                        'ANDROID_MANIFEST_SOURCE',
                        'application/xml'
                      )
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#17191F]/12 px-3 py-1.5 font-medium text-[#17191F] hover:bg-black/5 dark:border-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/[0.06]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>AndroidManifest.xml</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Install / Home Screen PWA */}
        <div className="flex flex-col gap-3 p-5 sm:p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#17191F] dark:text-[#F5F6F8]">
              App Installation
            </h2>
            <p className="mt-0.5 text-xs text-[#636A7B] dark:text-[#A6ADBB]">
              Use FOCUS offline from your iPhone Home Screen or desktop.
            </p>
          </div>
          <PWAInstallButton />
        </div>

        {/* Local Data Backup & Reset */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#17191F] dark:text-[#F5F6F8]">
                Local data &amp; backup
              </h2>
              <p className="mt-0.5 text-xs text-[#636A7B] dark:text-[#A6ADBB]">
                Export or restore your local sessions and preferences as JSON.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `focus-backup-${new Date().toISOString().slice(0, 10)}.json`,
                    onGetBackupJson(),
                    'application/json'
                  )
                }
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#17191F]/12 px-3.5 py-2 text-xs font-medium text-[#17191F] hover:bg-black/5 dark:border-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/[0.06] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export JSON</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => void handleImportBackupFile(e)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#17191F]/12 px-3.5 py-2 text-xs font-medium text-[#17191F] hover:bg-black/5 dark:border-white/12 dark:text-[#F5F6F8] dark:hover:bg-white/[0.06] whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import JSON</span>
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[42px] rounded-xl border border-red-500/30 px-3.5 py-2 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400 transition-colors whitespace-nowrap"
                >
                  Reset all data
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[42px] rounded-xl border border-[#17191F]/12 px-3.5 py-2 text-xs font-medium text-[#474D5C] dark:border-white/12 dark:text-[#A6ADBB]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmReset(false);
                      onResetAllData();
                    }}
                    className="min-h-[42px] rounded-xl bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700"
                  >
                    Confirm Reset
                  </button>
                </div>
              )}
            </div>
          </div>

          {backupError && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {backupError}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

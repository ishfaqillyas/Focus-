import { BlockedAppTarget } from '../types/focus';

export function normalizeDomain(input: string): string | null {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;

  let host = trimmed
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .split(':')[0];

  host = host.trim();
  if (!host || !host.includes('.') || /\s/.test(host)) {
    return null;
  }
  return host;
}

export function generateHostsBlockExport(domains: string[]): string {
  const lines = [
    '# FOCUS Distraction Shield — Temporary Focus Blocklist',
    '# Append inside /etc/hosts (macOS/Linux) or C:\\Windows\\System32\\drivers\\etc\\hosts while focusing',
    '',
  ];
  for (const domain of domains) {
    lines.push(`127.0.0.1 ${domain}`);
    lines.push(`127.0.0.1 www.${domain}`);
  }
  return lines.join('\n');
}

export function generateExtensionBlocklistJson(
  domains: string[],
  apps: BlockedAppTarget[] = []
): string {
  const enabledApps = apps.filter((a) => a.enabled);
  return JSON.stringify(
    {
      name: 'FOCUS Universal Distraction Shield',
      exportedAt: new Date().toISOString(),
      blockedDomains: domains,
      urlPatterns: domains.map((d) => `*://*.${d}/*`),
      blockedApps: enabledApps.map((a) => ({
        name: a.name,
        desktopProcesses: a.desktopProcesses,
        androidPackage: a.androidPackage,
      })),
    },
    null,
    2
  );
}

export function generateChromiumExtensionManifest(): string {
  return JSON.stringify(
    {
      manifest_version: 3,
      name: 'FOCUS Distraction Shield',
      version: '1.2.0',
      description:
        'Blocks distracting websites strictly while a running FOCUS session is active via the local FOCUS companion bridge.',
      permissions: ['declarativeNetRequest', 'alarms'],
      host_permissions: ['http://127.0.0.1:47291/*', 'http://localhost:47291/*'],
      background: {
        service_worker: 'background.js',
      },
    },
    null,
    2
  );
}

export function generateChromiumExtensionBackground(domains: string[]): string {
  const fallbackDomains = JSON.stringify(domains);
  return `// FOCUS Distraction Shield — Chromium MV3 Service Worker
// Syncs automatically with the FOCUS Desktop Companion Bridge (http://127.0.0.1:47291)
const BRIDGE_URL = 'http://127.0.0.1:47291/health';
const FALLBACK_DOMAINS = ${fallbackDomains};

async function syncBlockingRules() {
  let domainsToBlock = [];
  try {
    const res = await fetch(BRIDGE_URL);
    if (res.ok) {
      const state = await res.json();
      const notExpired = !state.targetEndAt || Date.now() < state.targetEndAt;
      if (state.active && !state.paused && notExpired) {
        domainsToBlock = Array.isArray(state.domains)
          ? state.domains
          : FALLBACK_DOMAINS;
      }
    }
  } catch {
    domainsToBlock = [];
  }

  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.map((r) => r.id);
  const addRules = domainsToBlock.map((domain, index) => ({
    id: index + 1,
    priority: 1,
    action: { type: 'block' },
    condition: {
      urlFilter: '||' + domain + '^',
      resourceTypes: ['main_frame', 'sub_frame']
    }
  }));

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds,
    addRules
  });

  if (chrome.action && chrome.action.setBadgeText) {
    await chrome.action.setBadgeText({
      text: addRules.length > 0 ? 'ON' : ''
    });
    if (addRules.length > 0 && chrome.action.setBadgeBackgroundColor) {
      await chrome.action.setBadgeBackgroundColor({ color: '#F5C542' });
    }
  }
}

chrome.alarms.create('focus-shield-sync', { periodInMinutes: 0.25 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'focus-shield-sync') void syncBlockingRules();
});
chrome.runtime.onInstalled.addListener(() => void syncBlockingRules());
chrome.runtime.onStartup.addListener(() => void syncBlockingRules());
void syncBlockingRules();
`;
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

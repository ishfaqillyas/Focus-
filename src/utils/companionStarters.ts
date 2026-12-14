export const DESKTOP_COMPANION_SOURCE = `#!/usr/bin/env node
// FOCUS Desktop Companion Bridge (http://127.0.0.1:47291)
// Run locally with: node focus-companion.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import { execFile } from 'node:child_process';

const PORT = Number.parseInt(process.env.FOCUS_COMPANION_PORT || '47291', 10) || 47291;
const MAX_BODY_BYTES = 256 * 1024;
const MARKER_START = '# >>> FOCUS DISTRACTION SHIELD START >>>';
const MARKER_END = '# <<< FOCUS DISTRACTION SHIELD END <<<';
const HOSTS_PATH =
  process.env.FOCUS_COMPANION_HOSTS ||
  (process.platform === 'win32'
    ? 'C:\\\\Windows\\\\System32\\\\drivers\\\\etc\\\\hosts'
    : '/etc/hosts');

let activeState = {
  active: false,
  sessionId: null,
  focusName: '',
  targetEndAt: null,
  domains: [],
  appNames: [],
  desktopProcesses: [],
  hostsApplied: false,
  hostsError: null,
};
let expiryTimer = null;
let appWatchInterval = null;

function stripHostsBlock(raw) {
  const pattern = new RegExp(
    '\\\\r?\\\\n?' + MARKER_START + '[\\\\s\\\\S]*?' + MARKER_END + '\\\\r?\\\\n?',
    'g'
  );
  return raw.replace(pattern, '');
}

function clearHostsBlock() {
  try {
    const raw = fs.readFileSync(HOSTS_PATH, 'utf8');
    if (!raw.includes(MARKER_START)) return { cleared: true, error: null };
    fs.writeFileSync(HOSTS_PATH, stripHostsBlock(raw), 'utf8');
    return { cleared: true, error: null };
  } catch (err) {
    return { cleared: false, error: err instanceof Error ? err.message : 'Unable to clear hosts file.' };
  }
}

function deactivateShield() {
  if (expiryTimer) clearTimeout(expiryTimer);
  if (appWatchInterval) clearInterval(appWatchInterval);
  expiryTimer = null;
  appWatchInterval = null;
  const cleanup = clearHostsBlock();
  activeState = {
    active: false, sessionId: null, focusName: '', targetEndAt: null,
    domains: [], appNames: [], desktopProcesses: [], hostsApplied: false, hostsError: cleanup.error
  };
  return cleanup;
}

function enforceApps(processes) {
  for (const proc of processes) {
    if (!proc || /[^a-zA-Z0-9._ -]/.test(proc)) continue;
    if (process.platform === 'win32') execFile('taskkill', ['/IM', proc, '/F'], () => {});
    else execFile('pkill', ['-x', proc], () => {});
  }
}

function buildHealth() {
  return {
    ok: true, version: '1.1.0', platform: process.platform,
    active: activeState.active, blockedDomainsCount: activeState.domains.length,
    blockedAppsCount: activeState.appNames.length, processesWatched: activeState.desktopProcesses.length,
    domains: activeState.domains, targetEndAt: activeState.targetEndAt,
    hostsApplied: activeState.hostsApplied, hostsError: activeState.hostsError,
  };
}

function activateShield(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Request body must be a JSON object.');
  }
  deactivateShield();
  const domains = Array.isArray(payload.domains)
    ? Array.from(new Set(payload.domains.filter((d) => typeof d === 'string').map((d) => d.trim().toLowerCase()).filter((d) => d && !/\\\\s/.test(d) && d.includes('.'))))
    : [];
  const appNames = Array.isArray(payload.appNames) ? payload.appNames.filter((a) => typeof a === 'string').map((a) => a.trim()).filter(Boolean) : [];
  const desktopProcesses = Array.isArray(payload.desktopProcesses) ? payload.desktopProcesses.filter((p) => typeof p === 'string').map((p) => p.trim()).filter(Boolean) : [];
  const targetEndAt = typeof payload.targetEndAt === 'number' && Number.isFinite(payload.targetEndAt) ? payload.targetEndAt : null;

  let hostsApplied = true;
  let hostsError = null;
  if (domains.length > 0) {
    try {
      const cleaned = stripHostsBlock(fs.readFileSync(HOSTS_PATH, 'utf8'));
      const lines = ['', MARKER_START, ...domains.flatMap((d) => ['127.0.0.1 ' + d, '127.0.0.1 www.' + d]), MARKER_END, ''];
      fs.writeFileSync(HOSTS_PATH, cleaned + lines.join(os.EOL), 'utf8');
    } catch (err) {
      hostsApplied = false;
      hostsError = err instanceof Error ? err.message : 'Unable to write hosts file.';
    }
  }

  activeState = {
    active: true,
    sessionId: typeof payload.sessionId === 'string' ? payload.sessionId : null,
    focusName: typeof payload.focusName === 'string' && payload.focusName.trim() ? payload.focusName.trim() : 'Deep Work',
    targetEndAt, domains, appNames, desktopProcesses, hostsApplied, hostsError,
  };

  if (desktopProcesses.length > 0) {
    enforceApps(desktopProcesses);
    appWatchInterval = setInterval(() => {
      if (activeState.targetEndAt && Date.now() >= activeState.targetEndAt) return deactivateShield();
      enforceApps(activeState.desktopProcesses);
    }, 3000);
  }
  if (targetEndAt && targetEndAt > Date.now()) {
    expiryTimer = setTimeout(deactivateShield, targetEndAt - Date.now());
  }
  return buildHealth();
}

http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname;
  if (req.method === 'GET' && pathname === '/health') {
    if (activeState.active && activeState.targetEndAt && Date.now() >= activeState.targetEndAt) deactivateShield();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(buildHealth()));
  }
  if (req.method === 'POST' && pathname === '/shield/activate') {
    const chunks = [];
    let bytes = 0;
    let aborted = false;
    req.on('data', (c) => {
      bytes += c.length;
      if (bytes > MAX_BODY_BYTES) {
        aborted = true;
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Payload too large' }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (aborted) return;
      try {
        const health = activateShield(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(health));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Invalid JSON payload' }));
      }
    });
    return;
  }
  if (req.method === 'POST' && pathname === '/shield/deactivate') {
    const cleanup = deactivateShield();
    if (!cleanup.cleared) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, active: false, error: cleanup.error }));
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(buildHealth()));
  }
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'Not found' }));
}).listen(PORT, '127.0.0.1');
`;

export const IOS_SCREENTIME_STARTER_SOURCE = `// FOCUS iOS Screen Time Companion Starter (Swift / iOS 16+)
// Requires FamilyControls capability (com.apple.developer.family-controls) & physical iOS device
import SwiftUI
import FamilyControls
import ManagedSettings
import DeviceActivity

@MainActor
final class FocusScreenTimeManager: ObservableObject {
    @Published var isAuthorized = false
    @Published var selection = FamilyActivitySelection()
    private let store = ManagedSettingsStore()
    private let activityCenter = DeviceActivityCenter()

    func requestAuthorization() async throws {
        try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
        isAuthorized = (AuthorizationCenter.shared.authorizationStatus == .approved)
    }

    func activateFocusShield(durationMinutes: Int) {
        guard isAuthorized else { return }
        store.shield.applications = selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
        store.shield.webDomains = selection.webDomainTokens.isEmpty ? nil : selection.webDomainTokens
        let now = Calendar.current.dateComponents([.hour, .minute, .second], from: Date())
        let end = Calendar.current.dateComponents([.hour, .minute, .second], from: Date().addingTimeInterval(TimeInterval(durationMinutes * 60)))
        let schedule = DeviceActivitySchedule(intervalStart: now, intervalEnd: end, repeats: false)
        try? activityCenter.startMonitoring(DeviceActivityName("focus.session"), during: schedule)
    }

    func deactivateFocusShield() {
        store.shield.applications = nil
        store.shield.webDomains = nil
        store.clearAllSettings()
        activityCenter.stopMonitoring([DeviceActivityName("focus.session")])
    }
}
`;

export const ANDROID_COMPANION_STARTER_SOURCE = `// FOCUS Android Companion Starter (Kotlin / AccessibilityService)
package app.focus.companion

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent

class FocusBlockerService : AccessibilityService() {
    @Volatile private var shieldActive = false
    @Volatile private var blockedPackages = setOf(
        "com.google.android.youtube",
        "com.instagram.android",
        "com.zhiliaoapp.musically",
        "com.facebook.katana",
        "com.reddit.frontpage"
    )

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (!shieldActive || event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return
        if (blockedPackages.contains(pkg)) {
            performGlobalAction(GLOBAL_ACTION_HOME)
        }
    }

    override fun onInterrupt() {}
}
`;

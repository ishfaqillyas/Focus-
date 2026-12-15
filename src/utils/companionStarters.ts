// Auto-synced companion starter sources exported for offline download in SettingsView
export const DESKTOP_COMPANION_SOURCE = `#!/usr/bin/env node
/**
 * FOCUS Desktop Companion Bridge (macOS / Windows / Linux)
 * Listens on http://127.0.0.1:47291 and syncs active Focus sessions from the FOCUS web app.
 * - Automatically activates temporary hosts & process blocking when Focus Mode starts.
 * - Supports pause / resume synchronization without losing session context.
 * - Persists state to disk to automatically recover & clean stale hosts entries after crashes.
 * - Honestly reports hosts-file permission failures instead of hiding them.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';

const parsedPort = Number.parseInt(process.env.FOCUS_COMPANION_PORT || '47291', 10);
const PORT = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 47291;
const MAX_BODY_BYTES = 256 * 1024;
const MARKER_START = '# >>> FOCUS DISTRACTION SHIELD START >>>';
const MARKER_END = '# <<< FOCUS DISTRACTION SHIELD END <<<';

const HOSTS_PATH =
  process.env.FOCUS_COMPANION_HOSTS ||
  (process.platform === 'win32'
    ? 'C:\\\\Windows\\\\System32\\\\drivers\\\\etc\\\\hosts'
    : '/etc/hosts');

const STATE_PATH =
  process.env.FOCUS_COMPANION_STATE ||
  path.join(os.homedir(), '.focus-companion-state.json');

let activeState = {
  active: false,
  paused: false,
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

function isOriginAllowed(originHeader) {
  if (!originHeader) return true;
  try {
    const extra = (process.env.FOCUS_ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (extra.includes(originHeader)) return true;

    if (
      originHeader.startsWith('chrome-extension://') ||
      originHeader.startsWith('moz-extension://')
    ) {
      return true;
    }

    const parsed = new URL(originHeader);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.run.app') ||
      host.endsWith('.vercel.app')
    );
  } catch {
    return false;
  }
}

function saveStateToDisk() {
  try {
    if (!activeState.active) {
      if (fs.existsSync(STATE_PATH)) {
        fs.unlinkSync(STATE_PATH);
      }
      return;
    }
    fs.writeFileSync(
      STATE_PATH,
      JSON.stringify({
        version: 2,
        updatedAt: Date.now(),
        ...activeState,
      }),
      'utf8'
    );
  } catch {
    // Non-fatal if state path is read-only
  }
}

function stripHostsBlock(raw) {
  let result = raw;
  while (true) {
    const startIdx = result.indexOf(MARKER_START);
    if (startIdx === -1) break;
    const endIdx = result.indexOf(MARKER_END, startIdx + MARKER_START.length);
    if (endIdx === -1) break;

    let sliceStart = startIdx;
    if (sliceStart > 0 && result[sliceStart - 1] === '\\n') {
      sliceStart -= 1;
      if (sliceStart > 0 && result[sliceStart - 1] === '\\r') {
        sliceStart -= 1;
      }
    }

    let sliceEnd = endIdx + MARKER_END.length;
    if (result[sliceEnd] === '\\r') sliceEnd += 1;
    if (result[sliceEnd] === '\\n') sliceEnd += 1;

    result = result.slice(0, sliceStart) + result.slice(sliceEnd);
  }
  return result;
}

function applyHostsBlock(domains) {
  if (!domains.length) return { applied: true, error: null };
  try {
    const raw = fs.readFileSync(HOSTS_PATH, 'utf8');
    const cleaned = stripHostsBlock(raw);
    const prefix = cleaned.length > 0 && !cleaned.endsWith('\\n') ? os.EOL : '';
    const lines = [
      MARKER_START,
      ...domains.flatMap((d) => [\`127.0.0.1 \${d}\`, \`127.0.0.1 www.\${d}\`]),
      MARKER_END,
      '',
    ];
    fs.writeFileSync(HOSTS_PATH, cleaned + prefix + lines.join(os.EOL), 'utf8');
    return { applied: true, error: null };
  } catch (err) {
    return {
      applied: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to write hosts file (run with elevated permissions or use the Chromium extension).',
    };
  }
}

function clearHostsBlock() {
  try {
    const raw = fs.readFileSync(HOSTS_PATH, 'utf8');
    if (!raw.includes(MARKER_START)) return { cleared: true, error: null };
    fs.writeFileSync(HOSTS_PATH, stripHostsBlock(raw), 'utf8');
    return { cleared: true, error: null };
  } catch (err) {
    return {
      cleared: false,
      error:
        err instanceof Error
          ? err.message
          : 'Unable to remove temporary rules from hosts file.',
    };
  }
}

function sanitizeProcessList(processes) {
  if (!Array.isArray(processes)) return [];
  const seen = new Set();
  const clean = [];
  for (const rawProc of processes) {
    if (typeof rawProc !== 'string') continue;
    const base = path.basename(rawProc.trim());
    if (!base || base.length > 64 || !/^[a-zA-Z0-9._ -]+$/.test(base)) {
      continue;
    }
    if (!seen.has(base)) {
      seen.add(base);
      clean.push(base);
    }
  }
  return clean;
}

function enforceDesktopApps(processes) {
  for (const proc of processes) {
    if (process.platform === 'win32') {
      execFile('taskkill', ['/IM', proc, '/F'], () => {});
    } else {
      execFile('pkill', ['-x', proc], () => {});
    }
  }
}

function stopTimers() {
  if (expiryTimer) clearTimeout(expiryTimer);
  if (appWatchInterval) clearInterval(appWatchInterval);
  expiryTimer = null;
  appWatchInterval = null;
}

function scheduleRuntimeEnforcement() {
  stopTimers();
  if (!activeState.active || activeState.paused) return;

  if (activeState.desktopProcesses.length > 0) {
    enforceDesktopApps(activeState.desktopProcesses);
    appWatchInterval = setInterval(() => {
      if (!activeState.active || activeState.paused) return;
      if (activeState.targetEndAt && Date.now() >= activeState.targetEndAt) {
        deactivateShield();
        return;
      }
      enforceDesktopApps(activeState.desktopProcesses);
    }, 3000);
  }

  if (activeState.targetEndAt && activeState.targetEndAt > Date.now()) {
    expiryTimer = setTimeout(() => {
      deactivateShield();
    }, activeState.targetEndAt - Date.now());
  }
}

function deactivateShield() {
  stopTimers();
  const hostsCleanup = clearHostsBlock();
  activeState = {
    active: false,
    paused: false,
    sessionId: null,
    focusName: '',
    targetEndAt: null,
    domains: [],
    appNames: [],
    desktopProcesses: [],
    hostsApplied: false,
    hostsError: hostsCleanup.error,
  };
  saveStateToDisk();
  return hostsCleanup;
}

function validateActivationPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Request body must be a JSON object.');
  }
  if (raw.domains !== undefined && !Array.isArray(raw.domains)) {
    throw new Error('Field "domains" must be an array of hostnames.');
  }
  if (raw.appNames !== undefined && !Array.isArray(raw.appNames)) {
    throw new Error('Field "appNames" must be an array.');
  }
  if (
    raw.desktopProcesses !== undefined &&
    !Array.isArray(raw.desktopProcesses)
  ) {
    throw new Error('Field "desktopProcesses" must be an array.');
  }
  if (
    raw.targetEndAt !== undefined &&
    raw.targetEndAt !== null &&
    (typeof raw.targetEndAt !== 'number' || !Number.isFinite(raw.targetEndAt))
  ) {
    throw new Error('Field "targetEndAt" must be a finite timestamp.');
  }

  const domains = Array.isArray(raw.domains)
    ? Array.from(
        new Set(
          raw.domains
            .filter((d) => typeof d === 'string')
            .map((d) => d.trim().toLowerCase())
            .filter(
              (d) =>
                d &&
                !/\\s/.test(d) &&
                d.includes('.') &&
                /^[a-z0-9.-]+$/.test(d)
            )
        )
      )
    : [];

  const appNames = Array.isArray(raw.appNames)
    ? raw.appNames
        .filter((a) => typeof a === 'string')
        .map((a) => a.trim())
        .filter(Boolean)
    : [];

  const desktopProcesses = sanitizeProcessList(raw.desktopProcesses);

  return {
    sessionId: typeof raw.sessionId === 'string' ? raw.sessionId : null,
    focusName:
      typeof raw.focusName === 'string' && raw.focusName.trim()
        ? raw.focusName.trim()
        : 'Deep Work',
    targetEndAt: typeof raw.targetEndAt === 'number' ? raw.targetEndAt : null,
    domains,
    appNames,
    desktopProcesses,
  };
}

function activateShield(payload) {
  const validated = validateActivationPayload(payload);
  deactivateShield();

  const hostsResult = applyHostsBlock(validated.domains);
  activeState = {
    active: true,
    paused: false,
    sessionId: validated.sessionId,
    focusName: validated.focusName,
    targetEndAt: validated.targetEndAt,
    domains: validated.domains,
    appNames: validated.appNames,
    desktopProcesses: validated.desktopProcesses,
    hostsApplied: validated.domains.length > 0 ? hostsResult.applied : true,
    hostsError: hostsResult.error,
  };

  saveStateToDisk();
  scheduleRuntimeEnforcement();
  return buildHealthPayload();
}

function pauseShield() {
  if (!activeState.active) {
    return buildHealthPayload();
  }
  stopTimers();
  const cleanup = clearHostsBlock();
  activeState = {
    ...activeState,
    paused: true,
    hostsApplied: false,
    hostsError: cleanup.error,
  };
  saveStateToDisk();
  return buildHealthPayload();
}

function resumeShield(payload) {
  if (!activeState.active) {
    throw new Error('No active session to resume.');
  }
  if (
    payload &&
    typeof payload === 'object' &&
    typeof payload.targetEndAt === 'number' &&
    Number.isFinite(payload.targetEndAt)
  ) {
    activeState.targetEndAt = payload.targetEndAt;
  }
  const hostsResult = applyHostsBlock(activeState.domains);
  activeState = {
    ...activeState,
    paused: false,
    hostsApplied: activeState.domains.length > 0 ? hostsResult.applied : true,
    hostsError: hostsResult.error,
  };
  saveStateToDisk();
  scheduleRuntimeEnforcement();
  return buildHealthPayload();
}

function buildHealthPayload() {
  return {
    ok: true,
    version: '1.2.0',
    platform: process.platform,
    active: activeState.active,
    paused: activeState.paused,
    sessionId: activeState.sessionId,
    focusName: activeState.focusName,
    blockedDomainsCount: activeState.domains.length,
    blockedAppsCount: activeState.appNames.length,
    processesWatched: activeState.desktopProcesses.length,
    domains: activeState.domains,
    targetEndAt: activeState.targetEndAt,
    hostsApplied: activeState.hostsApplied,
    hostsError: activeState.hostsError,
  };
}

function recoverStateOnStartup() {
  try {
    if (!fs.existsSync(STATE_PATH)) {
      clearHostsBlock();
      return;
    }
    const saved = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
    if (
      !saved ||
      !saved.active ||
      (!saved.paused && saved.targetEndAt && Date.now() >= saved.targetEndAt)
    ) {
      clearHostsBlock();
      fs.unlinkSync(STATE_PATH);
      return;
    }
    activeState = {
      active: Boolean(saved.active),
      paused: Boolean(saved.paused),
      sessionId: typeof saved.sessionId === 'string' ? saved.sessionId : null,
      focusName: typeof saved.focusName === 'string' ? saved.focusName : 'Deep Work',
      targetEndAt: typeof saved.targetEndAt === 'number' ? saved.targetEndAt : null,
      domains: Array.isArray(saved.domains) ? saved.domains : [],
      appNames: Array.isArray(saved.appNames) ? saved.appNames : [],
      desktopProcesses: sanitizeProcessList(saved.desktopProcesses),
      hostsApplied: Boolean(saved.hostsApplied),
      hostsError: typeof saved.hostsError === 'string' ? saved.hostsError : null,
    };
    if (!activeState.paused) {
      const hostsRes = applyHostsBlock(activeState.domains);
      activeState.hostsApplied =
        activeState.domains.length > 0 ? hostsRes.applied : true;
      activeState.hostsError = hostsRes.error;
      scheduleRuntimeEnforcement();
    } else {
      clearHostsBlock();
    }
  } catch {
    clearHostsBlock();
  }
}

function readJsonBody(req, callback) {
  const chunks = [];
  let totalBytes = 0;
  let aborted = false;

  req.on('data', (chunk) => {
    totalBytes += chunk.length;
    if (totalBytes > MAX_BODY_BYTES) {
      aborted = true;
      callback(new Error('PAYLOAD_TOO_LARGE'), null);
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });

  req.on('end', () => {
    if (aborted) return;
    try {
      const rawText = Buffer.concat(chunks).toString('utf8');
      const parsed = JSON.parse(rawText || '{}');
      callback(null, parsed);
    } catch {
      callback(new Error('INVALID_JSON'), null);
    }
  });
}

recoverStateOnStartup();

const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  if (origin && !isOriginAllowed(origin)) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Origin not permitted' }));
    return;
  }

  res.setHeader('Access-Control-Allow-Origin', origin || '*');
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname;

  if (
    activeState.active &&
    !activeState.paused &&
    activeState.targetEndAt &&
    Date.now() >= activeState.targetEndAt
  ) {
    deactivateShield();
  }

  if (req.method === 'GET' && (pathname === '/health' || pathname === '/session')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(buildHealthPayload()));
    return;
  }

  if (req.method === 'POST' && pathname === '/shield/activate') {
    readJsonBody(req, (err, parsed) => {
      if (err?.message === 'PAYLOAD_TOO_LARGE') {
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Payload too large' }));
        return;
      }
      if (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid JSON payload' }));
        return;
      }
      try {
        const health = activateShield(parsed);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(health));
      } catch (validationErr) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: false,
            error:
              validationErr instanceof Error
                ? validationErr.message
                : 'Invalid activation request',
          })
        );
      }
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/shield/pause') {
    const health = pauseShield();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(health));
    return;
  }

  if (req.method === 'POST' && pathname === '/shield/resume') {
    readJsonBody(req, (err, parsed) => {
      if (err?.message === 'PAYLOAD_TOO_LARGE') {
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Payload too large' }));
        return;
      }
      if (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Invalid JSON payload' }));
        return;
      }
      try {
        const health = resumeShield(parsed);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(health));
      } catch (resumeErr) {
        res.writeHead(409, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: false,
            error:
              resumeErr instanceof Error
                ? resumeErr.message
                : 'Cannot resume inactive session',
          })
        );
      }
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/shield/deactivate') {
    const cleanup = deactivateShield();
    if (!cleanup.cleared) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: false,
          active: false,
          error: cleanup.error || 'Failed to clean hosts file.',
        })
      );
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(buildHealthPayload()));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'Not found' }));
});

process.on('SIGINT', () => {
  deactivateShield();
  process.exit(0);
});

process.on('SIGTERM', () => {
  deactivateShield();
  process.exit(0);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(\`FOCUS Companion Bridge listening at http://127.0.0.1:\${PORT}\`);
});
`;

export const IOS_SCREENTIME_STARTER_SOURCE = `// FOCUS iOS Screen Time Companion (Swift / iOS 16+)
// Frameworks required: FamilyControls, ManagedSettings, DeviceActivity, ManagedSettingsUI
// Xcode Capability required: Family Controls (com.apple.developer.family-controls)
// Note: Screen Time shielding requires a physical iOS device and will not shield apps in iOS Simulator.

import Foundation
import SwiftUI
import FamilyControls
import ManagedSettings
import DeviceActivity

@MainActor
public final class FocusScreenTimeManager: ObservableObject {
    @Published public var isAuthorized = false
    @Published public var selection = FamilyActivitySelection()
    @Published public var isShieldActive = false

    private let store = ManagedSettingsStore()
    private let activityCenter = DeviceActivityCenter()

    public init() {}

    public func requestScreenTimeAuthorization() async throws {
        try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
        isAuthorized = (AuthorizationCenter.shared.authorizationStatus == .approved)
    }

    public func activateFocusShield(durationMinutes: Int) {
        guard isAuthorized else { return }

        store.shield.applications = selection.applicationTokens.isEmpty
            ? nil
            : selection.applicationTokens
        store.shield.webDomains = selection.webDomainTokens.isEmpty
            ? nil
            : selection.webDomainTokens
        store.shield.applicationCategories = selection.categoryTokens.isEmpty
            ? nil
            : .specific(selection.categoryTokens)

        // Schedule automatic release via DeviceActivity in case the app is terminated
        let now = Calendar.current.dateComponents([.hour, .minute, .second], from: Date())
        let end = Calendar.current.dateComponents(
            [.hour, .minute, .second],
            from: Date().addingTimeInterval(TimeInterval(max(1, durationMinutes) * 60))
        )
        let schedule = DeviceActivitySchedule(
            intervalStart: now,
            intervalEnd: end,
            repeats: false
        )
        try? activityCenter.startMonitoring(DeviceActivityName("focus.session"), during: schedule)
        isShieldActive = true
    }

    public func pauseShieldTemporarily() {
        store.shield.applications = nil
        store.shield.webDomains = nil
        store.shield.applicationCategories = nil
        activityCenter.stopMonitoring([DeviceActivityName("focus.session")])
        isShieldActive = false
    }

    public func deactivateFocusShield() {
        store.shield.applications = nil
        store.shield.webDomains = nil
        store.shield.applicationCategories = nil
        store.clearAllSettings()
        activityCenter.stopMonitoring([DeviceActivityName("focus.session")])
        isShieldActive = false
    }
}
`;

export const IOS_LIVE_ACTIVITY_BUNDLE_SOURCE = `// FOCUS iOS Companion — Shared ActivityAttributes & Persistent App Group State (iOS 17+)
import Foundation
import ActivityKit

public enum FocusSessionMode: String, Codable, Sendable {
    case focus
    case \`break\`
}

public enum FocusSessionStatus: String, Codable, Sendable {
    case running
    case paused
}

public struct FocusSessionAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable, Sendable {
        public var status: FocusSessionStatus
        public var startedAt: Date
        public var targetEndAt: Date
        public var pausedAt: Date?
        public var accumulatedPausedSeconds: TimeInterval
        public var plannedDurationSeconds: TimeInterval
        public var shieldActive: Bool

        public init(
            status: FocusSessionStatus,
            startedAt: Date,
            targetEndAt: Date,
            pausedAt: Date? = nil,
            accumulatedPausedSeconds: TimeInterval = 0,
            plannedDurationSeconds: TimeInterval,
            shieldActive: Bool
        ) {
            self.status = status
            self.startedAt = startedAt
            self.targetEndAt = targetEndAt
            self.pausedAt = pausedAt
            self.accumulatedPausedSeconds = accumulatedPausedSeconds
            self.plannedDurationSeconds = plannedDurationSeconds
            self.shieldActive = shieldActive
        }

        public func remainingSeconds(at now: Date = Date()) -> TimeInterval {
            let reference = pausedAt ?? now
            let clamped = max(reference, startedAt)
            return min(plannedDurationSeconds, max(0, targetEndAt.timeIntervalSince(clamped)))
        }

        public func formattedRemaining(at now: Date = Date()) -> String {
            let total = Int(ceil(remainingSeconds(at: now)))
            let hours = total / 3600
            let mins = (total % 3600) / 60
            let secs = total % 60
            if hours > 0 {
                return String(format: "%d:%02d:%02d", hours, mins, secs)
            }
            return String(format: "%02d:%02d", mins, secs)
        }
    }

    public var sessionId: String
    public var focusName: String
    public var mode: FocusSessionMode

    public init(sessionId: String, focusName: String, mode: FocusSessionMode) {
        self.sessionId = sessionId
        self.focusName = focusName
        self.mode = mode
    }
}

public struct FocusPersistedSession: Codable, Sendable {
    public let sessionId: String
    public let focusName: String
    public let mode: FocusSessionMode
    public var state: FocusSessionAttributes.ContentState
    public let updatedAt: Date
    public let schemaVersion: Int
}

public enum FocusSharedStorage {
    // Configure your App Group ID in Xcode Signing & Capabilities for Widget + App sync
    public static let appGroupSuite = "group.app.focus.companion"
    private static let activeKey = "focus_active_session_v3"

    private static var defaults: UserDefaults {
        UserDefaults(suiteName: appGroupSuite) ?? .standard
    }

    public static func save(_ session: FocusPersistedSession?) {
        guard let session else {
            defaults.removeObject(forKey: activeKey)
            return
        }
        if let data = try? JSONEncoder().encode(session) {
            defaults.set(data, forKey: activeKey)
        }
    }

    public static func load() -> FocusPersistedSession? {
        guard let data = defaults.data(forKey: activeKey) else { return nil }
        return try? JSONDecoder().decode(FocusPersistedSession.self, from: data)
    }
}


// FOCUS iOS Companion — Live Activity (Lock Screen) & Dynamic Island Widget (iOS 17+)
import SwiftUI
import WidgetKit
import ActivityKit
import AppIntents

@available(iOS 17.0, *)
public struct FocusLiveActivityWidget: Widget {
    public init() {}

    public var body: some WidgetConfiguration {
        ActivityConfiguration(for: FocusSessionAttributes.self) { context in
            LockScreenBannerView(context: context)
                .activityBackgroundTint(Color(red: 0.09, green: 0.098, blue: 0.122)) // #17191F Deep Graphite
                .activitySystemActionForegroundColor(Color(red: 0.961, green: 0.773, blue: 0.259)) // #F5C542 Luminous Gold
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(context.attributes.mode == .break ? "Break" : (context.state.status == .paused ? "Paused" : "Focusing"))
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(context.attributes.mode == .break ? FocusBrandColors.cyan : FocusBrandColors.gold)
                        Text(context.attributes.focusName)
                            .font(.headline)
                            .foregroundStyle(.white)
                            .lineLimit(1)
                    }
                }

                DynamicIslandExpandedRegion(.trailing) {
                    TimerDisplayText(context: context, font: .title2.monospacedDigit().weight(.semibold))
                        .foregroundStyle(.white)
                }

                DynamicIslandExpandedRegion(.bottom) {
                    HStack(spacing: 10) {
                        Button(intent: TogglePauseFocusIntent(sessionId: context.attributes.sessionId)) {
                            Label(
                                context.state.status == .paused ? "Resume" : "Pause",
                                systemImage: context.state.status == .paused ? "play.fill" : "pause.fill"
                            )
                            .font(.caption.weight(.semibold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 8)
                            .background(FocusBrandColors.gold, in: Capsule())
                            .foregroundStyle(FocusBrandColors.graphite)
                        }
                        .buttonStyle(.plain)

                        Button(intent: StopFocusIntent(sessionId: context.attributes.sessionId)) {
                            Label("Stop", systemImage: "stop.fill")
                                .font(.caption.weight(.medium))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 8)
                                .background(Color.white.opacity(0.14), in: Capsule())
                                .foregroundStyle(.white)
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(.top, 4)
                }
            } compactLeading: {
                Image(systemName: context.state.shieldActive ? "shield.fill" : "timer")
                    .foregroundStyle(context.attributes.mode == .break ? FocusBrandColors.cyan : FocusBrandColors.gold)
            } compactTrailing: {
                TimerDisplayText(context: context, font: .caption.monospacedDigit().weight(.semibold))
                    .foregroundStyle(.white)
                    .frame(minWidth: 42, alignment: .trailing)
            } minimal: {
                Image(systemName: context.state.status == .paused ? "pause.fill" : "circle.inset.filled")
                    .foregroundStyle(context.attributes.mode == .break ? FocusBrandColors.cyan : FocusBrandColors.gold)
            }
            .keylineTint(FocusBrandColors.gold)
        }
    }
}

@available(iOS 17.0, *)
private struct LockScreenBannerView: View {
    let context: ActivityViewContext<FocusSessionAttributes>

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 6) {
                        Circle()
                            .fill(context.attributes.mode == .break ? FocusBrandColors.cyan : FocusBrandColors.gold)
                            .frame(width: 7, height: 7)
                        Text(statusText)
                            .font(.caption.weight(.medium))
                            .foregroundStyle(Color.white.opacity(0.74))
                    }
                    Text(context.attributes.focusName)
                        .font(.headline.weight(.semibold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                }

                Spacer()

                TimerDisplayText(context: context, font: .system(size: 32, weight: .semibold, design: .monospaced))
                    .foregroundStyle(.white)
            }

            HStack(spacing: 10) {
                Button(intent: TogglePauseFocusIntent(sessionId: context.attributes.sessionId)) {
                    Label(
                        context.state.status == .paused ? "Resume" : "Pause",
                        systemImage: context.state.status == .paused ? "play.fill" : "pause.fill"
                    )
                    .font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 9)
                    .background(FocusBrandColors.gold, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .foregroundStyle(FocusBrandColors.graphite)
                }
                .buttonStyle(.plain)

                Button(intent: StopFocusIntent(sessionId: context.attributes.sessionId)) {
                    Label("Stop", systemImage: "stop.fill")
                        .font(.subheadline.weight(.medium))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 9)
                        .background(Color.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .foregroundStyle(.white)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(16)
    }

    private var statusText: String {
        if context.attributes.mode == .break {
            return context.state.status == .paused ? "Break Paused" : "Break"
        }
        if context.state.status == .paused {
            return "Paused"
        }
        return context.state.shieldActive ? "Focusing · Shield Active" : "Focusing"
    }
}

@available(iOS 17.0, *)
private struct TimerDisplayText: View {
    let context: ActivityViewContext<FocusSessionAttributes>
    let font: Font

    var body: some View {
        if context.state.status == .running && context.state.targetEndAt > Date() {
            Text(
                timerInterval: context.state.startedAt...context.state.targetEndAt,
                countsDown: true
            )
            .font(font)
        } else {
            Text(context.state.formattedRemaining())
                .font(font)
        }
    }
}

private enum FocusBrandColors {
    static let gold = Color(red: 0.961, green: 0.773, blue: 0.259)     // #F5C542
    static let graphite = Color(red: 0.090, green: 0.098, blue: 0.122) // #17191F
    static let cyan = Color(red: 0.412, green: 0.784, blue: 0.910)     // #69C8E8
}


// FOCUS iOS Companion — Interactive Lock Screen / Dynamic Island AppIntents (iOS 17+)
import Foundation
import AppIntents
import ActivityKit

@available(iOS 17.0, *)
public struct TogglePauseFocusIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Pause or Resume Focus"
    public static var description = IntentDescription("Pauses or resumes the active FOCUS session from the Lock Screen or Dynamic Island.")

    @Parameter(title: "Session ID")
    public var sessionId: String

    public init() {
        self.sessionId = ""
    }

    public init(sessionId: String) {
        self.sessionId = sessionId
    }

    public func perform() async throws -> some IntentResult {
        await FocusLiveActivityManager.shared.togglePauseFromIntent(sessionId: sessionId)
        return .result()
    }
}

@available(iOS 17.0, *)
public struct StopFocusIntent: LiveActivityIntent {
    public static var title: LocalizedStringResource = "Stop Focus Session"
    public static var description = IntentDescription("Stops the active FOCUS session and releases Screen Time shielding.")

    @Parameter(title: "Session ID")
    public var sessionId: String

    public init() {
        self.sessionId = ""
    }

    public init(sessionId: String) {
        self.sessionId = sessionId
    }

    public func perform() async throws -> some IntentResult {
        await FocusLiveActivityManager.shared.stopSessionFromIntent(sessionId: sessionId)
        return .result()
    }
}


// FOCUS iOS Companion — Coordinated Live Activity + Screen Time Lifecycle Manager
import Foundation
import ActivityKit

@available(iOS 17.0, *)
@MainActor
public final class FocusLiveActivityManager: ObservableObject {
    public static let shared = FocusLiveActivityManager()

    @Published public private(set) var activeSession: FocusPersistedSession?
    private var currentActivity: Activity<FocusSessionAttributes>?

    private init() {
        self.activeSession = FocusSharedStorage.load()
        self.currentActivity = Activity<FocusSessionAttributes>.activities.first
    }

    public func startSession(
        sessionId: String = UUID().uuidString,
        focusName: String,
        durationMinutes: Int,
        mode: FocusSessionMode = .focus,
        shieldActive: Bool = false,
        screenTimeManager: FocusScreenTimeManager? = nil
    ) async throws {
        let now = Date()
        let clampedMinutes = max(1, min(240, durationMinutes))
        let plannedSeconds = TimeInterval(clampedMinutes * 60)
        let targetEndAt = now.addingTimeInterval(plannedSeconds)

        let attributes = FocusSessionAttributes(
            sessionId: sessionId,
            focusName: focusName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "Deep Work" : focusName,
            mode: mode
        )
        let state = FocusSessionAttributes.ContentState(
            status: .running,
            startedAt: now,
            targetEndAt: targetEndAt,
            pausedAt: nil,
            accumulatedPausedSeconds: 0,
            plannedDurationSeconds: plannedSeconds,
            shieldActive: mode == .focus && shieldActive
        )

        let persisted = FocusPersistedSession(
            sessionId: sessionId,
            focusName: attributes.focusName,
            mode: mode,
            state: state,
            updatedAt: now,
            schemaVersion: 3
        )
        FocusSharedStorage.save(persisted)
        activeSession = persisted

        if state.shieldActive {
            screenTimeManager?.activateFocusShield(durationMinutes: clampedMinutes)
        }

        if ActivityAuthorizationInfo().areActivitiesEnabled {
            for existing in Activity<FocusSessionAttributes>.activities {
                await existing.end(nil, dismissalPolicy: .immediate)
            }
            let content = ActivityContent(state: state, staleDate: targetEndAt)
            currentActivity = try Activity.request(
                attributes: attributes,
                content: content,
                pushType: nil
            )
        }
    }

    public func togglePauseFromIntent(
        sessionId: String,
        screenTimeManager: FocusScreenTimeManager? = nil
    ) async {
        guard var persisted = activeSession ?? FocusSharedStorage.load(),
              sessionId.isEmpty || persisted.sessionId == sessionId else {
            return
        }

        let now = Date()
        if persisted.state.status == .running {
            persisted.state.status = .paused
            persisted.state.pausedAt = now
            screenTimeManager?.pauseShieldTemporarily()
        } else {
            let pauseDelta = max(0, now.timeIntervalSince(persisted.state.pausedAt ?? now))
            persisted.state.status = .running
            persisted.state.pausedAt = nil
            persisted.state.accumulatedPausedSeconds += pauseDelta
            persisted.state.targetEndAt = persisted.state.targetEndAt.addingTimeInterval(pauseDelta)
            if persisted.state.shieldActive {
                let minsLeft = max(1, Int(ceil(persisted.state.remainingSeconds(at: now) / 60)))
                screenTimeManager?.activateFocusShield(durationMinutes: minsLeft)
            }
        }

        let updated = FocusPersistedSession(
            sessionId: persisted.sessionId,
            focusName: persisted.focusName,
            mode: persisted.mode,
            state: persisted.state,
            updatedAt: now,
            schemaVersion: 3
        )
        FocusSharedStorage.save(updated)
        activeSession = updated

        let activity = currentActivity ?? Activity<FocusSessionAttributes>.activities.first(where: {
            $0.attributes.sessionId == persisted.sessionId
        })
        if let activity {
            let staleDate = persisted.state.status == .running ? persisted.state.targetEndAt : nil
            await activity.update(ActivityContent(state: persisted.state, staleDate: staleDate))
        }
    }

    public func stopSessionFromIntent(
        sessionId: String,
        screenTimeManager: FocusScreenTimeManager? = nil
    ) async {
        let targetId = sessionId.isEmpty ? activeSession?.sessionId : sessionId
        FocusSharedStorage.save(nil)
        activeSession = nil
        screenTimeManager?.deactivateFocusShield()

        for activity in Activity<FocusSessionAttributes>.activities {
            if targetId == nil || activity.attributes.sessionId == targetId {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
        }
        currentActivity = nil
    }
}
`;

export const ANDROID_COMPANION_STARTER_SOURCE = `// FOCUS Android Companion — Unified Session Models
package app.focus.companion

enum class FocusSessionMode(val wireName: String) {
    FOCUS("focus"),
    BREAK("break");

    companion object {
        fun fromWire(value: String?): FocusSessionMode =
            if (value == "break") BREAK else FOCUS
    }
}

enum class FocusSessionStatus(val wireName: String) {
    RUNNING("running"),
    PAUSED("paused");

    companion object {
        fun fromWire(value: String?): FocusSessionStatus =
            if (value == "paused") PAUSED else RUNNING
    }
}

data class FocusSessionSnapshot(
    val id: String,
    val mode: FocusSessionMode,
    val status: FocusSessionStatus,
    val focusName: String,
    val plannedDurationMs: Long,
    val startedAt: Long,
    val targetEndAt: Long,
    val pausedAt: Long? = null,
    val accumulatedPausedMs: Long = 0L,
    val updatedAt: Long = startedAt,
    val schemaVersion: Int = 3,
    val shieldActive: Boolean = false,
    val blockedPackages: Set<String> = emptySet()
) {
    fun computeRemainingMs(nowMs: Long = System.currentTimeMillis()): Long {
        val referenceNow = pausedAt ?: nowMs
        val clampedNow = maxOf(referenceNow, startedAt)
        val rawRemaining = targetEndAt - clampedNow
        return rawRemaining.coerceIn(0L, plannedDurationMs)
    }

    fun isActivelyShielding(nowMs: Long = System.currentTimeMillis()): Boolean {
        return shieldActive &&
            mode == FocusSessionMode.FOCUS &&
            status == FocusSessionStatus.RUNNING &&
            pausedAt == null &&
            computeRemainingMs(nowMs) > 0L
    }

    fun paused(nowMs: Long = System.currentTimeMillis()): FocusSessionSnapshot {
        if (pausedAt != null) return this
        val safeNow = maxOf(nowMs, startedAt)
        return copy(
            status = FocusSessionStatus.PAUSED,
            pausedAt = safeNow,
            updatedAt = safeNow
        )
    }

    fun resumed(nowMs: Long = System.currentTimeMillis()): FocusSessionSnapshot {
        val pausedTimestamp = pausedAt ?: return this
        val delta = maxOf(0L, nowMs - pausedTimestamp)
        return copy(
            status = FocusSessionStatus.RUNNING,
            pausedAt = null,
            accumulatedPausedMs = accumulatedPausedMs + delta,
            targetEndAt = targetEndAt + delta,
            updatedAt = nowMs
        )
    }
}


// FOCUS Android Companion — Persistent Session Store (Survives Service/Process Recreation)
package app.focus.companion

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONArray
import org.json.JSONObject

object FocusSessionStore {
    private const val PREFS_NAME = "focus_companion_session_v3"
    private const val KEY_ACTIVE_JSON = "active_snapshot_json"

    private val _activeSession = MutableStateFlow<FocusSessionSnapshot?>(null)
    val activeSession: StateFlow<FocusSessionSnapshot?> = _activeSession.asStateFlow()

    private fun prefs(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @Synchronized
    fun load(context: Context): FocusSessionSnapshot? {
        val raw = prefs(context).getString(KEY_ACTIVE_JSON, null)
        if (raw.isNullOrBlank()) {
            _activeSession.value = null
            return null
        }
        val parsed = runCatching { decodeSnapshot(JSONObject(raw)) }.getOrNull()
        _activeSession.value = parsed
        if (parsed == null) {
            prefs(context).edit().remove(KEY_ACTIVE_JSON).apply()
        }
        return parsed
    }

    @Synchronized
    fun save(context: Context, snapshot: FocusSessionSnapshot?) {
        _activeSession.value = snapshot
        val editor = prefs(context).edit()
        if (snapshot == null) {
            editor.remove(KEY_ACTIVE_JSON)
        } else {
            editor.putString(KEY_ACTIVE_JSON, encodeSnapshot(snapshot).toString())
        }
        editor.apply()
    }

    private fun encodeSnapshot(s: FocusSessionSnapshot): JSONObject {
        val pkgArray = JSONArray()
        s.blockedPackages.forEach { pkgArray.put(it) }
        return JSONObject().apply {
            put("id", s.id)
            put("mode", s.mode.wireName)
            put("status", s.status.wireName)
            put("focusName", s.focusName)
            put("plannedDurationMs", s.plannedDurationMs)
            put("startedAt", s.startedAt)
            put("targetEndAt", s.targetEndAt)
            if (s.pausedAt != null) put("pausedAt", s.pausedAt) else put("pausedAt", JSONObject.NULL)
            put("accumulatedPausedMs", s.accumulatedPausedMs)
            put("updatedAt", s.updatedAt)
            put("schemaVersion", s.schemaVersion)
            put("shieldActive", s.shieldActive)
            put("blockedPackages", pkgArray)
        }
    }

    private fun decodeSnapshot(obj: JSONObject): FocusSessionSnapshot? {
        val id = obj.optString("id")
        val focusName = obj.optString("focusName").ifBlank { "Deep Work" }
        val plannedDurationMs = obj.optLong("plannedDurationMs", -1L)
        val startedAt = obj.optLong("startedAt", -1L)
        val targetEndAt = obj.optLong("targetEndAt", -1L)
        if (id.isBlank() || plannedDurationMs <= 0L || startedAt <= 0L || targetEndAt <= 0L) {
            return null
        }

        val pausedAt = if (obj.isNull("pausedAt")) null else obj.optLong("pausedAt")
        val pkgArray = obj.optJSONArray("blockedPackages")
        val packages = buildSet {
            if (pkgArray != null) {
                for (i in 0 until pkgArray.length()) {
                    val pkg = pkgArray.optString(i).trim()
                    if (pkg.isNotEmpty()) add(pkg)
                }
            }
        }

        return FocusSessionSnapshot(
            id = id,
            mode = FocusSessionMode.fromWire(obj.optString("mode")),
            status = if (pausedAt != null) FocusSessionStatus.PAUSED else FocusSessionStatus.fromWire(obj.optString("status")),
            focusName = focusName,
            plannedDurationMs = plannedDurationMs,
            startedAt = startedAt,
            targetEndAt = targetEndAt,
            pausedAt = pausedAt,
            accumulatedPausedMs = maxOf(0L, obj.optLong("accumulatedPausedMs", 0L)),
            updatedAt = obj.optLong("updatedAt", startedAt),
            schemaVersion = obj.optInt("schemaVersion", 3),
            shieldActive = obj.optBoolean("shieldActive", false),
            blockedPackages = packages
        )
    }
}


// FOCUS Android Companion — Foreground Service with Lock-Screen Chronometer & Interactive Actions
package app.focus.companion

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat

class FocusTimerForegroundService : Service() {

    companion object {
        const val CHANNEL_ID = "focus_active_session_channel"
        const val NOTIFICATION_ID = 47291

        const val ACTION_START = "app.focus.companion.action.START"
        const val ACTION_PAUSE = "app.focus.companion.action.PAUSE"
        const val ACTION_RESUME = "app.focus.companion.action.RESUME"
        const val ACTION_STOP = "app.focus.companion.action.STOP"

        const val EXTRA_SESSION_ID = "extra_session_id"
        const val EXTRA_FOCUS_NAME = "extra_focus_name"
        const val EXTRA_DURATION_MINUTES = "extra_duration_minutes"
        const val EXTRA_MODE = "extra_mode"
        const val EXTRA_SHIELD_ACTIVE = "extra_shield_active"
        const val EXTRA_BLOCKED_PACKAGES = "extra_blocked_packages"

        fun startSession(
            context: Context,
            sessionId: String,
            focusName: String,
            durationMinutes: Int,
            mode: FocusSessionMode = FocusSessionMode.FOCUS,
            shieldActive: Boolean = false,
            blockedPackages: ArrayList<String> = arrayListOf()
        ) {
            val intent = Intent(context, FocusTimerForegroundService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_SESSION_ID, sessionId)
                putExtra(EXTRA_FOCUS_NAME, focusName)
                putExtra(EXTRA_DURATION_MINUTES, durationMinutes)
                putExtra(EXTRA_MODE, mode.wireName)
                putExtra(EXTRA_SHIELD_ACTIVE, shieldActive)
                putStringArrayListExtra(EXTRA_BLOCKED_PACKAGES, blockedPackages)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }
    }

    private val handler = Handler(Looper.getMainLooper())
    private var expiryRunnable: Runnable? = null

    override fun onCreate() {
        super.onCreate()
        ensureNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                val now = System.currentTimeMillis()
                val durationMinutes = intent.getIntExtra(EXTRA_DURATION_MINUTES, 25).coerceIn(1, 240)
                val plannedMs = durationMinutes * 60_000L
                val mode = FocusSessionMode.fromWire(intent.getStringExtra(EXTRA_MODE))
                val focusName = intent.getStringExtra(EXTRA_FOCUS_NAME)?.trim().orEmpty()
                    .ifEmpty { if (mode == FocusSessionMode.BREAK) "Rest & Reset" else "Deep Work" }
                val pkgs = intent.getStringArrayListExtra(EXTRA_BLOCKED_PACKAGES)?.toSet() ?: emptySet()

                val snapshot = FocusSessionSnapshot(
                    id = intent.getStringExtra(EXTRA_SESSION_ID) ?: "focus_$now",
                    mode = mode,
                    status = FocusSessionStatus.RUNNING,
                    focusName = focusName,
                    plannedDurationMs = plannedMs,
                    startedAt = now,
                    targetEndAt = now + plannedMs,
                    pausedAt = null,
                    accumulatedPausedMs = 0L,
                    updatedAt = now,
                    shieldActive = mode == FocusSessionMode.FOCUS && intent.getBooleanExtra(EXTRA_SHIELD_ACTIVE, false),
                    blockedPackages = pkgs
                )
                FocusSessionStore.save(this, snapshot)
                presentNotification(snapshot)
                scheduleAutoFinish(snapshot)
            }

            ACTION_PAUSE -> {
                val current = FocusSessionStore.load(this)
                if (current != null && current.status == FocusSessionStatus.RUNNING) {
                    val paused = current.paused()
                    FocusSessionStore.save(this, paused)
                    cancelAutoFinish()
                    presentNotification(paused)
                }
            }

            ACTION_RESUME -> {
                val current = FocusSessionStore.load(this)
                if (current != null && current.status == FocusSessionStatus.PAUSED) {
                    val resumed = current.resumed()
                    FocusSessionStore.save(this, resumed)
                    presentNotification(resumed)
                    scheduleAutoFinish(resumed)
                }
            }

            ACTION_STOP -> {
                stopAndRelease()
            }

            null -> {
                // Process recreated by OS (START_STICKY): restore persisted snapshot cleanly
                val restored = FocusSessionStore.load(this)
                if (restored == null || (restored.status == FocusSessionStatus.RUNNING && restored.computeRemainingMs() <= 0L)) {
                    stopAndRelease()
                } else {
                    presentNotification(restored)
                    if (restored.status == FocusSessionStatus.RUNNING) {
                        scheduleAutoFinish(restored)
                    }
                }
            }
        }
        return START_STICKY
    }

    private fun presentNotification(snapshot: FocusSessionSnapshot) {
        val notification = buildNotification(snapshot)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun buildNotification(snapshot: FocusSessionSnapshot): Notification {
        val isPaused = snapshot.status == FocusSessionStatus.PAUSED
        val remainingMs = snapshot.computeRemainingMs()
        val remainingMinutes = ((remainingMs + 59_999L) / 60_000L).toInt().coerceAtLeast(0)

        val toggleActionIntent = PendingIntent.getService(
            this,
            if (isPaused) 101 else 102,
            Intent(this, FocusTimerForegroundService::class.java).apply {
                action = if (isPaused) ACTION_RESUME else ACTION_PAUSE
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = PendingIntent.getService(
            this,
            103,
            Intent(this, FocusTimerForegroundService::class.java).apply {
                action = ACTION_STOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.let {
            PendingIntent.getActivity(
                this,
                100,
                it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        val statusPrefix = when {
            snapshot.mode == FocusSessionMode.BREAK -> "Break"
            isPaused -> "Paused (\${remainingMinutes}m left)"
            snapshot.shieldActive -> "Focusing · Shield Active"
            else -> "Focusing"
        }

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setColor(Color.parseColor("#F5C542"))
            .setContentTitle(snapshot.focusName)
            .setContentText(statusPrefix)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .addAction(
                0,
                if (isPaused) "Resume" else "Pause",
                toggleActionIntent
            )
            .addAction(0, "Stop", stopIntent)

        if (launchIntent != null) {
            builder.setContentIntent(launchIntent)
        }

        if (!isPaused && remainingMs > 0L) {
            builder
                .setShowWhen(true)
                .setWhen(snapshot.targetEndAt)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
        } else {
            builder
                .setShowWhen(false)
                .setUsesChronometer(false)
        }

        return builder.build()
    }

    private fun scheduleAutoFinish(snapshot: FocusSessionSnapshot) {
        cancelAutoFinish()
        val remainingMs = snapshot.computeRemainingMs()
        if (remainingMs <= 0L) {
            stopAndRelease()
            return
        }
        val runnable = Runnable { stopAndRelease() }
        expiryRunnable = runnable
        handler.postDelayed(runnable, remainingMs)
    }

    private fun cancelAutoFinish() {
        expiryRunnable?.let { handler.removeCallbacks(it) }
        expiryRunnable = null
    }

    private fun stopAndRelease() {
        cancelAutoFinish()
        FocusSessionStore.save(this, null)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
        stopSelf()
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(NotificationManager::class.java) ?: return
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return

        val channel = NotificationChannel(
            CHANNEL_ID,
            "Active Focus Timer",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Shows the live FOCUS countdown on your lock screen and notification shade."
            setShowBadge(false)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            enableVibration(false)
            setSound(null, null)
        }
        manager.createNotificationChannel(channel)
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        cancelAutoFinish()
        super.onDestroy()
    }
}


// FOCUS Android App & Website Blocker (Kotlin / AccessibilityService)
// Syncs directly with FocusSessionStore so blocking is strictly enforced only
// while a Focus session is actively running with Shield enabled.
package app.focus.companion

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent

class FocusBlockerService : AccessibilityService() {

    private val defaultBlockedPackages = setOf(
        "com.google.android.youtube",
        "com.instagram.android",
        "com.zhiliaoapp.musically",
        "com.facebook.katana",
        "com.reddit.frontpage",
        "com.discord"
    )

    override fun onServiceConnected() {
        super.onServiceConnected()
        FocusSessionStore.load(this)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null || event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            return
        }

        val snapshot = FocusSessionStore.activeSession.value
            ?: FocusSessionStore.load(this)
            ?: return

        if (!snapshot.isActivelyShielding()) {
            return
        }

        val packageName = event.packageName?.toString() ?: return
        if (packageName == this.packageName) return

        val blockedSet = if (snapshot.blockedPackages.isNotEmpty()) {
            snapshot.blockedPackages
        } else {
            defaultBlockedPackages
        }

        if (blockedSet.contains(packageName)) {
            performGlobalAction(GLOBAL_ACTION_HOME)
        }
    }

    override fun onInterrupt() {
        // Blocking is automatically gated by FocusSessionStore state.
    }
}
`;

export const ANDROID_MANIFEST_SOURCE = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="app.focus.companion">

    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <application
        android:allowBackup="false"
        android:label="FOCUS Companion"
        android:supportsRtl="true">

        <service
            android:name=".FocusTimerForegroundService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="specialUse">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="Active deep-work countdown timer with lock screen pause/stop controls" />
        </service>

        <service
            android:name=".FocusBlockerService"
            android:exported="true"
            android:label="FOCUS Distraction Shield"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE">
            <intent-filter>
                <action android:name="android.accessibilityservice.AccessibilityService" />
            </intent-filter>
            <meta-data
                android:name="android.accessibilityservice"
                android:resource="@xml/focus_accessibility_config" />
        </service>
    </application>
</manifest>
`;

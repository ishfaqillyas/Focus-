#!/usr/bin/env node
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
    ? 'C:\\Windows\\System32\\drivers\\etc\\hosts'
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
    if (sliceStart > 0 && result[sliceStart - 1] === '\n') {
      sliceStart -= 1;
      if (sliceStart > 0 && result[sliceStart - 1] === '\r') {
        sliceStart -= 1;
      }
    }

    let sliceEnd = endIdx + MARKER_END.length;
    if (result[sliceEnd] === '\r') sliceEnd += 1;
    if (result[sliceEnd] === '\n') sliceEnd += 1;

    result = result.slice(0, sliceStart) + result.slice(sliceEnd);
  }
  return result;
}

function applyHostsBlock(domains) {
  if (!domains.length) return { applied: true, error: null };
  try {
    const raw = fs.readFileSync(HOSTS_PATH, 'utf8');
    const cleaned = stripHostsBlock(raw);
    const prefix = cleaned.length > 0 && !cleaned.endsWith('\n') ? os.EOL : '';
    const lines = [
      MARKER_START,
      ...domains.flatMap((d) => [`127.0.0.1 ${d}`, `127.0.0.1 www.${d}`]),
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
                !/\s/.test(d) &&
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
  console.log(`FOCUS Companion Bridge listening at http://127.0.0.1:${PORT}`);
});

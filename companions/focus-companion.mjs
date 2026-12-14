#!/usr/bin/env node
/**
 * FOCUS Desktop Companion Bridge (macOS / Windows / Linux)
 * Listens on http://127.0.0.1:47291 and syncs active Focus sessions from the FOCUS web app.
 * - Automatically activates temporary hosts & process blocking when Focus Mode starts.
 * - Automatically deactivates and cleans up when the session finishes, stops, or expires.
 * - Honestly reports hosts-file permission failures instead of hiding them.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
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
    `\\r?\\n?${MARKER_START}[\\s\\S]*?${MARKER_END}\\r?\\n?`,
    'g'
  );
  return raw.replace(pattern, '');
}

function applyHostsBlock(domains) {
  if (!domains.length) return { applied: true, error: null };
  try {
    const raw = fs.readFileSync(HOSTS_PATH, 'utf8');
    const cleaned = stripHostsBlock(raw);
    const lines = [
      '',
      MARKER_START,
      ...domains.flatMap((d) => [`127.0.0.1 ${d}`, `127.0.0.1 www.${d}`]),
      MARKER_END,
      '',
    ];
    fs.writeFileSync(HOSTS_PATH, cleaned + lines.join(os.EOL), 'utf8');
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

function enforceDesktopApps(processes) {
  for (const proc of processes) {
    if (!proc || /[^a-zA-Z0-9._ -]/.test(proc)) continue;
    if (process.platform === 'win32') {
      execFile('taskkill', ['/IM', proc, '/F'], () => {});
    } else {
      execFile('pkill', ['-x', proc], () => {});
    }
  }
}

function deactivateShield() {
  if (expiryTimer) clearTimeout(expiryTimer);
  if (appWatchInterval) clearInterval(appWatchInterval);
  expiryTimer = null;
  appWatchInterval = null;

  const hostsCleanup = clearHostsBlock();
  activeState = {
    active: false,
    sessionId: null,
    focusName: '',
    targetEndAt: null,
    domains: [],
    appNames: [],
    desktopProcesses: [],
    hostsApplied: false,
    hostsError: hostsCleanup.error,
  };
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
            .filter((d) => d && !/\s/.test(d) && d.includes('.'))
        )
      )
    : [];

  const appNames = Array.isArray(raw.appNames)
    ? raw.appNames
        .filter((a) => typeof a === 'string')
        .map((a) => a.trim())
        .filter(Boolean)
    : [];

  const desktopProcesses = Array.isArray(raw.desktopProcesses)
    ? raw.desktopProcesses
        .filter((p) => typeof p === 'string')
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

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
    sessionId: validated.sessionId,
    focusName: validated.focusName,
    targetEndAt: validated.targetEndAt,
    domains: validated.domains,
    appNames: validated.appNames,
    desktopProcesses: validated.desktopProcesses,
    hostsApplied: validated.domains.length > 0 ? hostsResult.applied : true,
    hostsError: hostsResult.error,
  };

  if (validated.desktopProcesses.length > 0) {
    enforceDesktopApps(validated.desktopProcesses);
    appWatchInterval = setInterval(() => {
      if (!activeState.active) return;
      if (activeState.targetEndAt && Date.now() >= activeState.targetEndAt) {
        deactivateShield();
        return;
      }
      enforceDesktopApps(activeState.desktopProcesses);
    }, 3000);
  }

  if (validated.targetEndAt && validated.targetEndAt > Date.now()) {
    expiryTimer = setTimeout(() => {
      deactivateShield();
    }, validated.targetEndAt - Date.now());
  }

  return buildHealthPayload();
}

function buildHealthPayload() {
  return {
    ok: true,
    version: '1.1.0',
    platform: process.platform,
    active: activeState.active,
    blockedDomainsCount: activeState.domains.length,
    blockedAppsCount: activeState.appNames.length,
    processesWatched: activeState.desktopProcesses.length,
    domains: activeState.domains,
    targetEndAt: activeState.targetEndAt,
    hostsApplied: activeState.hostsApplied,
    hostsError: activeState.hostsError,
  };
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname;

  if (req.method === 'GET' && pathname === '/health') {
    if (
      activeState.active &&
      activeState.targetEndAt &&
      Date.now() >= activeState.targetEndAt
    ) {
      deactivateShield();
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(buildHealthPayload()));
    return;
  }

  if (req.method === 'POST' && pathname === '/shield/activate') {
    const chunks = [];
    let totalBytes = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        aborted = true;
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Payload too large' }));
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
        const health = activateShield(parsed);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(health));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: false,
            error:
              err instanceof Error ? err.message : 'Invalid JSON payload',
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

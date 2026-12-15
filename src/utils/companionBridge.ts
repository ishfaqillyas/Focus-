import {
  BlockingEnforcementLevel,
  CompanionHealthResponse,
  PlatformKind,
} from '../types/focus';

export function detectPlatformKind(): PlatformKind {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (
    /iphone|ipad|ipod/.test(ua) ||
    (ua.includes('mac') && typeof document !== 'undefined' && 'ontouchend' in document)
  ) {
    return 'ios';
  }
  if (/android/.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

export function deriveBlockingEnforcementLevel(params: {
  shieldActive: boolean;
  companionHealth: CompanionHealthResponse | null;
  hasBlockedApps: boolean;
}): BlockingEnforcementLevel {
  if (!params.shieldActive) return 'inactive';
  if (
    params.companionHealth?.ok &&
    params.companionHealth.active &&
    !params.companionHealth.paused
  ) {
    return 'enforced-companion';
  }
  if (params.hasBlockedApps) {
    return 'companion-required';
  }
  return 'browser-guard-only';
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = 900
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export interface CompanionSyncResult {
  health: CompanionHealthResponse | null;
  error?: string;
}

function normalizeHealthResponse(
  data: Partial<CompanionHealthResponse> | null | undefined
): CompanionHealthResponse | null {
  if (!data || data.ok !== true) return null;
  return {
    ok: true,
    version: typeof data.version === 'string' ? data.version : '1.2.0',
    platform: typeof data.platform === 'string' ? data.platform : 'desktop',
    active: Boolean(data.active),
    paused: Boolean(data.paused),
    sessionId: typeof data.sessionId === 'string' ? data.sessionId : null,
    focusName: typeof data.focusName === 'string' ? data.focusName : undefined,
    blockedDomainsCount:
      typeof data.blockedDomainsCount === 'number'
        ? data.blockedDomainsCount
        : 0,
    blockedAppsCount:
      typeof data.blockedAppsCount === 'number' ? data.blockedAppsCount : 0,
    targetEndAt:
      typeof data.targetEndAt === 'number' ? data.targetEndAt : null,
    hostsApplied:
      typeof data.hostsApplied === 'boolean' ? data.hostsApplied : undefined,
    hostsError:
      typeof data.hostsError === 'string' ? data.hostsError : null,
    processesWatched:
      typeof data.processesWatched === 'number'
        ? data.processesWatched
        : undefined,
  };
}

export async function probeCompanionBridge(
  baseUrl: string
): Promise<CompanionHealthResponse | null> {
  try {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    const res = await fetchWithTimeout(`${cleanBase}/health`, { method: 'GET' });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<CompanionHealthResponse>;
    return normalizeHealthResponse(data);
  } catch {
    return null;
  }
}

export async function activateCompanionShield(params: {
  baseUrl: string;
  sessionId: string;
  focusName: string;
  targetEndAt: number;
  domains: string[];
  appNames: string[];
  desktopProcesses: string[];
}): Promise<CompanionSyncResult> {
  try {
    const cleanBase = params.baseUrl.replace(/\/+$/, '');
    const res = await fetchWithTimeout(`${cleanBase}/shield/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: params.sessionId,
        focusName: params.focusName,
        targetEndAt: params.targetEndAt,
        domains: params.domains,
        appNames: params.appNames,
        desktopProcesses: params.desktopProcesses,
      }),
    });
    const body = (await res
      .json()
      .catch(() => null)) as (Partial<CompanionHealthResponse> & {
      error?: string;
    }) | null;

    if (!res.ok) {
      return {
        health: null,
        error:
          body?.error ||
          `Desktop Companion returned HTTP ${res.status} on activation.`,
      };
    }

    const parsedFromActivate = normalizeHealthResponse(body);
    if (parsedFromActivate) {
      return { health: parsedFromActivate };
    }
    const probed = await probeCompanionBridge(cleanBase);
    return { health: probed };
  } catch (err) {
    return {
      health: null,
      error:
        err instanceof Error
          ? err.message
          : 'Desktop Companion unreachable.',
    };
  }
}

export async function pauseCompanionShield(
  baseUrl: string
): Promise<CompanionSyncResult> {
  try {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    const res = await fetchWithTimeout(`${cleanBase}/shield/pause`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const body = (await res
      .json()
      .catch(() => null)) as (Partial<CompanionHealthResponse> & {
      error?: string;
    }) | null;

    if (!res.ok) {
      return {
        health: null,
        error:
          body?.error ||
          `Desktop Companion returned HTTP ${res.status} on pause.`,
      };
    }
    return { health: normalizeHealthResponse(body) };
  } catch (err) {
    return {
      health: null,
      error:
        err instanceof Error
          ? err.message
          : 'Desktop Companion unreachable during pause.',
    };
  }
}

export async function resumeCompanionShield(
  baseUrl: string,
  targetEndAt: number
): Promise<CompanionSyncResult> {
  try {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    const res = await fetchWithTimeout(`${cleanBase}/shield/resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetEndAt }),
    });
    const body = (await res
      .json()
      .catch(() => null)) as (Partial<CompanionHealthResponse> & {
      error?: string;
    }) | null;

    if (!res.ok) {
      return {
        health: null,
        error:
          body?.error ||
          `Desktop Companion returned HTTP ${res.status} on resume.`,
      };
    }
    return { health: normalizeHealthResponse(body) };
  } catch (err) {
    return {
      health: null,
      error:
        err instanceof Error
          ? err.message
          : 'Desktop Companion unreachable during resume.',
    };
  }
}

export async function deactivateCompanionShield(
  baseUrl: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    const res = await fetchWithTimeout(`${cleanBase}/shield/deactivate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const body = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
    } | null;

    if (!res.ok || body?.ok === false) {
      return {
        ok: false,
        error:
          body?.error ||
          `Desktop Companion failed to release shield (HTTP ${res.status}).`,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Desktop Companion unreachable during deactivation.',
    };
  }
}

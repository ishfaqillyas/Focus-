// FOCUS Distraction Shield — Chromium MV3 Service Worker
// Syncs automatically with the FOCUS Desktop Companion Bridge (http://127.0.0.1:47291)
const BRIDGE_URL = 'http://127.0.0.1:47291/health';
const FALLBACK_DOMAINS = [
  'youtube.com',
  'instagram.com',
  'tiktok.com',
  'reddit.com',
  'facebook.com'
];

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
  if (alarm.name === 'focus-shield-sync') {
    void syncBlockingRules();
  }
});
chrome.runtime.onInstalled.addListener(() => {
  void syncBlockingRules();
});
chrome.runtime.onStartup.addListener(() => {
  void syncBlockingRules();
});
void syncBlockingRules();

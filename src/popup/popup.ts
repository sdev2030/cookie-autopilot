// Popup UI: permission prompt, global toggle, default action, per-site
// override, recent activity. Reads/writes chrome.storage.local only.

import { createStorage } from '../shared/storage';
import type { ConsentAction } from '../shared/types';

const storage = createStorage(chrome.storage.local);

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const ACTION_LABELS: Record<ConsentAction, string> = {
  reject: 'reject non-essential',
  'accept-necessary': 'accept necessary',
  'accept-all': 'accept all',
  none: 'off',
};

async function initPermission(): Promise<void> {
  const box = $('permission');
  const granted = await chrome.permissions.contains({ origins: ['<all_urls>'] });
  box.hidden = granted;
  $('grant').addEventListener('click', () => {
    void chrome.permissions.request({ origins: ['<all_urls>'] });
  });
}

async function initSettings(): Promise<void> {
  const settings = await storage.getSettings();
  const enabled = $('enabled') as HTMLInputElement;
  const action = $('action') as HTMLSelectElement;
  enabled.checked = settings.enabled;
  action.value = settings.defaultAction;
  enabled.addEventListener('change', () => {
    void storage.saveSettings({ enabled: enabled.checked });
  });
  action.addEventListener('change', () => {
    void storage.saveSettings({ defaultAction: action.value as ConsentAction });
  });
}

function initOverride(): void {
  $('override-save').addEventListener('click', () => {
    const domain = ($('override-domain') as HTMLInputElement).value.trim();
    const act = ($('override-action') as HTMLSelectElement).value as ConsentAction;
    if (domain) void storage.setOverride(domain, act);
  });
}

async function initLog(): Promise<void> {
  const list = $('log');
  const entries = await storage.getLog(8);
  if (entries.length === 0) {
    const li = document.createElement('li');
    li.textContent = 'No activity yet.';
    list.append(li);
    return;
  }
  for (const e of entries) {
    const li = document.createElement('li');
    const when = new Date(e.ts).toLocaleTimeString();
    const rule = e.ruleId ? ` (${e.ruleId})` : '';
    li.textContent = `${when} — ${e.domain}: ${e.outcome}${rule} [${ACTION_LABELS[e.action]}]`;
    list.append(li);
  }
}

async function init(): Promise<void> {
  await initPermission();
  await initSettings();
  initOverride();
  await initLog();
  $('options-link').addEventListener('click', (ev) => {
    ev.preventDefault();
    void chrome.runtime.openOptionsPage();
  });
}

void init();

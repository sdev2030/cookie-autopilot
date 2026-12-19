// Options page: global settings, scope lists, local export/import, log tools.
// Export/import use local files only (Blob + FileReader) — no network.

import { createStorage } from '../shared/storage';
import type { ConsentAction, ScopeMode, Settings } from '../shared/types';

const storage = createStorage(chrome.storage.local);

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const parseList = (value: string): string[] =>
  value
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

async function load(): Promise<void> {
  const s = await storage.getSettings();
  ($('enabled') as HTMLInputElement).checked = s.enabled;
  ($('defaultAction') as HTMLSelectElement).value = s.defaultAction;
  ($('scope') as HTMLSelectElement).value = s.scope;
  ($('allowlist') as HTMLTextAreaElement).value = s.allowlist.join('\n');
  ($('denylist') as HTMLTextAreaElement).value = s.denylist.join('\n');
}

function wireForm(): void {
  const save = (): void => {
    void storage.saveSettings({
      enabled: ($('enabled') as HTMLInputElement).checked,
      defaultAction: ($('defaultAction') as HTMLSelectElement).value as ConsentAction,
      scope: ($('scope') as HTMLSelectElement).value as ScopeMode,
      allowlist: parseList(($('allowlist') as HTMLTextAreaElement).value),
      denylist: parseList(($('denylist') as HTMLTextAreaElement).value),
    });
  };
  for (const id of ['enabled', 'defaultAction', 'scope', 'allowlist', 'denylist']) {
    $(id).addEventListener('change', save);
  }
}

function wireExport(): void {
  $('export').addEventListener('click', async () => {
    const [settings, overrides, log] = await Promise.all([
      storage.getSettings(),
      storage.getOverrides(),
      storage.getLog(1000),
    ]);
    const blob = new Blob([JSON.stringify({ settings, overrides, log }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cookie-autopilot-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  });
}

function wireImport(): Promise<void> {
  $('import').addEventListener('click', () => ($('import-file') as HTMLInputElement).click());
  ($('import-file') as HTMLInputElement).addEventListener('change', async () => {
    const file = ($('import-file') as HTMLInputElement).files?.[0];
    if (!file) return;
    const data = JSON.parse(await file.text()) as { settings?: Partial<Settings> };
    if (data.settings) await storage.saveSettings(data.settings);
    await load();
  });
  return Promise.resolve();
}

async function init(): Promise<void> {
  await load();
  wireForm();
  wireExport();
  wireImport();
  $('clear-log').addEventListener('click', () => void storage.clearLog());
}

void init();

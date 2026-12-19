// chrome.storage.local wrapper. Context-agnostic: usable from content scripts,
// popup, options page, and service worker. The storage backend is injected for
// testability; extension code passes chrome.storage.local.

import type { ConsentAction, LogEntry, Settings, SiteOverride } from './types';

export interface StorageLike {
  get(keys: string | string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
}

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  defaultAction: 'reject',
  scope: 'all',
  allowlist: [],
  denylist: [],
};

export const LOG_LIMIT = 200;

const KEY_SETTINGS = 'settings';
const KEY_OVERRIDES = 'overrides';
const KEY_LOG = 'log';

export function createStorage(api: StorageLike) {
  return {
    async getSettings(): Promise<Settings> {
      const res = await api.get(KEY_SETTINGS);
      const stored = res[KEY_SETTINGS] as Partial<Settings> | undefined;
      return { ...DEFAULT_SETTINGS, ...stored };
    },

    async saveSettings(patch: Partial<Settings>): Promise<Settings> {
      const next = { ...(await this.getSettings()), ...patch };
      await api.set({ [KEY_SETTINGS]: next });
      return next;
    },

    async ensureDefaults(): Promise<void> {
      const res = await api.get(KEY_SETTINGS);
      if (!res[KEY_SETTINGS]) await api.set({ [KEY_SETTINGS]: DEFAULT_SETTINGS });
    },

    async getOverrides(): Promise<SiteOverride[]> {
      const res = await api.get(KEY_OVERRIDES);
      const record = (res[KEY_OVERRIDES] ?? {}) as Record<string, ConsentAction>;
      return Object.entries(record).map(([domain, action]) => ({ domain, action }));
    },

    async setOverride(domain: string, action: ConsentAction): Promise<void> {
      const res = await api.get(KEY_OVERRIDES);
      const record = (res[KEY_OVERRIDES] ?? {}) as Record<string, ConsentAction>;
      record[domain] = action;
      await api.set({ [KEY_OVERRIDES]: record });
    },

    async getLog(limit = 50): Promise<LogEntry[]> {
      const res = await api.get(KEY_LOG);
      const log = (res[KEY_LOG] ?? []) as LogEntry[];
      return log.slice(0, limit);
    },

    async appendLog(entry: LogEntry): Promise<void> {
      const log = await this.getLog(LOG_LIMIT);
      await api.set({ [KEY_LOG]: [entry, ...log].slice(0, LOG_LIMIT) });
    },

    async clearLog(): Promise<void> {
      await api.remove(KEY_LOG);
    },
  };
}

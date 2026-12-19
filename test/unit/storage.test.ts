import { beforeEach, describe, expect, it } from 'vitest';
import { createStorage, DEFAULT_SETTINGS, LOG_LIMIT } from '../../src/shared/storage';
import type { StorageLike } from '../../src/shared/storage';
import type { LogEntry } from '../../src/shared/types';

class FakeStorage implements StorageLike {
  data = new Map<string, unknown>();

  async get(keys: string | string[]): Promise<Record<string, unknown>> {
    const list = Array.isArray(keys) ? keys : [keys];
    const out: Record<string, unknown> = {};
    for (const k of list) if (this.data.has(k)) out[k] = this.data.get(k);
    return out;
  }

  async set(items: Record<string, unknown>): Promise<void> {
    for (const [k, v] of Object.entries(items)) this.data.set(k, v);
  }

  async remove(keys: string | string[]): Promise<void> {
    const list = Array.isArray(keys) ? keys : [keys];
    for (const k of list) this.data.delete(k);
  }
}

const entry = (i: number): LogEntry => ({
  domain: `site${i}.com`,
  ruleId: null,
  detector: 'heuristic',
  action: 'reject',
  outcome: 'handled',
  ts: i,
});

describe('createStorage', () => {
  let api: FakeStorage;
  let storage: ReturnType<typeof createStorage>;

  beforeEach(() => {
    api = new FakeStorage();
    storage = createStorage(api);
  });

  it('returns defaults when nothing is stored', async () => {
    expect(await storage.getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('saves and reloads a settings patch', async () => {
    await storage.saveSettings({ defaultAction: 'accept-necessary' });
    const s = await storage.getSettings();
    expect(s.defaultAction).toBe('accept-necessary');
    expect(s.enabled).toBe(true);
  });

  it('ensureDefaults does not clobber user changes', async () => {
    await storage.saveSettings({ enabled: false });
    await storage.ensureDefaults();
    expect((await storage.getSettings()).enabled).toBe(false);
  });

  it('ensureDefaults writes defaults when empty', async () => {
    await storage.ensureDefaults();
    expect(await storage.getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('round-trips per-domain overrides', async () => {
    await storage.setOverride('example.com', 'accept-all');
    expect(await storage.getOverrides()).toEqual([{ domain: 'example.com', action: 'accept-all' }]);
  });

  it('appends log entries newest-first and caps the log', async () => {
    for (let i = 0; i < LOG_LIMIT + 5; i += 1) await storage.appendLog(entry(i));
    const log = await storage.getLog(1000);
    expect(log).toHaveLength(LOG_LIMIT);
    expect(log[0]?.domain).toBe(`site${LOG_LIMIT + 4}.com`);
  });

  it('clears the log', async () => {
    await storage.appendLog(entry(1));
    await storage.clearLog();
    expect(await storage.getLog()).toHaveLength(0);
  });
});

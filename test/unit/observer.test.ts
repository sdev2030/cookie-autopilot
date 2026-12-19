import { describe, expect, it } from 'vitest';
import { startConsentWatch } from '../../src/content/observer';

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('startConsentWatch', () => {
  it('scans after DOM mutations (debounced)', async () => {
    let scans = 0;
    const stop = startConsentWatch(
      () => {
        scans += 1;
      },
      document,
      { debounceMs: 10, scanDelaysMs: [] },
    );
    document.body.append(document.createElement('div'));
    await wait(40);
    stop();
    expect(scans).toBeGreaterThanOrEqual(1);
  });

  it('runs scheduled scans even without mutations', async () => {
    let scans = 0;
    const stop = startConsentWatch(
      () => {
        scans += 1;
      },
      document,
      { debounceMs: 1000, scanDelaysMs: [5, 10] },
    );
    await wait(40);
    stop();
    expect(scans).toBe(2);
  });

  it('scans once on first user gesture (click-to-open banners)', async () => {
    let scans = 0;
    const stop = startConsentWatch(
      () => {
        scans += 1;
      },
      document,
      { debounceMs: 1000, scanDelaysMs: [] },
    );
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await wait(10);
    stop();
    expect(scans).toBe(1);
  });

  it('stop() prevents further scans', async () => {
    let scans = 0;
    const stop = startConsentWatch(
      () => {
        scans += 1;
      },
      document,
      { debounceMs: 5, scanDelaysMs: [] },
    );
    document.body.append(document.createElement('div'));
    await wait(20);
    const before = scans;
    stop();
    document.body.append(document.createElement('section'));
    await wait(20);
    expect(scans).toBe(before);
  });
});

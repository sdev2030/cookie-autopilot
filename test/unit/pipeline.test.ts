import { describe, expect, it } from 'vitest';
import { createPipeline } from '../../src/content/pipeline';
import type { ConsentAction, LogEntry } from '../../src/shared/types';
import { loadFixture, mount } from '../helpers/fixtures';

const collectLogs = (): LogEntry[] => [];

const makePipeline = (logs: LogEntry[], opts: { action?: ConsentAction; win?: unknown } = {}) =>
  createPipeline({
    doc: document,
    win: opts.win ?? {},
    domain: 'test.site',
    action: opts.action ?? 'reject',
    log: (e) => void logs.push(e),
    delayMs: 5,
  });

describe('createPipeline', () => {
  it('handles an OneTrust banner via the API hook and logs it', async () => {
    const root = mount(loadFixture('onetrust'));
    root.querySelector('#onetrust-reject-all-handler')!.addEventListener('click', () => {
      root.querySelector('#onetrust-consent-banner')!.remove();
    });
    const logs = collectLogs();
    await makePipeline(logs, { win: { Optanon: {} } }).scan();
    expect(logs).toHaveLength(1);
    expect(logs[0]?.outcome).toBe('handled');
    expect(logs[0]?.detector).toBe('api');
    expect(logs[0]?.ruleId).toBe('onetrust');
  });

  it('falls back to rule selectors when no CMP global is present', async () => {
    const root = mount(loadFixture('cookiebot'));
    root.querySelector('.CybotCookiebotDialogBodyButtonDecline')!.addEventListener('click', () => {
      root.querySelector('#CybotCookiebotDialog')!.remove();
    });
    const logs = collectLogs();
    await makePipeline(logs).scan();
    expect(logs[0]?.outcome).toBe('handled');
    expect(logs[0]?.detector).toBe('selector');
    expect(logs[0]?.ruleId).toBe('cookiebot');
  });

  it('acts at most once per page load', async () => {
    const root = mount(loadFixture('onetrust'));
    let clicks = 0;
    root.querySelector('#onetrust-reject-all-handler')!.addEventListener('click', () => {
      clicks += 1;
      root.querySelector('#onetrust-consent-banner')!.setAttribute('style', 'display:none');
    });
    const logs = collectLogs();
    const pipeline = makePipeline(logs);
    await pipeline.scan();
    await pipeline.scan();
    expect(clicks).toBe(1);
    expect(logs).toHaveLength(1);
  });

  it('does nothing on pages without consent UI', async () => {
    mount(loadFixture('newsletter'));
    const logs = collectLogs();
    await makePipeline(logs).scan();
    expect(logs).toHaveLength(0);
  });

  it('reports unhandled (once) when a consent container exists but nothing is actionable', async () => {
    mount('<div class="cookie-banner"><p>We use cookies</p><button>Continue</button></div>');
    const logs = collectLogs();
    const pipeline = makePipeline(logs);
    await pipeline.scan();
    await pipeline.scan();
    expect(logs).toHaveLength(1);
    expect(logs[0]?.outcome).toBe('unhandled');
  });

  it('ignores an empty visible CMP wrapper container', async () => {
    mount(
      '<div id="onetrust-consent-sdk"><div class="onetrust-pc-dark-filter" style="display:none"></div></div>',
    );
    const logs = collectLogs();
    await makePipeline(logs).scan();
    expect(logs).toHaveLength(0);
  });

  it('does not report unhandled for hidden consent elements', async () => {
    mount('<div class="cookie-banner" style="display:none"><p>We use cookies</p></div>');
    const logs = collectLogs();
    await makePipeline(logs).scan();
    expect(logs).toHaveLength(0);
  });

  it('ignores AEM/CMF "cmp-*" content classes (not consent)', async () => {
    mount('<div class="cmp-container cmp-experiencefragment"><p>Content fragment</p></div>');
    const logs = collectLogs();
    await makePipeline(logs).scan();
    expect(logs).toHaveLength(0);
  });

  it('ignores hashed cmp-prefixed component classes (aboutyou pattern)', async () => {
    mount('<div class="cmph80b"><p>Tall</p></div>');
    const logs = collectLogs();
    await makePipeline(logs).scan();
    expect(logs).toHaveLength(0);
  });

  it('ignores cookie statements in the site footer (Wikipedia pattern)', async () => {
    mount('<footer><a id="footer-places-cookiestatement" href="#">Cookie statement</a></footer>');
    const logs = collectLogs();
    await makePipeline(logs).scan();
    expect(logs).toHaveLength(0);
  });

  it('never acts when the effective action is "none"', async () => {
    const root = mount(loadFixture('onetrust'));
    let clicks = 0;
    root.querySelector('#onetrust-reject-all-handler')!.addEventListener('click', () => {
      clicks += 1;
    });
    const logs = collectLogs();
    await makePipeline(logs, { action: 'none', win: { Optanon: {} } }).scan();
    expect(clicks).toBe(0);
    expect(logs).toHaveLength(0);
  });
});

import { describe, expect, it } from 'vitest';
import { performAction } from '../../src/content/actions';
import type { ConsentCandidate } from '../../src/shared/types';
import { mount } from '../helpers/fixtures';

const BANNER = `
  <div class="banner">
    <p>We use cookies</p>
    <button class="reject-btn">Reject all</button>
  </div>`;

const simpleCandidate = (root: HTMLElement): ConsentCandidate => ({
  detector: 'heuristic',
  ruleId: null,
  container: root.querySelector('.banner')!,
  button: root.querySelector('.reject-btn'),
  flow: null,
  confidence: 0.9,
});

describe('performAction', () => {
  it('clicks the reject button and reports handled when the banner disappears', async () => {
    const root = mount(BANNER);
    root.querySelector('.reject-btn')!.addEventListener('click', () => {
      root.querySelector('.banner')!.remove();
    });
    const ok = await performAction(simpleCandidate(root), { delayMs: 5 });
    expect(ok).toBe(true);
  });

  it('reports not-handled when the banner stays visible', async () => {
    const root = mount(BANNER);
    const ok = await performAction(simpleCandidate(root), { delayMs: 5 });
    expect(ok).toBe(false);
  });

  it('runs the preferences flow: open prefs, uncheck categories, save', async () => {
    const root = mount(`
      <div class="banner">
        <p>Cookie consent</p>
        <button class="prefs-btn">Settings</button>
        <div class="prefs-panel">
          <input type="checkbox" class="cat" checked />
          <input type="checkbox" class="cat" checked />
          <button class="save-btn">Save</button>
        </div>
      </div>`);
    let prefsClicked = false;
    let saveClicked = false;
    root.querySelector('.prefs-btn')!.addEventListener('click', () => {
      prefsClicked = true;
    });
    root.querySelector('.save-btn')!.addEventListener('click', () => {
      saveClicked = true;
      root.querySelector('.banner')!.remove();
    });
    const candidate: ConsentCandidate = {
      detector: 'selector',
      ruleId: 'test',
      container: root.querySelector('.banner')!,
      button: null,
      flow: {
        prefsButton: root.querySelector('.prefs-btn')!,
        saveButton: root.querySelector('.save-btn')!,
        checkboxes: Array.from(root.querySelectorAll('.cat')),
      },
      confidence: 1,
    };
    const ok = await performAction(candidate, { delayMs: 5 });
    expect(prefsClicked).toBe(true);
    expect(saveClicked).toBe(true);
    const allUnchecked = Array.from(root.querySelectorAll('.cat')).every(
      (cb) => !(cb as HTMLInputElement).checked,
    );
    expect(allUnchecked).toBe(true);
    expect(ok).toBe(true);
  });

  it('returns false when there is nothing to click', async () => {
    const root = mount('<div class="banner"><p>cookies</p></div>');
    const candidate: ConsentCandidate = {
      detector: 'heuristic',
      ruleId: null,
      container: root.querySelector('.banner')!,
      button: null,
      flow: null,
      confidence: 0.9,
    };
    expect(await performAction(candidate, { delayMs: 5 })).toBe(false);
  });

  it('treats a page reload triggered by the click as handled', async () => {
    const root = mount(BANNER);
    root.querySelector('.reject-btn')!.addEventListener('click', () => {
      window.dispatchEvent(new Event('pagehide'));
    });
    const ok = await performAction(simpleCandidate(root), { delayMs: 50 });
    expect(ok).toBe(true);
  });
});

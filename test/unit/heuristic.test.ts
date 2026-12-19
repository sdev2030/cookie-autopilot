import { describe, expect, it } from 'vitest';
import { classifyPhrase, findHeuristicCandidates } from '../../src/content/detectors/heuristic';
import { loadFixture, mount } from '../helpers/fixtures';

describe('classifyPhrase', () => {
  it('classifies reject-family phrases', () => {
    expect(classifyPhrase('Reject All')).toBe('reject');
    expect(classifyPhrase('Decline all')).toBe('reject');
    expect(classifyPhrase('Continue without accepting')).toBe('reject');
    expect(classifyPhrase('Rechazar todas')).toBe('reject');
  });

  it('classifies necessary-only phrases as necessary, not reject', () => {
    expect(classifyPhrase('Accept only necessary')).toBe('necessary');
  });

  it('classifies essential-only phrases as necessary', () => {
    expect(classifyPhrase('Accept only essential cookies')).toBe('necessary');
    expect(classifyPhrase('Essential cookies only')).toBe('necessary');
  });

  it('classifies blanket-accept phrases as accept-all', () => {
    expect(classifyPhrase('Accept all')).toBe('accept-all');
    expect(classifyPhrase('I agree')).toBe('accept-all');
  });

  it('returns null for non-consent text', () => {
    expect(classifyPhrase('Subscribe to our newsletter')).toBeNull();
    expect(classifyPhrase('Buy now')).toBeNull();
  });
});

describe('findHeuristicCandidates', () => {
  it('finds a reject button inside a cookie banner', () => {
    const root = mount(loadFixture('generic-reject'));
    const candidates = findHeuristicCandidates(root);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.button?.textContent?.trim()).toBe('Decline all');
    expect(candidates[0]?.confidence).toBeGreaterThanOrEqual(0.6);
  });

  it('ignores non-consent dialogs (newsletter signup)', () => {
    const root = mount(loadFixture('newsletter'));
    expect(findHeuristicCandidates(root)).toHaveLength(0);
  });

  it('never proposes blanket-accept buttons', () => {
    const root = mount(`
      <div class="cookie-consent">
        <p>Cookie settings</p>
        <button>Accept all</button>
      </div>`);
    expect(findHeuristicCandidates(root)).toHaveLength(0);
  });

  it('finds the essential-cookies button in an EC-style banner', () => {
    const root = mount(`
      <div id="cookie-consent-banner" class="wt-cck--banner">
        <p>This site uses cookies. Visit our cookies policy page.</p>
        <button>Accept all cookies</button>
        <button>Accept only essential cookies</button>
      </div>`);
    const candidates = findHeuristicCandidates(root);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.button?.textContent?.trim()).toBe('Accept only essential cookies');
  });

  it('skips hidden banners', () => {
    const root = mount(`
      <div class="cookie-banner" style="display:none">
        <p>We use cookies</p>
        <button>Reject all</button>
      </div>`);
    expect(findHeuristicCandidates(root)).toHaveLength(0);
  });

  it('skips reject buttons outside any consent context', () => {
    const root = mount(`
      <div class="widget">
        <p>Special offer ends soon</p>
        <button>Reject all</button>
      </div>`);
    expect(findHeuristicCandidates(root)).toHaveLength(0);
  });
});

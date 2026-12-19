import { describe, expect, it } from 'vitest';
import { findRuleCandidates } from '../../src/content/detectors/selectors';
import { getRules } from '../../src/shared/rules';
import { loadFixture, mount } from '../helpers/fixtures';

const rules = getRules();

describe('findRuleCandidates', () => {
  it('matches OneTrust markup and picks the reject button', () => {
    const root = mount(loadFixture('onetrust'));
    const candidates = findRuleCandidates(root, rules, 'reject');
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.ruleId).toBe('onetrust');
    expect(candidates[0]?.detector).toBe('selector');
    expect(candidates[0]?.button?.id).toBe('onetrust-reject-all-handler');
    expect(candidates[0]?.confidence).toBe(1);
  });

  it('matches Cookiebot markup', () => {
    const root = mount(loadFixture('cookiebot'));
    const candidates = findRuleCandidates(root, rules, 'reject');
    expect(candidates[0]?.ruleId).toBe('cookiebot');
    expect(candidates[0]?.button?.className).toContain('CybotCookiebotDialogBodyButtonDecline');
  });

  it('picks the accept-all button for the accept-all action', () => {
    const root = mount(loadFixture('onetrust'));
    const candidates = findRuleCandidates(root, rules, 'accept-all');
    expect(candidates[0]?.button?.id).toBe('onetrust-accept-btn-handler');
  });

  it('builds a preferences flow when the rule has no direct button', () => {
    const root = mount(`
      <div class="cmplz-cookiebanner">
        <p>Cookie banner</p>
        <button class="cmplz-manage-consent">Manage consent</button>
        <div class="prefs"><button class="cmplz-save-consent">Save</button></div>
      </div>`);
    const candidates = findRuleCandidates(root, rules, 'reject');
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.button).toBeNull();
    expect(candidates[0]?.flow?.prefsButton.className).toBe('cmplz-manage-consent');
    expect(candidates[0]?.flow?.saveButton?.className).toBe('cmplz-save-consent');
  });

  it('skips hidden banners', () => {
    const root = mount(`<div style="display:none">${loadFixture('onetrust')}</div>`);
    expect(findRuleCandidates(root, rules, 'reject')).toHaveLength(0);
  });

  it('picks the first visible match when earlier matches are hidden (IKEA pattern)', () => {
    const root = mount(`
      <div class="onetrust-pc-dark-filter" style="display:none"></div>
      <div id="onetrust-banner-sdk">
        <p>We use cookies</p>
        <button id="onetrust-reject-all-handler">Reject All</button>
      </div>`);
    const candidates = findRuleCandidates(root, rules, 'reject');
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.container.id).toBe('onetrust-banner-sdk');
  });

  it('skips a visible match without buttons and acts on the actionable one (deloitte pattern)', () => {
    const root = mount(`
      <div class="onetrust-pc-dark-filter" style="position:fixed;inset:0"></div>
      <div id="onetrust-banner-sdk">
        <p>We use cookies</p>
        <button id="onetrust-reject-all-handler">Decline all optional cookies</button>
      </div>`);
    const candidates = findRuleCandidates(root, rules, 'reject');
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.container.id).toBe('onetrust-banner-sdk');
  });

  it('returns nothing when no rule matches', () => {
    const root = mount('<div><p>Hello</p><button>Buy</button></div>');
    expect(findRuleCandidates(root, rules, 'reject')).toHaveLength(0);
  });
});

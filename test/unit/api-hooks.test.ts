import { describe, expect, it } from 'vitest';
import { findApiCandidate } from '../../src/content/detectors/api-hooks';
import { getRules } from '../../src/shared/rules';
import { loadFixture, mount } from '../helpers/fixtures';

const rules = getRules();

describe('findApiCandidate', () => {
  it('detects OneTrust via its global API object', () => {
    const root = mount(loadFixture('onetrust'));
    const candidate = findApiCandidate({ Optanon: {} }, root, rules, 'reject');
    expect(candidate?.detector).toBe('api');
    expect(candidate?.ruleId).toBe('onetrust');
    expect(candidate?.button?.id).toBe('onetrust-reject-all-handler');
  });

  it('detects Cookiebot via its global API object', () => {
    const root = mount(loadFixture('cookiebot'));
    const candidate = findApiCandidate({ Cookiebot: {} }, root, rules, 'reject');
    expect(candidate?.ruleId).toBe('cookiebot');
    expect(candidate?.button?.className).toContain('CybotCookiebotDialogBodyButtonDecline');
  });

  it('returns null when no CMP global is present', () => {
    const root = mount(loadFixture('onetrust'));
    expect(findApiCandidate({}, root, rules, 'reject')).toBeNull();
  });

  it('returns null when the API global exists but there is nothing to click', () => {
    const root = mount('<div id="onetrust-banner-sdk"><p>We use cookies</p></div>');
    expect(findApiCandidate({ Optanon: {} }, root, rules, 'reject')).toBeNull();
  });
});

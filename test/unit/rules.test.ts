import { describe, expect, it } from 'vitest';
import { getRules } from '../../src/shared/rules';

describe('rule registry', () => {
  const rules = getRules();

  it('ships curated rules for the major CMPs', () => {
    expect(rules.length).toBeGreaterThanOrEqual(7);
  });

  it('has unique ids', () => {
    const ids = rules.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('makes every rule actionable (button selector or API hook)', () => {
    for (const rule of rules) {
      const actionable =
        rule.rejectButton ||
        rule.continueWithout ||
        rule.acceptNecessary ||
        rule.acceptAllButton ||
        rule.prefsButton ||
        rule.api;
      expect(actionable, `rule ${rule.id} has no actionable selector`).toBeTruthy();
    }
  });
});

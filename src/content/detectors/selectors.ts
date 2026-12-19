// Rule-based detector: curated CMP selector rules -> candidates.
// Rules are bundled data (src/rules/*.json); nothing is fetched at runtime.

import type { CmpRule, ConsentAction, ConsentCandidate, ConsentFlow } from '../../shared/types';
import { isVisible } from '../dom';

function selectButton(rule: CmpRule, action: ConsentAction, scope: Element): Element | null {
  const selectors: Array<string | undefined> =
    action === 'reject'
      ? [rule.rejectButton, rule.continueWithout]
      : action === 'accept-necessary'
        ? [rule.acceptNecessary]
        : action === 'accept-all'
          ? [rule.acceptAllButton]
          : [];
  for (const selector of selectors) {
    if (!selector) continue;
    const el = scope.querySelector(selector);
    if (el && isVisible(el)) return el;
  }
  return null;
}

function buildFlow(rule: CmpRule, scope: Element): ConsentFlow | null {
  if (!rule.prefsButton) return null;
  const prefsButton = scope.querySelector(rule.prefsButton);
  if (!prefsButton || !isVisible(prefsButton)) return null;
  const saveButton = rule.saveButton ? scope.querySelector(rule.saveButton) : null;
  const checkboxes = rule.categoryCheckbox
    ? Array.from(scope.querySelectorAll(rule.categoryCheckbox))
    : [];
  return { prefsButton, saveButton, checkboxes };
}

/** Candidates from curated rules matching the requested action, in rule order. */
export function findRuleCandidates(
  root: ParentNode,
  rules: CmpRule[],
  action: ConsentAction,
): ConsentCandidate[] {
  const candidates: ConsentCandidate[] = [];
  if (action === 'none') return candidates;
  for (const rule of rules) {
    if (!rule.banner) continue;
    // A CMP may have several elements matching the banner selector (hidden
    // backdrops, a preferences panel, the banner itself — deloitte.com keeps
    // its backdrop visible). Use the first visible match that actually offers
    // the requested action, not merely the first in document order.
    for (const match of root.querySelectorAll(rule.banner)) {
      if (!isVisible(match)) continue;
      const button = selectButton(rule, action, match);
      const flow = button ? null : buildFlow(rule, match);
      if (!button && !flow) continue;
      candidates.push({
        detector: 'selector',
        ruleId: rule.id,
        container: match,
        button,
        flow,
        confidence: 1,
      });
      break; // first actionable match wins for this rule
    }
  }
  return candidates;
}

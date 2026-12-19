// CMP API-hook detector: confirm a banner via the CMP's own JS global, then
// delegate to the rule selectors for the actual click target. Detection only —
// the click itself is always a plain DOM interaction, never a network call.

import type { CmpApi, CmpRule, ConsentAction, ConsentCandidate } from '../../shared/types';
import { findRuleCandidates } from './selectors';

const API_GLOBAL: Record<CmpApi, string> = {
  onetrust: 'Optanon',
  cookiebot: 'Cookiebot',
};

export function findApiCandidate(
  win: unknown,
  doc: ParentNode,
  rules: CmpRule[],
  action: ConsentAction,
): ConsentCandidate | null {
  const globals = (win ?? {}) as Record<string, unknown>;
  for (const rule of rules) {
    if (!rule.api) continue;
    if (!(API_GLOBAL[rule.api] in globals)) continue;
    const scoped = rules.filter((r) => r.id === rule.id);
    const candidate = findRuleCandidates(doc, scoped, action)[0];
    if (candidate) return { ...candidate, detector: 'api' };
  }
  return null;
}

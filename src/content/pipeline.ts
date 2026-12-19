// Orchestration: detection pipeline (API hooks -> rules -> heuristics), action,
// verification, and local logging. Dependency-injected so tests need no chrome.*.
// Deterministic code only — no models, no network, ever.

import { MIN_CONFIDENCE } from '../shared/constants';
import { getRules } from '../shared/rules';
import type { ConsentAction, ConsentCandidate, LogEntry, Outcome } from '../shared/types';
import { performAction } from './actions';
import { findApiCandidate } from './detectors/api-hooks';
import { findHeuristicCandidates } from './detectors/heuristic';
import { findRuleCandidates } from './detectors/selectors';
import { isVisible } from './dom';

export interface PipelineDeps {
  doc: Document;
  win: unknown;
  domain: string;
  action: ConsentAction;
  log: (entry: LogEntry) => void;
  delayMs?: number;
}

// Bare "cmp" is deliberately absent: CMS frameworks (AEM cmp-container, hashed
// cmp* component classes) collide with consent-management-platform abbreviations.
const CONSENT_SIGNAL =
  /cookie|consent|gdpr|ccpa|privac|onetrust|cookiebot|didomi|sourcepoint|trustarc|usercentrics|complianz|termly|ketch|qc-cmp/;

const INTERACTIVE = 'button, a, [role="button"], input';

/** True when the page shows a visible consent container outside site footers
 *  that actually holds interactive elements. Footer cookie statements, hidden
 *  pre-render elements, and empty CMP wrapper containers are not banners. */
function hasConsentSignal(doc: Document): boolean {
  return Array.from(doc.querySelectorAll('[id], [class]')).some((el) => {
    if (el.closest('footer')) return false;
    if (!isVisible(el)) return false;
    if (!el.querySelector(INTERACTIVE)) return false;
    return CONSENT_SIGNAL.test(`${el.id} ${el.getAttribute('class') ?? ''}`.toLowerCase());
  });
}

export function createPipeline(deps: PipelineDeps) {
  let acted = false;
  let reportedUnhandled = false;

  const emit = (outcome: Outcome, candidate: ConsentCandidate | null): void => {
    deps.log({
      domain: deps.domain,
      ruleId: candidate?.ruleId ?? null,
      detector: candidate?.detector ?? null,
      action: deps.action,
      outcome,
      ts: Date.now(),
    });
  };

  async function scan(): Promise<void> {
    if (acted || deps.action === 'none') return;
    const rules = getRules();
    const candidates = [
      findApiCandidate(deps.win, deps.doc, rules, deps.action),
      ...findRuleCandidates(deps.doc, rules, deps.action),
      ...findHeuristicCandidates(deps.doc),
    ].filter((c): c is ConsentCandidate => c !== null && c.confidence >= MIN_CONFIDENCE);

    const best = candidates[0];
    if (!best) {
      if (hasConsentSignal(deps.doc) && !reportedUnhandled) {
        reportedUnhandled = true;
        emit('unhandled', null);
      }
      return;
    }
    acted = true; // one action per page load, always
    const handled = await performAction(best, { delayMs: deps.delayMs });
    emit(handled ? 'handled' : 'failed', best);
  }

  return { scan };
}

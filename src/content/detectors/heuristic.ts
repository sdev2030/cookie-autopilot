// Generic heuristic detector: find reject / necessary-only buttons by phrase,
// gated by consent context so non-consent dialogs are never touched.
// Deterministic text matching only — no models, no external calls.

import {
  ACCEPT_ALL_PHRASES,
  CONSENT_KEYWORDS,
  MAX_CONTEXT_DEPTH,
  NECESSARY_PHRASES,
  REJECT_PHRASES,
} from '../../shared/constants';
import type { ConsentCandidate } from '../../shared/types';
import { isVisible } from '../dom';

export type PhraseFamily = 'reject' | 'necessary' | 'accept-all';

const CLICKABLE = 'button, a, [role="button"], input[type="button"], input[type="submit"]';

const normalize = (text: string): string =>
  text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!]+$/, '');

const hasKeyword = (text: string): boolean =>
  CONSENT_KEYWORDS.some((keyword) => text.includes(keyword));

/** Which consent-action family a label belongs to. Longest match wins, so
 *  "Accept only necessary" resolves to necessary, not reject or accept-all. */
export function classifyPhrase(raw: string): PhraseFamily | null {
  const text = normalize(raw);
  if (!text) return null;
  const candidates = [
    ...NECESSARY_PHRASES.map((phrase) => ({ phrase, family: 'necessary' as const })),
    ...REJECT_PHRASES.map((phrase) => ({ phrase, family: 'reject' as const })),
    ...ACCEPT_ALL_PHRASES.map((phrase) => ({ phrase, family: 'accept-all' as const })),
  ];
  let best: { phrase: string; family: PhraseFamily } | null = null;
  for (const candidate of candidates) {
    if (!text.includes(candidate.phrase)) continue;
    if (!best || candidate.phrase.length > best.phrase.length) best = candidate;
  }
  return best?.family ?? null;
}

/** Nearest ancestor (or self) carrying consent vocabulary in text, id, or class. */
function findConsentContext(el: Element): Element | null {
  let node: Element | null = el;
  for (let depth = 0; node && depth < MAX_CONTEXT_DEPTH; depth += 1, node = node.parentElement) {
    const marker = `${node.id} ${node.getAttribute('class') ?? ''}`;
    if (hasKeyword(marker) || hasKeyword(node.textContent ?? '')) return node;
  }
  return null;
}

export function hasConsentContext(el: Element): boolean {
  return findConsentContext(el) !== null;
}

function elementLabel(el: Element): string {
  const own = el.tagName === 'INPUT' ? (el as HTMLInputElement).value : (el.textContent ?? '');
  const label = el.getAttribute('aria-label') ?? el.getAttribute('title') ?? '';
  return `${own} ${label}`.trim();
}

/** Scan for reject/necessary-only buttons inside a consent context.
 *  Blanket-accept buttons are never proposed — safety first. */
export function findHeuristicCandidates(root: ParentNode): ConsentCandidate[] {
  const candidates: ConsentCandidate[] = [];
  const seen = new Set<Element>();
  root.querySelectorAll(CLICKABLE).forEach((el) => {
    const family = classifyPhrase(elementLabel(el));
    if (family !== 'reject' && family !== 'necessary') return;
    if (!isVisible(el) || !hasConsentContext(el)) return;
    const container = findConsentContext(el) ?? el;
    if (seen.has(container)) return;
    seen.add(container);
    candidates.push({
      detector: 'heuristic',
      ruleId: null,
      container,
      button: el,
      flow: null,
      confidence: family === 'reject' ? 0.85 : 0.9,
    });
  });
  return candidates;
}

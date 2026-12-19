// Execute the consent action and verify the banner actually went away.
// One action per page load is enforced by the pipeline, not here.

import type { ConsentCandidate, ConsentFlow } from '../shared/types';
import { isVisible, sleep } from './dom';

const DEFAULT_VERIFY_DELAY_MS = 400;

/** Element.click() exists on HTMLElement/SVGElement; candidates hold Element. */
const click = (el: Element): void => {
  (el as HTMLElement).click();
};

function isDismissed(container: Element): boolean {
  return !container.isConnected || !isVisible(container);
}

async function runFlow(flow: ConsentFlow, delayMs: number): Promise<void> {
  click(flow.prefsButton);
  await sleep(delayMs);
  for (const checkbox of flow.checkboxes) {
    (checkbox as HTMLInputElement).checked = false;
  }
  if (flow.saveButton) click(flow.saveButton);
}

/** Resolve true if the page unloads (a click triggered navigation/reload) in time. */
function waitForUnload(ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const cleanup = (): void => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', onUnload);
    };
    const onUnload = (): void => {
      cleanup();
      resolve(true);
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve(false);
    }, ms);
    window.addEventListener('pagehide', onUnload);
  });
}

/** Click through for the candidate's action; resolves true when the banner is gone. */
export async function performAction(
  candidate: ConsentCandidate,
  opts: { delayMs?: number } = {},
): Promise<boolean> {
  const delayMs = opts.delayMs ?? DEFAULT_VERIFY_DELAY_MS;
  if (!candidate.button && !candidate.flow) return false;
  // Attach before clicking: a click may immediately navigate/reload the page,
  // which destroys this context — treat that as handled (sites reload after consent).
  const unloaded = waitForUnload(delayMs);
  if (candidate.button) {
    click(candidate.button);
  } else if (candidate.flow) {
    await runFlow(candidate.flow, delayMs);
  }
  if (await unloaded) return true;
  return isDismissed(candidate.container);
}

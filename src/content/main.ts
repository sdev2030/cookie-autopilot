// Content-script bootstrap: wire storage, scope, and the detection pipeline
// into the page watcher. All state stays in chrome.storage.local.

import { getEffectiveAction, isDomainInScope } from '../shared/scope';
import { createStorage } from '../shared/storage';
import { createPipeline } from './pipeline';
import { startConsentWatch } from './observer';

async function main(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
  const storage = createStorage(chrome.storage.local);

  const settings = await storage.getSettings();
  if (!settings.enabled) return;

  const domain = location.hostname;
  if (!isDomainInScope(domain, settings)) return;

  const action = getEffectiveAction(domain, settings, await storage.getOverrides());
  if (action === 'none') return;

  const pipeline = createPipeline({
    doc: document,
    win: window,
    domain,
    action,
    log: (entry) => void storage.appendLog(entry),
  });

  await pipeline.scan();
  startConsentWatch(() => void pipeline.scan(), document);
}

void main();

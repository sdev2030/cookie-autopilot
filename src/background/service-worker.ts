// MV3 service worker: seed default settings on install/update.
// No network, no timers, no remote rule loading — ever.

import { createStorage } from '../shared/storage';

chrome.runtime.onInstalled.addListener(() => {
  void createStorage(chrome.storage.local).ensureDefaults();
});

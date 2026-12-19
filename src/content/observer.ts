// Watches the page for consent UI and triggers pipeline scans.
// Covers late-injected banners (MutationObserver), slow CMPs (delayed scans),
// and click-to-open banners (first user gesture).

export interface WatchOptions {
  debounceMs?: number;
  scanDelaysMs?: number[];
}

export function startConsentWatch(
  scan: () => void,
  doc: Document,
  opts: WatchOptions = {},
): () => void {
  const debounceMs = opts.debounceMs ?? 200;
  const delays = opts.scanDelaysMs ?? [1000, 3000, 7000];

  let timer: ReturnType<typeof setTimeout> | null = null;
  const debouncedScan = (): void => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(scan, debounceMs);
  };

  const observer = new MutationObserver(debouncedScan);
  observer.observe(doc.documentElement, { childList: true, subtree: true });

  const timers = delays.map((d) => setTimeout(scan, d));

  const onGesture = (): void => scan();
  doc.addEventListener('click', onGesture, { capture: true, once: true });

  return () => {
    observer.disconnect();
    if (timer) clearTimeout(timer);
    for (const t of timers) clearTimeout(t);
    doc.removeEventListener('click', onGesture, { capture: true });
  };
}

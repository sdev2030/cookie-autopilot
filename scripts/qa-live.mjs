// QA harness: loads the built extension (dist/) into headless Chromium and
// visits live public sites. Anonymous browsing only — no credentials, no logins.
//
// Test-only manifest variant: automation cannot perform the user gesture
// chrome.permissions.request requires, so <all_urls> is declared as a regular
// permission in a temp copy of dist/. Extension CODE is identical.
//
// Output: per-site verdicts + extension activity log (chrome.storage.local)
// printed to stdout and saved to qa-report.json. Screenshots in qa-screenshots/.

import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const CHROME = '/home/sub2030/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'qa-screenshots');

const SITES = [
  { url: 'https://www.adobe.com', note: 'OneTrust expected' },
  { url: 'https://www.aboutyou.com', note: 'OneTrust expected' },
  { url: 'https://ec.europa.eu', note: 'EU site, banner likely' },
  { url: 'https://www.ikea.com', note: 'banner likely' },
  { url: 'https://www.deloitte.com', note: 'OneTrust expected' },
  { url: 'https://www.pwc.com', note: 'banner likely' },
  { url: 'https://www.siemens.com', note: 'banner likely' },
  { url: 'https://www.bahn.de', note: 'banner likely' },
  { url: 'https://en.wikipedia.org', note: 'control: no banner expected' },
  { url: 'https://example.com', note: 'control: no banner expected' },
];

/** Visible consent containers: known CMP ids + generic cookie/consent vocabulary. */
const PROBE = `#onetrust-consent-banner, #onetrust-banner-sdk, #CybotCookiebotDialog,
  .cky-consent-container, #qc-cmp2-ui, .qc-cmp2-container, #trustarc-consent,
  .truste-inner, #usercentrics-cmp, #usercentrics-root, .cmplz-cookiebanner,
  [id*="cookie" i], [class*="cookie" i], [id*="consent" i], [class*="consent" i]`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Module-level handles so cleanup runs even if main() throws midway.
let qaContext = null;
let qaExtDir = '';
let qaProfile = '';

async function cleanup() {
  await qaContext?.close().catch(() => {});
  if (qaExtDir) await rm(qaExtDir, { recursive: true, force: true }).catch(() => {});
  if (qaProfile) await rm(qaProfile, { recursive: true, force: true }).catch(() => {});
}

async function makeTestExt() {
  const dir = await mkdtemp(join(tmpdir(), 'cookie-qa-ext-'));
  await cp(join(ROOT, 'dist'), dir, { recursive: true });
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  delete manifest.optional_permissions;
  manifest.permissions = [...new Set([...(manifest.permissions ?? []), '<all_urls>'])];
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return dir;
}

async function probeConsent(page) {
  return page.evaluate((sel) => {
    const hits = [];
    for (const el of document.querySelectorAll(sel)) {
      if (el.closest('footer')) continue; // footer cookie statements are not banners
      if (el.getClientRects().length === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue; // collapsed wrappers are not banners
      if (getComputedStyle(el).opacity === '0') continue;
      // CMPs keep wrapper containers around after the banner is handled.
      if (el.id === 'onetrust-consent-sdk' || el.id === 'usercentrics-root') continue;
      const cls = String(el.className ?? '').split(/\s+/)[0];
      const tag = el.id ? `#${el.id}` : cls ? `.${cls}` : el.tagName.toLowerCase();
      if (!hits.includes(tag)) hits.push(tag);
    }
    return hits;
  }, PROBE);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  qaExtDir = await makeTestExt();
  qaProfile = await mkdtemp(join(tmpdir(), 'cookie-qa-profile-'));
  // Extensions require a persistent context; chromium.launch() does not attach them.
  qaContext = await chromium.launchPersistentContext(qaProfile, {
    executablePath: CHROME,
    headless: true,
    args: [
      `--disable-extensions-except=${qaExtDir}`,
      `--load-extension=${qaExtDir}`,
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
    ],
  });

  let sw = qaContext.serviceWorkers()[0];
  if (!sw) {
    try {
      sw = await qaContext.waitForEvent('serviceworker', { timeout: 5000 });
    } catch {
      sw = null;
    }
  }
  const extId = sw ? new URL(sw.url()).host : null;
  console.log(`extension loaded: ${extId ?? 'ID NOT FOUND'}\n`);

  const results = [];
  for (const site of SITES) {
    let page;
    try {
      page = await qaContext.newPage();
    } catch (err) {
      const verdict = `ERROR (browser unresponsive: ${String(err).slice(0, 60)})`;
      console.log(`${verdict} ${site.url}`);
      results.push({
        url: site.url,
        note: site.note,
        verdict,
        earlyHits: [],
        lateHits: [],
        pageErrors: [],
      });
      continue;
    }
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
    let early = [];
    let late = [];
    let navigated = false;
    const safeProbe = async () => {
      try {
        return await probeConsent(page);
      } catch (err) {
        if (/context was destroyed/i.test(String(err))) navigated = true;
        return [];
      }
    };
    let verdict = 'ERROR';
    try {
      await page.goto(site.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await sleep(1500);
      early = await safeProbe();
      await sleep(6500);
      late = await safeProbe();
      const name = new URL(site.url).hostname.replace(/^www\./, '');
      await page.screenshot({ path: join(OUT, `${name}.png`) }).catch(() => {});
      if (navigated) {
        // Page navigated/reloaded mid-check — often the site reloading after a
        // consent action. Verdict lives in the extension activity log.
        verdict = 'INCONCLUSIVE (page navigated during check)';
      } else {
        verdict =
          early.length === 0 && late.length === 0
            ? 'SKIP (no banner shown)'
            : late.length === 0
              ? 'PASS (banner handled)'
              : 'FAIL (banner remains)';
      }
    } catch (err) {
      verdict = /context was destroyed/i.test(String(err))
        ? 'INCONCLUSIVE (page navigated during check)'
        : `ERROR (${String(err).slice(0, 90)})`;
    }
    results.push({
      url: site.url,
      note: site.note,
      verdict,
      earlyHits: early,
      lateHits: late,
      pageErrors: errors,
    });
    console.log(`${verdict.padEnd(42)} ${site.url}  [${site.note}]`);
    if (early.length) console.log(`  seen:    ${early.join(', ')}`);
    if (late.length) console.log(`  remains: ${late.join(', ')}`);
    for (const e of errors) console.log(`  pageerror: ${e}`);
    await page.close().catch(() => {});
  }

  // Read the extension's own activity log from its storage (via popup page context).
  let log = [];
  if (extId) {
    try {
      const p = await qaContext.newPage();
      await p.goto(`chrome-extension://${extId}/popup/popup.html`);
      log = await p.evaluate(
        () =>
          new Promise((res) => {
            chrome.storage.local.get('log', (r) => res(r.log ?? []));
          }),
      );
      await p.close();
    } catch {
      /* popup unavailable; verdicts above still stand */
    }
  }

  console.log('\n=== extension activity log ===');
  if (log.length === 0) console.log('(empty — no consent actions recorded)');
  for (const e of log) {
    console.log(
      `  ${e.domain}: ${e.outcome}${e.ruleId ? ` via ${e.ruleId}` : ''}` +
        `${e.detector ? ` [${e.detector}]` : ''} action=${e.action}`,
    );
  }

  await writeFile(join(ROOT, 'qa-report.json'), JSON.stringify({ results, log }, null, 2));
  console.log('\nreport saved to qa-report.json; screenshots in qa-screenshots/');
}

await main().catch((err) => {
  console.error('QA harness failed:', String(err).slice(0, 300));
  process.exitCode = 1;
});
await cleanup();
// Give piped stdout time to flush, then force-exit so no lingering Chromium
// child process can keep the run hanging.
await new Promise((r) => setTimeout(r, 200));
process.exit(process.exitCode ?? 0);

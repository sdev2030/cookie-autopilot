# Plan: Auto-Consent Cookie Extension (Chrome)

**Working name:** Cookie Autopilot (placeholder — pick a real name before store listing)
**Target platform:** Chrome Extension, Manifest V3
**Status:** Draft v1 — 2026-12-19

---

## 0. Hard design constraints

- **Code-only detection.** All banner detection and action logic is deterministic JavaScript shipped with the extension: CMP API hooks, selector matching, and keyword/ARIA heuristics. **No LLMs, no ML models, no model inference of any kind** — neither locally nor remotely.
- **No external calls.** The extension makes zero network requests: no fetch/XHR to any host, no `webRequest` permission, no remote rule updates, no telemetry, no analytics, no update checks. All rule data is bundled in the extension package; all state is in `chrome.storage.local`.
- If a banner cannot be handled deterministically, the extension does nothing and reports it — it never escalates to an external service or a model to decide.

## 1. Goal

Automatically handle cookie consent pop-ups (CMP banners) as soon as they appear, so the user never has to click "Manage cookies / Reject all / Accept only necessary" manually.

Default behavior: **select the minimal-consent option** (reject non-essential / "necessary only" / equivalent), then dismiss the banner. Every override is configurable per-site and globally.

## 2. Background & why this is non-trivial

- Cookie consent banners are served by Consent Management Platforms (CMPs) — OneTrust, Cookiebot, Didomi, Quantcast Choice, Sourcepoint, TrustArc, CookieYes, Evidon/Ghostery, Ketch, and hundreds of custom in-house banners.
- Banners are injected client-side after page load (iframe, shadow DOM, or direct DOM append), so timing and markup differ per site and change over time.
- There is no single standard markup, but CMPs do converge on a few patterns:
  - **Semantic buttons:** `aria-label`/text like "Reject all", "Accept only necessary", "Manage cookies", "Continue without accepting".
  - **CMP APIs:** OneTrust (`OptanonWrapper`, `OptanonConsent` cookie), Cookiebot (`Cookiebot.consented` callback + `Cookiebot.hide()`), Didomi (`DSPSDK`), Quantcast, etc.
  - **Stable hooks:** `#onetrust-*`, `#CybotCookiebotDialog`, `.cky-consent-container`, `div[class*="cc-window"]` (CookieYes), etc.
- A pure selector approach breaks whenever a CMP redesigns. The plan therefore uses **layered detection: API hooks first, then curated selectors, then generic heuristics — all deterministic, code-only logic.** There is no fallback to any model or external service; below the heuristic threshold the extension simply does nothing and reports (§4, §11).

## 3. Product decisions (defaults, all configurable)

| Setting                    | Default                                               | Options                                                         |
| -------------------------- | ----------------------------------------------------- | --------------------------------------------------------------- |
| Action on detection        | Reject non-essential                                  | Accept necessary / Accept all / Custom (user picks once, saved) |
| Scope                      | All sites                                             | Only sites on an allowlist; exclude list also supported         |
| Auto-open banner if hidden | Yes                                                   | Never (banner behind a click-to-open preferences tab)           |
| Log of actions             | Yes, local                                            | Count + last action per domain, visible in popup                |
| Update rules remotely      | No (see §8 on why)                                    | —                                                               |
| Language handling          | English-first heuristics + curated multilingual rules | Expandable rule set                                             |

Note on wording: some CMPs have no "reject" button in some regions (only "Accept" + "Manage"). The extension must handle this by opening "Manage/Preferences", unchecking non-essential categories, and saving. If the CMP offers no granular control, fall back to: (a) "Continue without accepting" link if present, (b) configured fallback, (c) do nothing and notify.

## 4. Architecture (MV3)

```
cookie-autopilot/
├── manifest.json              # MV3, minimal permissions
├── src/
│   ├── content/
│   │   ├── main.ts            # bootstrap, orchestrates detection pipeline
│   │   ├── detectors/
│   │   │   ├── api-hooks.ts       # OneTrust, Cookiebot, Didomi, Quantcast APIs
│   │   │   ├── selectors.ts       # curated per-CMP / per-site rules
│   │   │   └── heuristic.ts       # generic button-text + ARIA analysis
│   │   ├── actions.ts            # click, save-preferences, hide overlay
│   │   └── observer.ts           # MutationObserver + iframe/shadow-DOM scan
│   ├── background/
│   │   ├── service-worker.ts     # lifecycle, alarms, message routing
│   │   └── storage.ts            # settings + per-site rules via chrome.storage
│   ├── popup/
│   │   ├── popup.html/.ts        # toggle, per-domain action, rule view/edit
│   │   └── stats.ts              # local action log
│   ├── options/
│   │   └── options.html/.ts      # global defaults, allow/deny lists, export/import
│   └── rules/
│       ├── onetrust.json         # curated rule sets per CMP (data, not code)
│       ├── cookiebot.json
│       └── ...
├── test/
│   ├── fixtures/                  # saved HTML of real banners (sanitized)
│   └── unit/
├── scripts/                       # Node helper scripts (fixture capture, etc.)
├── package.json                   # pnpm project: all deps (build, test, lint)
├── pnpm-lock.yaml
└── dist/                          # esbuild output, shipped to Chrome
```

### Detection pipeline (content script)

Run on every page (or per user scope), `document_idle` + early start:

1. **Install MutationObserver** on `document.documentElement` (subtree, childList) plus scheduled checks at 1s/3s/7s after load and on `visibilitychange`/user gesture (banners often only open on click).
2. **Scan for candidate containers:** top-level divs, iframes (same-process CMPs inject into the main doc; cross-origin CMP iframes can't be scripted directly — see §6), shadow roots (recursive scan).
3. For each candidate, run detectors in priority order:
   - **a. CMP API hooks** (most reliable, e.g.):
     - OneTrust: listen for `OptanonWrapper` event; call `OptanonConsent` update via `Optanon.GetDomainData()`/consent model or click through.
     - Cookiebot: after `Cookiebot` object exists, call `Cookiebot.consented()` / set necessary-only consent via the dialog API or by clicking its reject button.
   - **b. Curated selectors** (`src/rules/*.json`): per-CMP selectors for the reject/accept-necessary button, the preferences toggle, save button, and the banner root.
   - **c. Heuristics**: find clickable elements whose text/aria-label matches reject-family phrases ("reject", "decline", "necessary only", "continue without accepting", localized variants), excluding "accept"/"agree" phrasing; verify the element is visible and inside a consent-ish container (keywords: cookie, consent, privacy, GDPR, CCPA).
4. **Action** (`actions.ts`): perform the configured action, then verify the banner actually disappeared (re-check container visibility after a short delay). If not, mark the site as "needs review", keep the log, and notify.
5. **Record result** in local storage: `{domain, ruleId, action, outcome, ts}`.

### False-positive safety

- Never act on elements outside a consent context: heuristic matches require container/keyword proximity, not text alone.
- Rate-limit: at most one consent action per page load; never click anything if the page's only dialog is a non-consent modal (paywall, newsletter, survey) — heuristics must require cookie/consent vocabulary.
- If confidence is below threshold, do nothing and log "unhandled banner" (visible in popup) instead of guessing.

## 5. Rule system (data-driven, no remote code)

- Rules are JSON files bundled in the extension: `{cmp, selectors: {banner, rejectButton, prefsToggle, categoryCheckbox, save, acceptButton}, api: {...}, locale hints}`.
- Seed rules for the top ~20 CMPs (OneTrust, Cookiebot, Didomi, Quantcast, Sourcepoint, TrustArc, CookieYes, Ketch, Complianz, Iubenda, Usercentrics, Evidon, Freshcommerce, Termly, Consentmanager, Borlabs, Cookied, Ethyca, Primav, Usercentrics + CookieYes variants) — ~80% of the web's banners.
- Coverage measurement: maintain a local-only counter of "banner detected / handled / fell back to heuristic / unhandled" per domain. The popup surfaces unhandled domains so the user can add rules themselves (via the local teach flow, §5) — rules are never fetched from anywhere.
- Optional "teach the extension" flow (v2, **fully local**): user manually dismisses a banner with DevTools open → popup captures the clicked button's selector from the live DOM as a per-domain rule. Pure DOM inspection, stored locally, no external anything.

## 6. Known hard cases (explicit, documented limitations)

1. **Cross-origin CMP iframes** (e.g., Sourcepoint in an iframe): content scripts in the page can't reach in. Mitigations: many CMPs also expose a parent-window API; otherwise use `chrome.scripting` with host permissions only if user enables "advanced mode" (accepting the privacy cost), or simply notify-and-skip. Default: notify-and-skip.
2. **Banners inside shadow DOM / late injection:** handled by recursive observer + delayed scans.
3. **Consent wall (blocks page until consent):** same action path; we must not break the site — verify and report if the page remains blocked.
4. **Sites that re-prompt after consent:** respect per-domain "cooldown" to avoid click-loops.
5. **Geofenced behavior:** same CMP behaves differently per region → rules keyed by selectors, not region.

## 7. Permissions & privacy

- Required: `storage`, `scripting` (only if advanced mode is added; otherwise content_scripts in manifest suffice), host permissions limited to user's scope (default: `<all_urls>` only if user consents at onboarding — otherwise per-site grants).
- **No network permissions at all** — no `webRequest`, no fetch to any host. The extension is incapable of external calls by construction; this is verifiable in code review and via the store's permission list.
- **No analytics, no telemetry, no remote rule downloads, ever.** All rule data is bundled; all state lives in `chrome.storage.local`.
- Onboarding screen explains exactly what the extension does and what data is stored.

## 8. Why no auto-updating rules

Fetching rule sets from a server would need a backend plus network calls — excluded by §0. Rules ship inside the extension package and change only when the user updates the extension. Rule coverage gaps are handled locally via the heuristic layer and the unhandled-banner report (§5); if remote distribution is ever revisited it would be a deliberate scope change, not part of this plan.

## 9. Build & tooling

- **Package management: pnpm — the only toolchain.** Everything lives in `package.json` + `pnpm-lock.yaml`; reproducible installs via `pnpm install --frozen-lockfile`. No Python, no second package manager.
- TypeScript + esbuild for the extension itself (fast, no framework needed for popup/options; plain DOM is fine). Dev deps — typescript, esbuild, eslint, prettier, vitest, playwright — all via pnpm.
- Manifest V3; content scripts registered in manifest (no `scripting` permission needed for v1 if scope is granted at install).
- Unit tests: detector logic run against saved fixture HTML with vitest + JSDOM (`pnpm test`). No live-site dependence in CI.
- Playwright smoke suite: local fixture pages, one per top CMP, assert correct button clicked and banner hidden (`pnpm test:e2e`).
- Fixture capture/sanitizing helpers live in `scripts/` as plain Node/TS, run through pnpm scripts.
- Lint/format: ESLint + Prettier (`pnpm lint`, `pnpm format`). CI: GitHub Actions — `pnpm install --frozen-lockfile`, lint, unit tests, e2e smoke suite.

## 10. Milestones

- **M0 — Scaffold (1–2 days):** pnpm project init (package.json, dev deps, scripts), MV3 manifest + esbuild pipeline, content script stub, popup with global toggle, storage layer.
- **M1 — OneTrust + Cookiebot (3–5 days):** API-hook detectors + curated selectors + fixtures + tests. These two cover a large share of banners and prove the pipeline.
- **M2 — Selector + heuristic engine (1 week):** rule JSON loader, generic heuristics with consent-vocabulary gating, action verification, per-domain settings in popup.
- **M3 — Broad CMP coverage (1 week):** rules for top-20 CMPs, locale phrases, unhandled-banner reporting.
- **M4 — Polish & ship (3–5 days):** onboarding, options page, export/import, store listing assets, privacy policy page.

## 11. Risks & mitigations

| Risk                                      | Mitigation                                                                                                                          |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Selector churn breaks coverage            | Layered detectors; heuristic fallback; unhandled-banner report drives rule fixes                                                    |
| False positives clicking wrong buttons    | Consent-vocabulary gating, visibility checks, one-action-per-load, action verification, "notify instead of guess" below threshold   |
| Store review questions about `<all_urls>` | Default narrow scope + explicit onboarding consent; document purpose                                                                |
| Legal/ToS gray area (automating consent)  | Default action is _more_ privacy-preserving than the site's preferred option; document in privacy policy; user can disable per-site |
| Consent-wall sites break                  | Verify-and-report; never force through                                                                                              |

## 12. Success criteria

- On a local fixture set covering top-20 CMPs: ≥90% banners detected and handled correctly, 0 wrong-button clicks.
- On real-world browsing (manual QA pass over ~50 popular sites in 3 regions): no visible breakage; unhandled banners reported, not guessed.
- User never sees a cookie dialog again on handled sites; popup shows per-domain status and one-click override.

## 13. Out of scope (permanently or v1)

- **LLM-based or ML-based detection** (permanently out — §0).
- **Any external network call**: remote rule packs, telemetry, analytics, update checks, API lookups (permanently out — §0).
- Firefox/Safari ports (MV3-compatible core makes Chrome-first portability reasonable later).
- Browser-automation of the "Manage cookies" UI inside cross-origin iframes.

## 14. As-built notes (v0.1.0, 2026-12-19)

Deviations from §4's layout, all intentional:

- `storage.ts` lives in `src/shared/` (not `background/`): it wraps `chrome.storage.local`, which is available in every extension context; dependency injection keeps it testable without the chrome global.
- Seeded rules: 7 actionable CMPs (OneTrust, Cookiebot, CookieYes, Quantcast, TrustArc, Usercentrics, Complianz) rather than ~20 — rules without an actionable selector were dropped as noise; the heuristic layer covers the rest. **Selectors are best-effort from public CMP markup patterns and need a live-site QA pass** (the unhandled-banner report in the popup drives fixes).
- `LogEntry.detector` is nullable (unhandled reports carry no detector).
- Host permission uses `optional_permissions: ["<all_urls>"]`; content scripts inject only after the user grants access from the popup (matches §7).
- Validation status: typecheck + lint + 60 unit tests (vitest/jsdom, fixture-based) + esbuild build all green; content bundle smoke-loads in jsdom.

### Live QA (2026-12-19)

Harness: `scripts/qa-live.mjs` — loads `dist/` into headless Chromium via Playwright `launchPersistentContext` (note: `chromium.launch()` silently does NOT attach extensions). A test-only manifest variant grants `<all_urls>` upfront because automation cannot perform the user-gesture `chrome.permissions.request`. Anonymous browsing only; no credentials, no logins.

10 sites (8 banner candidates + 2 controls). Outcomes:

- ikea.com — handled via the OneTrust rule (selector detector); banner dismissed.
- ec.europa.eu — handled via the heuristic ("Accept only essential cookies"); banner collapsed to height 0 (screenshot-verified).
- pwc.com / deloitte.com — banner did not render on every visit (geo/bot variance); extension safely did nothing (`unhandled` log). A focused run confirmed pwc handled end-to-end (click + banner gone).
- Controls (wikipedia, example.com) and no-banner sites — no action, zero false positives.

Bugs found by live QA, each fixed with a regression test:

1. Comma-separated banner selectors returned the first document-order match — a hidden (ikea) or visible-but-buttonless (deloitte) OneTrust backdrop shadowed the real banner. Now: first visible match that actually offers the action.
2. Bare `cmp` keyword in the consent-signal regex collided with AEM `cmp-container` and hashed `cmp*` CMS classes. Removed; the signal now also requires visibility, interactive children, and not-in-footer.
3. Click-triggered page reload (deloitte) destroyed the verification context — a `pagehide` race now treats unload as handled.
4. "Accept only essential cookies" (EC) was missing from the phrase table — essential-family phrases added.

Known limitation: an activity-log emit can be lost when a click reloads the page before verification resolves; the user-visible outcome is unaffected (the next load re-scans).

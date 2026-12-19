# Cookie Autopilot

A Chrome extension (Manifest V3) that automatically handles cookie-consent popups for you:
when a banner appears, it clicks the minimal-consent choice (default: **Reject non-essential**)
so you never have to deal with it manually again.

**Code-only by design:** detection is deterministic JavaScript — CMP API hooks, curated
selector rules, and phrase heuristics. No LLMs, no network requests, no telemetry.
All settings and the activity log stay in your browser (`chrome.storage.local`).

If the extension cannot confidently identify a minimal-consent button, it does **nothing**
and logs the banner as `unhandled` — it never guesses with "Accept all".

## Requirements

- Node.js 20+ and pnpm
- Chrome, Chromium, or another Chromium-based browser

## Build

```sh
pnpm install
pnpm build        # outputs the loadable extension to dist/
```

## Install in Chrome

1. Open `chrome://extensions` in your address bar.
2. Turn on **Developer mode** (toggle in the top-right corner).
3. Click **Load unpacked** and select the `dist/` folder of this project.
4. Pin the extension to the toolbar (puzzle-piece icon → pin next to "Cookie Autopilot").
5. Click the extension icon once. On first use you'll see a yellow notice — click
   **Allow on all sites** to grant the host permission the content scripts need.

That's it. From now on, consent banners on supported sites are handled automatically.

### For regular users (prebuilt zip — no build tools needed)

The maintainer runs `pnpm release` to produce
`releases/cookie-autopilot-v<version>.zip`, then shares that single file.

The recipient needs only a Chromium-based browser:

1. Unzip the archive — a `cookie-autopilot` folder and `INSTALL.txt` appear.
2. Open `chrome://extensions` and turn on **Developer mode** (top-right).
3. Click **Load unpacked** and select the `cookie-autopilot` folder.
4. Click the extension's toolbar icon, then **Allow on all sites**.

`INSTALL.txt` inside the zip repeats these steps for the recipient.

## Using it day to day

Click the toolbar icon to open the popup:

- **Enabled** checkbox — global on/off switch.
- **Default action** — what to click when a banner appears:
  - `Reject non-essential (recommended)` — default
  - `Accept only necessary`
  - `Accept all`
  - `Do nothing (report only)` — useful for auditing before trusting it
- **Per-site override** — type a domain (e.g. `example.com`), pick an action, Save.
- **Recent activity** — the last 200 banner interactions (`handled` / `unhandled`,
  which detector matched, what action was taken).
- **Options…** link at the bottom opens the full settings page.

The Options page adds:

- **Scope** — run on all sites, only allowlisted sites, or everywhere except a denylist
  (one domain per line in each box).
- **Data** — export/import settings + log as JSON, clear the activity log.

## How detection works

Three layers, tried in order (see `docs/cookie-consent-extension-plan.md` for the full plan):

1. **CMP API hooks** — known consent-management APIs (OneTrust `Optanon`, Cookiebot globals).
2. **Curated selector rules** — bundled JSON rules for 7 CMPs (OneTrust, Cookiebot,
   CookieYes, Quantcast, TrustArc, Usercentrics, Complianz), with multilingual
   reject/necessary/accept-all phrase tables (en, es, de, fr, pt, it).
3. **Phrase heuristics** — banner detection by consent vocabulary + button matching,
   used for unknown CMPs.

Everything ships inside `dist/`; nothing is fetched at runtime.

## Development

```sh
pnpm test          # 60 unit tests (vitest + jsdom fixtures)
pnpm typecheck     # tsc --noEmit
pnpm lint          # eslint
pnpm format        # prettier --write
pnpm build         # esbuild bundles -> dist/ (unminified, IIFE)
```

Source layout: `src/shared/` (types, rules, scope, storage), `src/content/` (pipeline,
detectors, actions, observer), `src/background/`, `src/popup/`, `src/options/`,
`src/rules/*.json` (CMP selector rules), `test/` (unit tests + HTML fixtures).

### Releases

`pnpm release` is the one-command release path: it runs the full validation chain
(typecheck → lint → format:check → test → build), then packages `dist/` into
`releases/cookie-autopilot-v<version>.zip` — extension files under a
`cookie-autopilot/` folder plus a plain-language `INSTALL.txt` for the recipient —
and prints the SHA-256. Requires the `zip` command on PATH.

Before releasing: bump `version` in `manifest.json` (and `package.json` to match).

### Live QA

`scripts/qa-live.mjs` loads `dist/` into headless Chromium (via Playwright, using the
local Playwright Chromium cache) and visits 10 public sites anonymously — no credentials
or logins — then reports per-site verdicts, the extension's activity log, and screenshots
to `qa-screenshots/`:

```sh
node scripts/qa-live.mjs
```

## Known limitations

- Selector rules are best-effort for the 7 seeded CMPs; unknown or heavily customized
  banners may be reported as `unhandled` in the popup log (safe no-op).
- Some sites geo-gate or bot-gate banners, so a site may show no banner in some sessions.
- If a site reloads the page immediately after the consent click, the activity-log entry
  can be lost; the banner handling itself still happens.

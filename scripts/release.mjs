// Release script: validate, build, and package the extension for distribution.
// Usage: pnpm release
// Output: releases/cookie-autopilot-v<version>.zip
//   - cookie-autopilot/  (the loadable extension, from dist/)
//   - INSTALL.txt        (plain-language steps for regular users)

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FOLDER = 'cookie-autopilot';
const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { cwd: root, stdio: 'inherit', ...opts });

const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
const releasesDir = join(root, 'releases');
const zipPath = join(releasesDir, `cookie-autopilot-v${manifest.version}.zip`);
const stageDir = join(releasesDir, '.stage');

// 1. Validate + build. Fail fast before packaging anything.
for (const task of ['typecheck', 'lint', 'format:check', 'test', 'build']) {
  console.log(`\n==> pnpm ${task}`);
  run('pnpm', [task]);
}

// 2. Stage: extension files under cookie-autopilot/ + INSTALL.txt at zip root.
rmSync(stageDir, { recursive: true, force: true });
mkdirSync(join(stageDir, FOLDER), { recursive: true });
cpSync(join(root, 'dist'), join(stageDir, FOLDER), { recursive: true });
writeFileSync(join(stageDir, 'INSTALL.txt'), installGuide(manifest.version));

// 3. Zip. Delete any stale archive first: `zip -r` appends to existing files.
try {
  execFileSync('zip', ['--version'], { stdio: 'ignore' });
} catch {
  console.error(
    'release: the `zip` command was not found. Install it (e.g. apt install zip) and retry.',
  );
  process.exit(1);
}
rmSync(zipPath, { force: true });
run('zip', ['-r', zipPath, FOLDER, 'INSTALL.txt'], { cwd: stageDir });

// 4. Clean up and report.
rmSync(stageDir, { recursive: true, force: true });
const sha256 = createHash('sha256').update(readFileSync(zipPath)).digest('hex');
const kb = (statSync(zipPath).size / 1024).toFixed(1);
console.log(`\nrelease ready: ${zipPath} (${kb} KB)`);
console.log(`sha256: ${sha256}`);

function installGuide(version) {
  return `Cookie Autopilot v${version} — Installation Guide
=================================================

What you need: Chrome (or Brave, Edge, Vivaldi — any Chromium browser).
Time needed: about 2 minutes. No technical knowledge required.

1. Unzip this archive. You will see a "${FOLDER}" folder
   and this INSTALL.txt.
2. Open Chrome and type chrome://extensions in the address bar,
   then press Enter.
3. Turn on "Developer mode" — the switch in the top-right corner.
4. Click the "Load unpacked" button (top-left) and choose the
   "${FOLDER}" folder.
5. Click the extension's icon in the toolbar (puzzle-piece menu),
   then press "Allow on all sites" in the panel that opens.

Done — cookie banners are now handled automatically.

Good to know:
- Chrome may show a "Developer mode extensions" warning when it
  starts. Click "Cancel"; it is normal for extensions loaded this
  way and does not affect the extension.
- The extension makes no network calls and stores everything on
  your computer only.
- To update later: remove the old extension in chrome://extensions,
  then load the new folder the same way.
- To uninstall: chrome://extensions -> Remove.
`;
}

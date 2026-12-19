// Build script: bundle TS entry points with esbuild, copy manifest + HTML shells.
// Output in dist/ loads directly as an unpacked Chrome extension (chrome://extensions).

import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const ENTRIES = [
  ['src/content/main.ts', 'dist/content/main.js'],
  ['src/background/service-worker.ts', 'dist/background/service-worker.js'],
  ['src/popup/popup.ts', 'dist/popup/popup.js'],
  ['src/options/options.ts', 'dist/options/options.js'],
];

const COPIES = [
  ['manifest.json', 'dist/manifest.json'],
  ['src/popup/popup.html', 'dist/popup/popup.html'],
  ['src/options/options.html', 'dist/options/options.html'],
];

for (const [entry, outfile] of ENTRIES) {
  await build({
    entryPoints: [join(root, entry)],
    outfile: join(root, outfile),
    bundle: true,
    format: 'iife',
    target: 'chrome120',
    minify: false, // keep the shipped code auditable
    logLevel: 'info',
  });
}

for (const [from, to] of COPIES) {
  await mkdir(dirname(join(root, to)), { recursive: true });
  await copyFile(join(root, from), join(root, to));
}

console.log('build complete -> dist/');

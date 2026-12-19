import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Load a sanitized banner fixture from test/fixtures. */
export const loadFixture = (name: string): string =>
  readFileSync(join(process.cwd(), 'test', 'fixtures', `${name}.html`), 'utf8');

/** Replace document body with the given HTML; returns <body>. */
export const mount = (html: string): HTMLElement => {
  document.body.innerHTML = html;
  return document.body;
};

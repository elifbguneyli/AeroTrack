// Worked example 1 (Pip): check that relative Markdown links in docs/research resolve to existing files.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const dir = join(root, 'docs/research');
const broken = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) {
  for (const [, href] of readFileSync(join(dir, f), 'utf8').matchAll(/\]\(([^)#\s]+)(#[^)]*)?\)/g)) {
    if (/^(https?:|mailto:)/.test(href)) continue;
    if (!existsSync(resolve(dir, href))) broken.push(`${f} -> ${href}`);
  }
}
assert.deepEqual(broken, []);
console.log('PASS all relative links in docs/research resolve');

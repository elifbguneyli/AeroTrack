// Worked example 1 (Arjun): validate a model proposal (strict JSON, allow/denylist, exact-once search) and apply it
// deterministically. The model never writes a diff. Research: docs/research/a2-07-local-ai-code-proposals.md (2026-12-12).
import assert from 'node:assert/strict';

const ALLOW = [/^docs\/[\w./-]+\.md$/, /^knowledge\/[\w./-]+\.md$/];
const DENY = [/^\.github\//, /^netlify\.toml$/, /package(-lock)?\.json$/, /^scripts\//, /^web\/netlify\//, /\.env/];

function validate(raw, files) {
  let p; try { p = JSON.parse(raw); } catch { return { ok: false, reason: 'not JSON' }; }
  if (!Array.isArray(p.edits) || p.edits.length < 1 || p.edits.length > 3) return { ok: false, reason: '1-3 edits required' };
  for (const e of p.edits) {
    if (DENY.some((r) => r.test(e.path))) return { ok: false, reason: `denied path ${e.path}` };
    if (!ALLOW.some((r) => r.test(e.path))) return { ok: false, reason: `path not allowed ${e.path}` };
    const text = files[e.path];
    if (text === undefined) return { ok: false, reason: `unknown file ${e.path}` };
    const count = text.split(e.search).length - 1;
    if (count !== 1) return { ok: false, reason: `search must match exactly once (matched ${count})` };
  }
  return { ok: true, proposal: p };
}
const apply = (files, p) => Object.fromEntries(p.edits.map((e) => [e.path, files[e.path].replace(e.search, () => e.replace)]));

const files = { 'docs/how-it-works.md': '# How It Works\n\nAeroTrack uses a local model.\n' };
const good = JSON.stringify({ summary: 'Name the model', edits: [{ path: 'docs/how-it-works.md', search: 'a local model', replace: 'a local model (Gemma 4 E2B)' }] });
const v = validate(good, files);
assert.equal(v.ok, true);
assert.match(apply(files, v.proposal)['docs/how-it-works.md'], /Gemma 4 E2B/);
assert.equal(validate('Sure! Here is the diff: ...', files).ok, false);
assert.match(validate(JSON.stringify({ edits: [{ path: '.github/workflows/ci.yml', search: 'x', replace: 'y' }] }), files).reason, /denied/);
assert.match(validate(JSON.stringify({ edits: [{ path: 'docs/how-it-works.md', search: 'model', replace: 'm' }] }), { 'docs/how-it-works.md': 'model model' }).reason, /exactly once/);
console.log('PASS proposal validation: valid applied; prose, denylisted path and ambiguous search rejected');

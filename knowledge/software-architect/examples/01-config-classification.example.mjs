// Worked example 1 (Viktor): classify configuration as public (may be bundled) or sensitive (server only).
// Sources: Supabase API keys (publishable safe online, secret backend only) and Netlify env var scopes, retrieved 2026-12-12.
import assert from 'node:assert/strict';
const RULES = [
  [/^VITE_SUPABASE_URL$/, 'public', 'Builds'],
  [/^VITE_SUPABASE_PUBLISHABLE_KEY$/, 'public', 'Builds'],
  [/^SUPABASE_SECRET_KEY$/, 'sensitive', 'Functions'],
  [/^GITHUB_TOKEN$/, 'sensitive', 'Functions'],
  [/^GITHUB_(OWNER|REPO|BASE_BRANCH)$/, 'public', 'Functions'],
];
function classify(name) {
  if (name.startsWith('VITE_') && !RULES.some(([r, c]) => c === 'public' && r.test(name))) return { cls: 'rejected', why: 'VITE_ vars are bundled; only the two public Supabase values are allowed (D-8)' };
  const hit = RULES.find(([r]) => r.test(name));
  return hit ? { cls: hit[1], scope: hit[2] } : { cls: 'rejected', why: 'unknown variable; add an explicit rule' };
}
assert.deepEqual(classify('VITE_SUPABASE_PUBLISHABLE_KEY'), { cls: 'public', scope: 'Builds' });
assert.deepEqual(classify('SUPABASE_SECRET_KEY'), { cls: 'sensitive', scope: 'Functions' });
assert.equal(classify('VITE_GITHUB_TOKEN').cls, 'rejected');
assert.equal(classify('ANTHROPIC_API_KEY').cls, 'rejected'); // no paid AI API (ADR-0006)
console.log('PASS configuration classification (public→Builds, sensitive→Functions, anything else rejected)');

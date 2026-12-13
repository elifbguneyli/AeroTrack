// Worked example 2 (Mateo): classify request URLs into caching strategies (docs/research/a2-03-pwa.md §3).
import assert from 'node:assert/strict';

function strategy(url, origin = 'https://aerotrack.example.com') {
  const u = new URL(url, origin);
  if (u.origin === origin && u.pathname.startsWith('/.netlify/functions/')) return 'network-only';
  if (/\.supabase\.co$/.test(u.hostname) || u.hostname === 'api.github.com') return 'network-only';
  if (u.hostname === 'huggingface.co' || u.hostname.endsWith('.hf.co') || u.hostname === 'cdn.jsdelivr.net') return 'bypass (model/runtime cache handles it)';
  if (u.origin === origin && /ort-wasm.*\.wasm$/.test(u.pathname)) return 'bypass (too large to precache)';
  if (u.hostname === 'api.frankfurter.dev' || u.hostname === 'nagerholidays.com') return 'stale-while-revalidate';
  if (u.origin === origin) return 'precache/app-shell';
  return 'network-only';
}
assert.equal(strategy('/.netlify/functions/commit-proposal'), 'network-only');
assert.equal(strategy('https://' + 'x'.repeat(20) + '.supabase.co/auth/v1/user'), 'network-only');
assert.equal(strategy('https://huggingface.co/litert-community/x/resolve/main/m.litertlm'), 'bypass (model/runtime cache handles it)');
assert.equal(strategy('/assets/ort-wasm-simd-threaded.asyncify-abc.wasm'), 'bypass (too large to precache)');
assert.equal(strategy('https://nagerholidays.com/api/v4/Holidays/TR/2026'), 'stale-while-revalidate');
assert.equal(strategy('/assets/index-abc.js'), 'precache/app-shell');
console.log('PASS cache strategy classification');

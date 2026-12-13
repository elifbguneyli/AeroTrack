// Worked example 1 (Zara): D-8 — public Supabase values allowed, every secret format still blocked.
// Secret-looking strings are assembled at runtime so this file never contains one.
import assert from 'node:assert/strict';
const SECRET = [/sb_secret_[A-Za-z0-9_-]{10,}/, /gh[pousr]_[A-Za-z0-9]{36}/, /github_pat_[A-Za-z0-9_]{22,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/];
const ALLOWED_VITE = new Set(['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']);
const viteOk = (src) => [...src.matchAll(/VITE_[A-Z0-9_]+/g)].every(([v]) => ALLOWED_VITE.has(v));
const hasSecret = (s) => SECRET.some((r) => r.test(s));
const pub = 'sb_' + 'publishable_' + 'x'.repeat(24), sec = 'sb_' + 'secret_' + 'y'.repeat(24), gh = 'gh' + 'p_' + 'z'.repeat(36);
assert.equal(hasSecret(pub), false);
assert.equal(hasSecret(sec), true);
assert.equal(hasSecret(gh), true);
assert.equal(viteOk('import.meta.env.VITE_SUPABASE_URL; import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY'), true);
assert.equal(viteOk('import.meta.env.VITE_GITHUB_TOKEN'), false);
console.log('PASS publishable key and two VITE_ names allowed; secret key, GitHub token and other VITE_ names blocked');

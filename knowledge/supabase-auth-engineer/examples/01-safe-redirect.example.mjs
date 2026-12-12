// Worked example 1 (Sienna): validate the post-login `next` target (open-redirect protection).
// Rule from the official Supabase Google sign-in sample: keep `next` only when it resolves to the same host,
// uses http(s) and the path does not start with '//'. https://supabase.com/docs/guides/auth/social-sign-in/auth-google (2026-12-12)
import assert from 'node:assert/strict';

function safeNext(nextParam, origin) {
  let target;
  try { target = new URL(nextParam ?? '/', origin); } catch { return '/'; }
  const base = new URL(origin);
  const ok = ['http:', 'https:'].includes(target.protocol) && target.host === base.host && !target.pathname.startsWith('//');
  return ok ? `${target.pathname}${target.search}${target.hash}` : '/';
}

const origin = 'https://aerotrack.example.com';
assert.equal(safeNext('/ai-experts?tab=proposals', origin), '/ai-experts?tab=proposals');
assert.equal(safeNext('https://evil.example.net/steal', origin), '/');
assert.equal(safeNext('//evil.example.net', origin), '/');
assert.equal(safeNext('javascript:alert(1)', origin), '/');
assert.equal(safeNext(null, origin), '/');
console.log('PASS safeNext blocks cross-host, protocol-relative and javascript: targets');

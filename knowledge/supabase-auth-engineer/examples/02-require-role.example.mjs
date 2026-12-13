// Worked example 2 (Sienna): server-side requireRole for a Netlify Function, with the verifier and role lookup injected.
// Pattern: verify the user on the server (supabase.auth.getUser), then read the role from user_roles with the secret key.
// Sources: https://supabase.com/docs/guides/auth/jwts , https://supabase.com/docs/guides/api/custom-claims-and-role-based-access-control-rbac (2026-12-12)
import assert from 'node:assert/strict';

async function requireRole(req, needed, { verifyUser, lookupRole }) {
  const auth = req.headers.get('authorization') ?? '';
  const m = /^Bearer (\S+)$/.exec(auth);
  if (!m) return { status: 401, error: 'not_authenticated' };
  const user = await verifyUser(m[1]);              // null when invalid/expired/revoked
  if (!user) return { status: 401, error: 'invalid_session' };
  const role = await lookupRole(user.id);           // from the database, never from the request body
  if (role !== needed) return { status: 403, error: 'forbidden' };
  return { status: 200, user, role };
}

const deps = {
  verifyUser: async (t) => ({ 'tok-admin': { id: 'u-1' }, 'tok-viewer': { id: 'u-2' } })[t] ?? null,
  lookupRole: async (id) => ({ 'u-1': 'super_admin', 'u-2': 'viewer' })[id] ?? 'viewer',
};
const req = (h) => ({ headers: new Map(Object.entries(h)) });
assert.equal((await requireRole(req({}), 'super_admin', deps)).status, 401);
assert.equal((await requireRole(req({ authorization: 'Bearer nope' }), 'super_admin', deps)).status, 401);
assert.equal((await requireRole(req({ authorization: 'Bearer tok-viewer' }), 'super_admin', deps)).status, 403);
assert.equal((await requireRole(req({ authorization: 'Bearer tok-admin', 'x-role': 'viewer' }), 'super_admin', deps)).status, 200);
// A viewer claiming super_admin in a header gains nothing:
assert.equal((await requireRole(req({ authorization: 'Bearer tok-viewer', 'x-role': 'super_admin' }), 'super_admin', deps)).status, 403);
console.log('PASS requireRole: 401 no/invalid token, 403 viewer, 200 super_admin; client role hints ignored');

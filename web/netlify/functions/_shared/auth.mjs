// Shared server-side authorization for AeroTrack Netlify Functions (ADR-0008, ADR-0009 D3/D4).
// Educational prototype. Deny by default; nothing the browser sends about role, user id or aal is trusted.
//
// Order: config present (else 503 not_configured) -> exact Origin check (403 origin_rejected) -> Bearer token
// verified by Supabase Auth getUser (401 auth_required) -> role re-read from user_roles with the secret key
// (403 forbidden) -> optional aal2 step-up (403 aal2_required).
//
// Env (Netlify Functions scope, production context only; never exposed to the browser bundle):
//   SUPABASE_URL, SUPABASE_SECRET_KEY (secret), ALLOWED_ORIGIN, AGENT_PIPELINE_ENABLED (kill switch, optional).
import { createClient } from '@supabase/supabase-js';

const ROLES = ['viewer', 'super_admin'];
const RANK = { viewer: 1, super_admin: 2 };

const TITLES = {
  400: 'Bad request',
  401: 'Authentication required',
  403: 'Forbidden',
  405: 'Method not allowed',
  503: 'Service unavailable',
};

/** RFC 9457-style problem+json response. Never includes tokens, emails or upstream bodies. */
export function problem(status, code, detail, extra = {}) {
  const body = { type: 'about:blank', title: TITLES[status] ?? 'Error', status, code, detail, ...extra };
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/problem+json', 'cache-control': 'no-store' },
  });
}

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

function readEnv(env) {
  const get = (name) => {
    const v = env?.[name];
    return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
  };
  const config = { url: get('SUPABASE_URL'), secretKey: get('SUPABASE_SECRET_KEY'), allowedOrigin: get('ALLOWED_ORIGIN') };
  return config.url && config.secretKey && config.allowedOrigin ? config : null;
}

/**
 * Exact Origin allowlist (ADR-0009 D3 step 3). Non-GET/HEAD must carry Origin === ALLOWED_ORIGIN.
 * GET/HEAD without Origin pass only with Sec-Fetch-Site: same-origin. "Origin: null" is a present, non-matching value.
 */
export function originAllowed(req, allowedOrigin) {
  const origin = req.headers.get('origin');
  if (origin !== null) return origin === allowedOrigin;
  const safe = req.method === 'GET' || req.method === 'HEAD';
  return safe && req.headers.get('sec-fetch-site') === 'same-origin';
}

function bearer(req) {
  const m = /^Bearer ([A-Za-z0-9._~+/-]+=*)$/.exec(req.headers.get('authorization') ?? '');
  return m ? m[1] : null;
}

/** Reads `aal` from the payload of a token string that Supabase Auth has JUST verified (ADR-0008 (a) fallback). */
function verifiedAal(token, user) {
  try {
    const part = token.split('.')[1];
    const payload = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    if (payload.sub !== user.id) return null;
    return payload.aal === 'aal1' || payload.aal === 'aal2' ? payload.aal : null;
  } catch {
    return null;
  }
}

function adminClient(config, factory) {
  return factory(config.url, config.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/**
 * Authenticate the caller. Returns { ok: true, user: { userId, role, aal }, admin } or { ok: false, response }.
 * @param {Request} req
 * @param {{ env?: Record<string, string | undefined>, createClient?: typeof createClient }} [deps]
 */
export async function requireUser(req, deps = {}) {
  const config = readEnv(deps.env ?? process.env);
  if (!config) return { ok: false, response: problem(503, 'not_configured', 'Sign-in services are not configured here.') };

  if (!originAllowed(req, config.allowedOrigin)) {
    return { ok: false, response: problem(403, 'origin_rejected', 'Request origin is not allowed.') };
  }

  const token = bearer(req);
  if (!token) return { ok: false, response: problem(401, 'auth_required', 'Sign in to continue.') };

  const admin = adminClient(config, deps.createClient ?? createClient);

  let user = null;
  try {
    const { data, error } = await admin.auth.getUser(token);
    if (!error) user = data?.user ?? null;
  } catch {
    user = null;
  }
  if (!user?.id) return { ok: false, response: problem(401, 'auth_required', 'Sign in to continue.') };

  const aal = verifiedAal(token, user);
  if (!aal) return { ok: false, response: problem(401, 'auth_required', 'Sign in to continue.') };

  // Role comes from the database, never from the request (D-10, OWASP A01). Missing row = least privilege.
  let role;
  try {
    const { data, error } = await admin.from('user_roles').select('role').eq('user_id', user.id).maybeSingle();
    if (error) throw new Error('role lookup failed');
    role = ROLES.includes(data?.role) ? data.role : 'viewer';
  } catch {
    return { ok: false, response: problem(503, 'role_unavailable', 'Role could not be checked. Try again later.') };
  }

  return { ok: true, user: { userId: user.id, role, aal, mfaEnrolled: hasVerifiedFactor(user) }, admin };
}

function hasVerifiedFactor(user) {
  return Array.isArray(user.factors) && user.factors.some((f) => f?.status === 'verified');
}

/**
 * Require at least `needed` role. `options.aal2` additionally requires a verified aal2 session (TOTP step-up);
 * the role check runs first so a viewer never learns about MFA requirements.
 * @param {Request} req
 * @param {'viewer' | 'super_admin'} needed
 * @param {{ aal2?: boolean, env?: Record<string, string | undefined>, createClient?: typeof createClient }} [options]
 */
export async function requireRole(req, needed, options = {}) {
  if (!(needed in RANK)) throw new Error(`Unknown role: ${needed}`);
  const result = await requireUser(req, options);
  if (!result.ok) return result;
  if (RANK[result.user.role] < RANK[needed]) {
    return { ok: false, response: problem(403, 'forbidden', 'You do not have permission for this action.') };
  }
  if (options.aal2 && result.user.aal !== 'aal2') {
    return {
      ok: false,
      response: problem(403, 'aal2_required', 'Confirm with your authenticator app to continue.', {
        mfa: result.user.mfaEnrolled ? 'verify' : 'enroll',
      }),
    };
  }
  return result;
}

/**
 * Kill switch (ADR-0009 D5): enabled only if env AGENT_PIPELINE_ENABLED is exactly 'true' AND the app_settings row
 * value is the JSON boolean true. Any other value, a missing row or a read error means disabled.
 */
export async function agentPipelineEnabled(admin, env = process.env) {
  if (env?.AGENT_PIPELINE_ENABLED !== 'true') return false;
  try {
    const { data, error } = await admin.from('app_settings').select('value').eq('key', 'agent_pipeline_enabled').maybeSingle();
    return !error && data?.value === true;
  } catch {
    return false;
  }
}

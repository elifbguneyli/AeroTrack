// Common preamble and helpers for the agent-pipeline functions (ADR-0012 §1).
// Order: method (405) -> requireRole super_admin (+ aal2 where asked) -> kill switch (503 pipeline_disabled)
// -> GitHub configuration (503 not_configured). Nothing the browser sends decides role, user or status.
import { agentPipelineEnabled, problem, requireRole } from './auth.mjs';
import { createGithub, GithubError } from './github.mjs';
import { createStore, StoreError } from './proposalStore.mjs';

export const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const SHA40 = /^[0-9a-f]{40}$/;
export const HASH64 = /^[0-9a-f]{64}$/;

/** deps (tests only): { env, createClient, fetch }. */
export async function guard(req, deps, { method, aal2 = false }) {
  if (req.method !== method) return { ok: false, response: problem(405, 'method_not_allowed', `Use ${method}.`) };
  const auth = await requireRole(req, 'super_admin', { aal2, env: deps.env, createClient: deps.createClient });
  if (!auth.ok) return auth;
  const env = deps.env ?? process.env;
  if (!(await agentPipelineEnabled(auth.admin, env))) {
    return { ok: false, response: problem(503, 'pipeline_disabled', 'The agent change pipeline is switched off.') };
  }
  const github = createGithub({ env, fetch: deps.fetch });
  if (!github) return { ok: false, response: problem(503, 'not_configured', 'The repository connection is not configured here.') };
  return { ok: true, user: auth.user, github, store: createStore(auth.admin) };
}

/** Strict JSON body: an object with exactly the allowed keys (required ones present), capped in size. */
export async function readBody(req, { required, optional = [], max = 65_536 }) {
  const bad = (detail) => ({ ok: false, response: problem(400, 'bad_request', detail) });
  const text = await req.text();
  if (text.length > max) return bad('Request body is too large.');
  let value;
  try { value = JSON.parse(text); } catch { return bad('Request body must be JSON.'); }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return bad('Request body must be a JSON object.');
  const allowed = new Set([...required, ...optional]);
  if (Object.keys(value).some((k) => !allowed.has(k))) return bad('Unknown field in request body.');
  if (required.some((k) => !(k in value))) return bad('Missing field in request body.');
  return { ok: true, value };
}

/** Maps GitHub / store failures to safe responses (status only, never an upstream body). */
export function failureResponse(e) {
  if (e instanceof GithubError) return problem(502, 'github_error', `GitHub request failed (HTTP ${e.status}).`);
  if (e instanceof StoreError) return problem(503, 'store_unavailable', 'Proposal storage is unavailable. Try again later.');
  return problem(500, 'internal_error', 'Unexpected error.');
}

export const staleResponse = () => problem(409, 'stale', 'main has moved since this proposal was made. Create a new proposal.', { status: 'STALE' });
export const notFound = () => problem(404, 'not_found', 'Proposal not found.');
export const conflict = (detail = 'The proposal is not in the right state for this action.') => problem(409, 'conflict', detail);

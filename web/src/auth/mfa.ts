import type { Factor, SupabaseClient } from '@supabase/supabase-js';

/** TOTP step-up core (ADR-0008 (a), Zara WP-3 M2). The server decides; `aal` in the browser is only a hint. */
export type StepUpHint = 'verify' | 'enroll';
export type StepUpPrompt = (hint: StepUpHint) => Promise<boolean>;
export type AuthorizedCall = (accessToken: string) => Promise<Response>;

export interface StepUpDeps {
  /** Current access token (read fresh for every attempt). */
  getToken: () => Promise<string | null>;
  /** Opens the 6-digit prompt; resolves true after a successful challengeAndVerify. */
  prompt: StepUpPrompt;
  /** Session aal hint from `me`; anything other than 'aal2' prompts before the first call. */
  aal: string | null;
}

export const TOTP_CODE = /^\d{6}$/;

function problemResponse(status: number, code: string, detail: string): Response {
  return new Response(JSON.stringify({ type: 'about:blank', status, code, detail }), {
    status,
    headers: { 'content-type': 'application/problem+json' },
  });
}

/** Returns the step-up hint when `res` is a 403 aal2_required problem, otherwise null. */
export async function readStepUp(res: Response): Promise<StepUpHint | null> {
  if (res.status !== 403) return null;
  try {
    const body = (await res.clone().json()) as { code?: unknown; mfa?: unknown };
    if (body.code !== 'aal2_required') return null;
    return body.mfa === 'enroll' ? 'enroll' : 'verify';
  } catch {
    return null;
  }
}

/**
 * Calls `fn` with a fresh token. Prompts first when the session is not aal2; on 403 aal2_required prompts again and
 * retries exactly once. A cancelled prompt returns a 403 aal2_required response without calling the server again.
 */
export async function callWithStepUp(fn: AuthorizedCall, deps: StepUpDeps): Promise<Response> {
  const cancelled = () => problemResponse(403, 'aal2_required', 'Two-step verification was not completed.');
  let token = await deps.getToken();
  if (!token) return problemResponse(401, 'auth_required', 'Sign in to continue.');
  if (deps.aal !== 'aal2') {
    if (!(await deps.prompt('verify'))) return cancelled();
    token = (await deps.getToken()) ?? token;
  }
  const first = await fn(token);
  const hint = await readStepUp(first);
  if (!hint) return first;
  if (!(await deps.prompt(hint))) return first;
  token = await deps.getToken();
  return token ? fn(token) : first;
}

/** Verified TOTP factors of the signed-in user (empty on error). */
export async function verifiedTotpFactors(client: SupabaseClient): Promise<Factor[]> {
  try {
    const { data, error } = await client.auth.mfa.listFactors();
    if (error || !data) return [];
    return data.all.filter((f) => f.factor_type === 'totp' && f.status === 'verified');
  } catch {
    return [];
  }
}

/** Removes leftover unverified TOTP factors (an enrolment that was abandoned). */
export async function removeUnverifiedTotp(client: SupabaseClient): Promise<void> {
  try {
    const { data } = await client.auth.mfa.listFactors();
    for (const f of data?.all ?? []) {
      if (f.factor_type === 'totp' && f.status === 'unverified') await client.auth.mfa.unenroll({ factorId: f.id });
    }
  } catch {
    /* best effort */
  }
}

/**
 * Open-redirect protection for post-sign-in targets (ADR-0008 (d), knowledge example 01).
 * Accept only same-host http(s) paths that do not start with `//` and are not under /auth/ (no loops).
 * Returns pathname + search + hash, or '/' for anything else.
 */
export function safeNext(next: string | null | undefined, origin: string): string {
  if (typeof next !== 'string' || next === '' || /[\\\s]/.test(next) || /%2f|%5c/i.test(next.slice(0, 8))) return '/';
  if (!next.startsWith('/') || next.startsWith('//')) return '/';
  let target: URL;
  let base: URL;
  try {
    base = new URL(origin);
    target = new URL(next, base);
  } catch {
    return '/';
  }
  const ok =
    (target.protocol === 'http:' || target.protocol === 'https:') &&
    target.host === base.host &&
    !target.pathname.startsWith('//') &&
    target.pathname !== '/auth' &&
    !target.pathname.startsWith('/auth/');
  return ok ? `${target.pathname}${target.search}${target.hash}` : '/';
}

const NEXT_KEY = 'aerotrack:auth:next';

/** Store the validated post-login target before an email or OAuth round trip (callback URL carries no query). */
export function rememberNext(next: string | null | undefined): void {
  try {
    sessionStorage.setItem(NEXT_KEY, safeNext(next, window.location.origin));
  } catch {
    /* storage unavailable: fall back to '/' */
  }
}

/** Read and clear the stored target; always re-validated. */
export function takeNext(): string {
  try {
    const v = sessionStorage.getItem(NEXT_KEY);
    sessionStorage.removeItem(NEXT_KEY);
    return safeNext(v, window.location.origin);
  } catch {
    return '/';
  }
}

/** The single callback URL used by every flow (exact allow-list entry in Supabase, no query string). */
export function callbackUrl(): string {
  return `${window.location.origin}/auth/callback`;
}

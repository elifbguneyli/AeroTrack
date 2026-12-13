import type { MeResponse } from './authContext';

const ME_URL = '/.netlify/functions/me';

/** Fetch the role from the server. The browser never decides its own role. */
export async function fetchMe(accessToken: string): Promise<MeResponse | null> {
  try {
    const res = await fetch(ME_URL, { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' });
    if (!res.ok) return null;
    const body = (await res.json()) as Partial<MeResponse>;
    const roleOk = body.role === 'viewer' || body.role === 'super_admin';
    const aalOk = body.aal === 'aal1' || body.aal === 'aal2';
    return roleOk && aalOk && typeof body.userId === 'string' ? (body as MeResponse) : null;
  } catch {
    return null;
  }
}

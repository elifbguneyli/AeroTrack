// @vitest-environment node
// Server-side authorization tests with a mocked Supabase client (no network, synthetic ids only).
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain ESM function module without type declarations
import { agentPipelineEnabled, requireRole, requireUser } from '../functions/_shared/auth.mjs';
// @ts-expect-error plain ESM function module without type declarations
import { handleMe } from '../functions/me.mjs';

const ORIGIN = 'https://aerotrack-v2.netlify.app';
const ENV = { SUPABASE_URL: 'https://project-ref.supabase.co', SUPABASE_SECRET_KEY: 'test-sk', ALLOWED_ORIGIN: ORIGIN };
const ADMIN_ID = '00000000-0000-4000-8000-0000000000a1';
const VIEWER_ID = '00000000-0000-4000-8000-0000000000b2';

/** Unsigned test token: header.payload.sig. Only the mocked getUser decides whether it is valid. */
function makeToken(claims: Record<string, unknown>): string {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'none' })}.${enc(claims)}.sig`;
}

const ADMIN_AAL1 = makeToken({ sub: ADMIN_ID, aal: 'aal1' });
const ADMIN_AAL2 = makeToken({ sub: ADMIN_ID, aal: 'aal2' });
// The viewer's token even claims super_admin in several places; it must not matter.
const VIEWER = makeToken({ sub: VIEWER_ID, aal: 'aal2', role: 'super_admin', user_role: 'super_admin', app_metadata: { role: 'super_admin' } });
const MISMATCH = makeToken({ sub: VIEWER_ID, aal: 'aal1' });

interface FakeOptions {
  roles?: Record<string, string>;
  roleError?: boolean;
  settings?: unknown;
}

function fakeSupabase({ roles = { [ADMIN_ID]: 'super_admin', [VIEWER_ID]: 'viewer' }, roleError = false, settings }: FakeOptions = {}) {
  const users: Record<string, { id: string; email: string; factors?: { status: string }[] }> = {
    [ADMIN_AAL1]: { id: ADMIN_ID, email: 'owner@example.com' },
    [ADMIN_AAL2]: { id: ADMIN_ID, email: 'owner@example.com', factors: [{ status: 'verified' }] },
    [VIEWER]: { id: VIEWER_ID, email: 'viewer@example.com' },
    [MISMATCH]: { id: ADMIN_ID, email: 'owner@example.com' },
  };
  const roleLookups: string[] = [];
  const client = {
    auth: {
      getUser: vi.fn(async (t: string) =>
        users[t] ? { data: { user: users[t] }, error: null } : { data: { user: null }, error: { message: 'invalid' } },
      ),
    },
    from: (table: string) => ({
      select: () => ({
        eq: (_col: string, value: string) => ({
          maybeSingle: async () => {
            if (table === 'app_settings') return { data: settings === undefined ? null : { value: settings }, error: null };
            roleLookups.push(value);
            if (roleError) return { data: null, error: { message: 'down' } };
            return { data: roles[value] ? { role: roles[value] } : null, error: null };
          },
        }),
      }),
    }),
  };
  const createClient = vi.fn(() => client);
  return { client, createClient, roleLookups };
}

function req(opts: { method?: string; token?: string; origin?: string | null; site?: string; headers?: Record<string, string>; url?: string } = {}) {
  const headers: Record<string, string> = { ...opts.headers };
  if (opts.origin !== null) headers.origin = opts.origin ?? ORIGIN;
  if (opts.site) headers['sec-fetch-site'] = opts.site;
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  return new Request(opts.url ?? `${ORIGIN}/.netlify/functions/me`, { method: opts.method ?? 'POST', headers });
}

async function body(res: Response) {
  return { status: res.status, type: res.headers.get('content-type'), json: await res.json() };
}

describe('requireUser / requireRole', () => {
  it.each(['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'ALLOWED_ORIGIN'])('fails closed with 503 not_configured when %s is missing', async (name) => {
    const fake = fakeSupabase();
    const env = { ...ENV, [name]: '' };
    const r = await requireRole(req({ token: ADMIN_AAL2 }), 'super_admin', { env, createClient: fake.createClient });
    expect(r.ok).toBe(false);
    const b = await body(r.response);
    expect(b.status).toBe(503);
    expect(b.json.code).toBe('not_configured');
    expect(b.type).toBe('application/problem+json');
    expect(fake.createClient).not.toHaveBeenCalled();
  });

  it('returns 401 auth_required without a token', async () => {
    const fake = fakeSupabase();
    const r = await requireUser(req(), { env: ENV, createClient: fake.createClient });
    const b = await body(r.response);
    expect(b.status).toBe(401);
    expect(b.json.code).toBe('auth_required');
  });

  it('returns 401 for a token the Auth server rejects, and for a sub mismatch', async () => {
    const fake = fakeSupabase();
    for (const token of [makeToken({ sub: ADMIN_ID, aal: 'aal2' }) + 'x', MISMATCH]) {
      const r = await requireUser(req({ token }), { env: ENV, createClient: fake.createClient });
      expect((await body(r.response)).status).toBe(401);
    }
  });

  it.each([
    ['wrong origin on POST', { origin: 'https://deploy-preview-1--aerotrack-v2.netlify.app' }],
    ['missing origin on POST', { origin: null }],
    ['literal Origin: null', { origin: 'null' }],
    ['GET without origin, cross-site', { method: 'GET', origin: null, site: 'cross-site' }],
    ['GET without origin, typed in address bar', { method: 'GET', origin: null, site: 'none' }],
  ])('rejects %s with 403 origin_rejected before auth', async (_label, opts) => {
    const fake = fakeSupabase();
    const r = await requireUser(req({ token: ADMIN_AAL2, ...opts }), { env: ENV, createClient: fake.createClient });
    const b = await body(r.response);
    expect(b.status).toBe(403);
    expect(b.json.code).toBe('origin_rejected');
    expect(fake.client.auth.getUser).not.toHaveBeenCalled();
  });

  it('accepts a same-origin GET without an Origin header', async () => {
    const fake = fakeSupabase();
    const r = await requireUser(req({ method: 'GET', origin: null, site: 'same-origin', token: ADMIN_AAL1 }), { env: ENV, createClient: fake.createClient });
    expect(r.ok).toBe(true);
  });

  it('returns 403 forbidden for a viewer on super_admin, ignoring role claims in the token, headers and query', async () => {
    const fake = fakeSupabase();
    const r = await requireRole(
      req({ token: VIEWER, headers: { 'x-role': 'super_admin' }, url: `${ORIGIN}/.netlify/functions/me?role=super_admin` }),
      'super_admin',
      { env: ENV, createClient: fake.createClient },
    );
    const b = await body(r.response);
    expect(b.status).toBe(403);
    expect(b.json.code).toBe('forbidden');
    expect(fake.roleLookups).toEqual([VIEWER_ID]);
  });

  it('takes the role from the database: a demoted owner is denied at once', async () => {
    const fake = fakeSupabase({ roles: { [ADMIN_ID]: 'viewer' } });
    const r = await requireRole(req({ token: ADMIN_AAL2 }), 'super_admin', { env: ENV, createClient: fake.createClient });
    expect((await body(r.response)).status).toBe(403);
  });

  it('treats a missing role row as viewer and a role lookup error as 503', async () => {
    const none = fakeSupabase({ roles: {} });
    const r1 = await requireRole(req({ token: ADMIN_AAL2 }), 'super_admin', { env: ENV, createClient: none.createClient });
    expect((await body(r1.response)).json.code).toBe('forbidden');
    const down = fakeSupabase({ roleError: true });
    const r2 = await requireRole(req({ token: ADMIN_AAL2 }), 'super_admin', { env: ENV, createClient: down.createClient });
    expect((await body(r2.response)).status).toBe(503);
  });

  it('allows super_admin and uses the secret key server client without session persistence', async () => {
    const fake = fakeSupabase();
    const r = await requireRole(req({ token: ADMIN_AAL1 }), 'super_admin', { env: ENV, createClient: fake.createClient });
    expect(r.ok).toBe(true);
    expect(r.user).toMatchObject({ userId: ADMIN_ID, role: 'super_admin', aal: 'aal1' });
    expect(fake.createClient).toHaveBeenCalledWith(ENV.SUPABASE_URL, ENV.SUPABASE_SECRET_KEY, expect.objectContaining({
      auth: expect.objectContaining({ persistSession: false, autoRefreshToken: false }),
    }));
  });

  it('aal2 option: super_admin with aal1 gets 403 aal2_required; viewer still gets forbidden first', async () => {
    const fake = fakeSupabase();
    const r1 = await requireRole(req({ token: ADMIN_AAL1 }), 'super_admin', { aal2: true, env: ENV, createClient: fake.createClient });
    const b1 = await body(r1.response);
    expect(b1.status).toBe(403);
    expect(b1.json).toMatchObject({ code: 'aal2_required', mfa: 'enroll' });
    const r2 = await requireRole(req({ token: ADMIN_AAL2 }), 'super_admin', { aal2: true, env: ENV, createClient: fake.createClient });
    expect(r2.ok).toBe(true);
    const r3 = await requireRole(req({ token: VIEWER }), 'super_admin', { aal2: true, env: ENV, createClient: fake.createClient });
    expect((await body(r3.response)).json.code).toBe('forbidden');
  });
});

describe('me function', () => {
  it('returns userId, role and aal from the server, never the email', async () => {
    const fake = fakeSupabase();
    const res = await handleMe(req({ method: 'GET', token: VIEWER }), { env: ENV, createClient: fake.createClient });
    const b = await body(res);
    expect(b.status).toBe(200);
    expect(b.json).toEqual({ userId: VIEWER_ID, role: 'viewer', aal: 'aal2', mfaEnrolled: false });
    expect(JSON.stringify(b.json)).not.toContain('@');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('returns 401 without a token, 503 when unconfigured and 405 for POST', async () => {
    const fake = fakeSupabase();
    expect((await handleMe(req({ method: 'GET' }), { env: ENV, createClient: fake.createClient })).status).toBe(401);
    expect((await handleMe(req({ method: 'GET', token: VIEWER }), { env: {}, createClient: fake.createClient })).status).toBe(503);
    expect((await handleMe(req({ method: 'POST', token: VIEWER }), { env: ENV, createClient: fake.createClient })).status).toBe(405);
  });
});

describe('agentPipelineEnabled (kill switch)', () => {
  it.each([
    [true, 'true', true],
    ['true', 'true', false],
    [1, 'true', false],
    [null, 'true', false],
    [undefined, 'true', false],
    [true, 'false', false],
    [true, undefined, false],
  ])('db value %j with env %s -> %s', async (value, flag, expected) => {
    const fake = fakeSupabase({ settings: value });
    expect(await agentPipelineEnabled(fake.client, { AGENT_PIPELINE_ENABLED: flag })).toBe(expected);
  });
});

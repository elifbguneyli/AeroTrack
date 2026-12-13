import type { Session, SupabaseClient } from '@supabase/supabase-js';

export const TEST_USER_ID = '00000000-0000-4000-8000-0000000000d4';

export function testSession(token = 'at-1'): Session {
  return { access_token: token, user: { id: TEST_USER_ID, user_metadata: {}, app_metadata: {} } } as unknown as Session;
}

/** Mocked supabase-js client for auth UI tests (no network). */
export function mockClient(opts: { session?: Session | null; factors?: { id: string; factor_type: string; status: string }[] } = {}) {
  const session = opts.session === undefined ? testSession() : opts.session;
  const auth = {
    getSession: vi.fn(async () => ({ data: { session }, error: null })),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    signOut: vi.fn(async () => ({ error: null })),
    refreshSession: vi.fn(async () => ({ data: { session }, error: null })),
    exchangeCodeForSession: vi.fn(async () => ({ data: { session, user: session?.user, redirectType: null as string | null }, error: null })),
    updateUser: vi.fn(async () => ({ data: {}, error: null as unknown })),
    mfa: {
      listFactors: vi.fn(async () => ({ data: { all: opts.factors ?? [], totp: [] }, error: null })),
      enroll: vi.fn(async () => ({
        data: { id: 'f-new', type: 'totp', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg/>', secret: 'SYNSEC1', uri: 'otpauth://x' } },
        error: null,
      })),
      challengeAndVerify: vi.fn(async () => ({ data: {}, error: null as unknown })),
      unenroll: vi.fn(async () => ({ data: {}, error: null })),
    },
  };
  return { client: { auth } as unknown as SupabaseClient, auth };
}

import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { AuthProvider } from './AuthProvider';
import { RequireRole } from './RequireRole';
import type { AppRole, MeResponse } from './authContext';

const USER_ID = '00000000-0000-4000-8000-0000000000c3';

/** Minimal mocked supabase-js auth client. */
function fakeClient(session: Session | null) {
  return {
    auth: {
      getSession: vi.fn(async () => ({ data: { session }, error: null })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      signOut: vi.fn(async () => ({ error: null })),
    },
  } as unknown as SupabaseClient;
}

function fakeSession(metadataRole?: string): Session {
  return {
    access_token: 'at-1',
    user: { id: USER_ID, user_metadata: metadataRole ? { role: metadataRole } : {}, app_metadata: {} },
  } as unknown as Session;
}

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{`${loc.pathname}${loc.search}`}</p>;
}

function renderGuard(opts: { client: SupabaseClient | null; serverRole?: AppRole | null; need: AppRole }) {
  const fetchRole = vi.fn(async (): Promise<MeResponse | null> =>
    opts.serverRole ? { userId: USER_ID, role: opts.serverRole, aal: 'aal1' } : null,
  );
  render(
    <AuthProvider client={opts.client} fetchRole={fetchRole}>
      <MemoryRouter initialEntries={['/secret?x=1']}>
        <Routes>
          <Route path="/secret" element={<RequireRole minRole={opts.need}><p>Secret content</p></RequireRole>} />
          <Route path="/auth/sign-in" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
  return { fetchRole };
}

describe('RequireRole', () => {
  it('redirects a signed-out user to sign-in with the current path as next', async () => {
    renderGuard({ client: fakeClient(null), need: 'viewer' });
    expect(await screen.findByTestId('where')).toHaveTextContent('/auth/sign-in?next=%2Fsecret%3Fx%3D1');
    expect(screen.queryByText('Secret content')).toBeNull();
  });

  it('shows no access to a viewer on a super_admin route', async () => {
    renderGuard({ client: fakeClient(fakeSession()), serverRole: 'viewer', need: 'super_admin' });
    expect(await screen.findByRole('heading', { name: 'No access' })).toBeInTheDocument();
    expect(screen.queryByText('Secret content')).toBeNull();
  });

  it('uses the server role, not client metadata claiming super_admin', async () => {
    const { fetchRole } = renderGuard({ client: fakeClient(fakeSession('super_admin')), serverRole: 'viewer', need: 'super_admin' });
    expect(await screen.findByRole('heading', { name: 'No access' })).toBeInTheDocument();
    expect(fetchRole).toHaveBeenCalledWith('at-1');
  });

  it('denies when the server role check fails', async () => {
    renderGuard({ client: fakeClient(fakeSession('super_admin')), serverRole: null, need: 'viewer' });
    expect(await screen.findByText(/role could not be checked/i)).toBeInTheDocument();
  });

  it('renders children for super_admin', async () => {
    renderGuard({ client: fakeClient(fakeSession()), serverRole: 'super_admin', need: 'super_admin' });
    expect(await screen.findByText('Secret content')).toBeInTheDocument();
  });

  it('shows the demo-mode message when sign-in is not configured', () => {
    renderGuard({ client: null, need: 'viewer' });
    expect(screen.getByText('Sign-in is not configured (demo mode)')).toBeInTheDocument();
    expect(screen.queryByText('Secret content')).toBeNull();
  });
});

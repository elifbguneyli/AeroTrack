import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthProvider } from './AuthProvider';
import SignInPage from '../pages/auth/SignInPage';

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname}</p>;
}

function setup(next: string, signInError: unknown = null) {
  const client = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      signInWithPassword: vi.fn(async () => ({ data: {}, error: signInError })),
      signInWithOAuth: vi.fn(async () => ({ data: {}, error: null })),
    },
  };
  render(
    <AuthProvider client={client as unknown as SupabaseClient} fetchRole={async () => null}>
      <MemoryRouter initialEntries={[`/auth/sign-in?next=${encodeURIComponent(next)}`]}>
        <Routes>
          <Route path="/auth/sign-in" element={<SignInPage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
  return client;
}

async function fillAndSubmit() {
  await userEvent.type(screen.getByLabelText(/^Email/), 'viewer@example.com');
  await userEvent.type(screen.getByLabelText(/^Password/), 'syn-pw1');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('SignInPage', () => {
  it('signs in and navigates to a safe same-origin next', async () => {
    const client = setup('/repairs');
    await fillAndSubmit();
    expect(client.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'viewer@example.com', password: 'syn-pw1' });
    expect(await screen.findByTestId('where')).toHaveTextContent('/repairs');
  });

  it('ignores a cross-origin next', async () => {
    setup('https://evil.example.net/x');
    await fillAndSubmit();
    expect(await screen.findByTestId('where')).toHaveTextContent(/^\/$/);
  });

  it('shows a neutral error on failure', async () => {
    setup('/', { message: 'Invalid login credentials' });
    await fillAndSubmit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign-in failed');
  });

  it('starts Google sign-in with the exact callback URL (PKCE)', async () => {
    const client = setup('/');
    await userEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(client.auth.signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: `${window.location.origin}/auth/callback` } });
  });
});

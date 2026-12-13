import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthProvider } from './AuthProvider';
import { rememberNext } from './safeRedirect';
import AuthCallbackPage from '../pages/auth/AuthCallbackPage';
import UpdatePasswordPage from '../pages/auth/UpdatePasswordPage';
import { mockClient } from './testClient.test-util';

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function renderAt(client: SupabaseClient, path: string, element: React.ReactNode) {
  render(
    <AuthProvider client={client} fetchRole={async () => null}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={path.split('?')[0]} element={element} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('password reset (Zara WP-3 item 1)', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('a recovery link opened in a new tab (no flag) lands on set-new-password', async () => {
    sessionStorage.clear();
    const { client, auth } = mockClient();
    auth.exchangeCodeForSession.mockResolvedValueOnce({ data: { session: null as never, user: undefined, redirectType: 'recovery' }, error: null });
    window.history.replaceState(null, '', '/auth/callback?code=recovery-code-1');
    renderAt(client, '/auth/callback', <AuthCallbackPage />);
    expect(await screen.findByTestId('where')).toHaveTextContent('/auth/update-password');
  });

  it('a normal sign-in link goes to the stored safe target', async () => {
    rememberNext('/repairs');
    const { client } = mockClient();
    window.history.replaceState(null, '', '/auth/callback?code=signin-code-2');
    renderAt(client, '/auth/callback', <AuthCallbackPage />);
    expect(await screen.findByTestId('where')).toHaveTextContent('/repairs');
  });
});

describe('password change (Zara WP-3 item 2)', () => {
  it('shows the neutral re-authentication message', async () => {
    const { client, auth } = mockClient();
    auth.updateUser.mockResolvedValueOnce({ data: {}, error: { code: 'reauthentication_needed', message: 'raw server text' } });
    renderAt(client, '/auth/update-password', <UpdatePasswordPage />);
    await userEvent.type(await screen.findByLabelText(/^New password/), 'abcdefghij1');
    await userEvent.type(screen.getByLabelText(/^Confirm new password/), 'abcdefghij1');
    await userEvent.click(screen.getByRole('button', { name: 'Save new password' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('needs a recent sign-in');
    expect(alert).not.toHaveTextContent('raw server text');
  });
});

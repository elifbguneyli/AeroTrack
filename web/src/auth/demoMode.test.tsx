import { screen, within } from '@testing-library/react';
import { renderApp } from '../test/renderApp';
import { publicConfig } from '../config/publicConfig';
import { supabase } from './supabaseClient';

beforeEach(() => localStorage.clear());

describe('demo mode (no public Supabase config)', () => {
  it('creates no Supabase client', () => {
    expect(publicConfig.authEnabled).toBe(false);
    expect(supabase).toBeNull();
  });

  it('renders the app without any sign-in control', () => {
    renderApp('/');
    const topbar = screen.getByTestId('topbar-title').closest('header') as HTMLElement;
    expect(within(topbar).queryByRole('link', { name: 'Sign in' })).toBeNull();
    expect(within(topbar).queryByRole('button', { name: 'Sign out' })).toBeNull();
    expect(screen.getByTestId('topbar-title')).toHaveTextContent('Dashboard');
  });

  it.each(['/auth/sign-in', '/auth/sign-up', '/auth/callback', '/auth/reset-password', '/auth/update-password', '/account'])(
    '%s shows the demo-mode notice and no form',
    (path) => {
      renderApp(path);
      expect(screen.getByText('Sign-in is not configured (demo mode)')).toBeInTheDocument();
      expect(screen.queryByLabelText(/password/i)).toBeNull();
    },
  );
});

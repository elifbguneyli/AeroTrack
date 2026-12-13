import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { takeNext } from '../../auth/safeRedirect';
import { AuthPage } from './AuthPage';

// A PKCE code can be exchanged once; StrictMode runs effects twice in development.
const handled = new Set<string>();

type Outcome = 'working' | 'noCode' | 'failed';

/** The only route that exchanges a PKCE code (client has detectSessionInUrl false). Any ?next= here is ignored. */
function Callback({ client }: { client: SupabaseClient }) {
  const navigate = useNavigate();
  const [outcome, setOutcome] = useState<Outcome>('working');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (!code) {
      const t = setTimeout(() => setOutcome(params.has('error') ? 'failed' : 'noCode'), 0);
      return () => clearTimeout(t);
    }
    if (handled.has(code)) return;
    handled.add(code);
    client.auth.exchangeCodeForSession(code).then(
      ({ data, error }) => {
        if (error) return setOutcome('failed');
        // auth-js returns redirectType 'recovery' for password-reset links (also in a new tab of the same browser).
        const recovery = (data as { redirectType?: string | null }).redirectType === 'recovery';
        const next = takeNext();
        navigate(recovery ? '/auth/update-password' : next, { replace: true });
      },
      () => setOutcome('failed'),
    );
  }, [client, navigate]);

  if (outcome === 'working') return <p className="muted" role="status">Finishing sign-in…</p>;
  if (outcome === 'noCode') {
    return <p>There is nothing to finish here. <Link to="/">Go to Dashboard</Link>.</p>;
  }
  return (
    <p role="alert">
      This link could not be used. It may have expired, or it was opened in another browser. If you just confirmed your
      email, it may already be confirmed: please <Link to="/auth/sign-in">sign in here</Link>.
    </p>
  );
}

export default function AuthCallbackPage() {
  return <AuthPage title="Signing in">{(client) => <Callback client={client} />}</AuthPage>;
}

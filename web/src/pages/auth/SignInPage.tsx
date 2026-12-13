import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { authErrorMessage } from '../../auth/messages';
import { callbackUrl, rememberNext, safeNext } from '../../auth/safeRedirect';
import { FormField } from '../../components/FormField';
import { AuthPage } from './AuthPage';

function SignInForm({ client }: { client: SupabaseClient }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = safeNext(params.get('next'), window.location.origin);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (err) {
        setError(authErrorMessage('signIn'));
        return;
      }
      navigate(next, { replace: true });
    } catch {
      setError(authErrorMessage('generic'));
    } finally {
      setBusy(false);
    }
  };

  const onGoogle = async () => {
    setBusy(true);
    setError(null);
    rememberNext(next);
    try {
      // PKCE: Supabase redirects to Google, then back to /auth/callback?code=… (exact allow-list entry).
      const { error: err } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: callbackUrl() } });
      if (err) setError(authErrorMessage('generic'));
    } catch {
      setError(authErrorMessage('generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <form onSubmit={onSubmit} noValidate={false} aria-label="Sign in with email">
        {error && <div className="form-error" role="alert"><p>{error}</p></div>}
        <FormField label="Email" required>
          {(p) => <input {...p} className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </FormField>
        <FormField label="Password" required>
          {(p) => <input {...p} className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </FormField>
        <div className="action-row">
          <button type="submit" className="btn btn-primary" disabled={busy}>Sign in</button>
          <button type="button" className="btn" disabled={busy} onClick={onGoogle}>Continue with Google</button>
        </div>
      </form>
      <p className="field-hint">
        <Link to="/auth/reset-password">Forgot password?</Link> · <Link to={`/auth/sign-up?next=${encodeURIComponent(next)}`}>Create an account</Link>
      </p>
    </>
  );
}

export default function SignInPage() {
  return (
    <AuthPage title="Sign in" description="New accounts start as viewer. Never sign in on a deploy-preview address.">
      {(client) => <SignInForm client={client} />}
    </AuthPage>
  );
}

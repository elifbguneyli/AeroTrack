import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { authErrorMessage, MIN_PASSWORD } from '../../auth/messages';
import { callbackUrl, rememberNext } from '../../auth/safeRedirect';
import { FormField } from '../../components/FormField';
import { AuthPage } from './AuthPage';

function SignUpForm({ client }: { client: SupabaseClient }) {
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) {
      setError(`Use at least ${MIN_PASSWORD} characters for the password.`);
      return;
    }
    setBusy(true);
    setError(null);
    rememberNext(params.get('next'));
    try {
      const { error: err } = await client.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: callbackUrl() } });
      if (err) setError(authErrorMessage('generic'));
      else setSent(true);
    } catch {
      setError(authErrorMessage('generic'));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <p role="status">
        Check your email. If the address can be registered, we sent a confirmation link. Open it in this browser to finish signing up.
      </p>
    );
  }

  return (
    <>
      <form onSubmit={onSubmit} aria-label="Create an account">
        {error && <div className="form-error" role="alert"><p>{error}</p></div>}
        <FormField label="Email" required>
          {(p) => <input {...p} className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </FormField>
        <FormField label="Password" required hint={`At least ${MIN_PASSWORD} characters.`}>
          {(p) => <input {...p} className="input" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} value={password} onChange={(e) => setPassword(e.target.value)} />}
        </FormField>
        <div className="action-row">
          <button type="submit" className="btn btn-primary" disabled={busy}>Create account</button>
        </div>
      </form>
      <p className="field-hint"><Link to="/auth/sign-in">Already have an account? Sign in</Link></p>
    </>
  );
}

export default function SignUpPage() {
  return (
    <AuthPage title="Create an account" description="Email confirmation is required. New accounts are viewers.">
      {(client) => <SignUpForm client={client} />}
    </AuthPage>
  );
}

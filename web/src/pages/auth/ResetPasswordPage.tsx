import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { authErrorMessage } from '../../auth/messages';
import { callbackUrl } from '../../auth/safeRedirect';
import { FormField } from '../../components/FormField';
import { AuthPage } from './AuthPage';

function ResetForm({ client }: { client: SupabaseClient }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: callbackUrl() });
      // Same message whether or not the account exists (no account enumeration); only transport errors show.
      if (err && err.status !== undefined && err.status >= 500) setError(authErrorMessage('generic'));
      else setSent(true);
    } catch {
      setError(authErrorMessage('generic'));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return <p role="status">If an account exists for that address, we sent a reset link. Open it in this browser.</p>;
  }
  return (
    <>
      <form onSubmit={onSubmit} aria-label="Request a password reset">
        {error && <div className="form-error" role="alert"><p>{error}</p></div>}
        <FormField label="Email" required>
          {(p) => <input {...p} className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </FormField>
        <div className="action-row">
          <button type="submit" className="btn btn-primary" disabled={busy}>Send reset link</button>
        </div>
      </form>
      <p className="field-hint"><Link to="/auth/sign-in">Back to sign in</Link></p>
    </>
  );
}

export default function ResetPasswordPage() {
  return <AuthPage title="Reset password">{(client) => <ResetForm client={client} />}</AuthPage>;
}

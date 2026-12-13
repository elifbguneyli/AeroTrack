import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useAuth } from '../../auth/authContext';
import { authErrorMessage, MIN_PASSWORD, passwordChangeMessage } from '../../auth/messages';
import { FormField } from '../../components/FormField';
import { AuthPage } from './AuthPage';

function UpdateForm({ client }: { client: SupabaseClient }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (auth.status === 'loading') return <p className="muted" role="status">Checking your sign-in…</p>;
  if (auth.status !== 'signedIn') {
    return (
      <p>
        The reset link has expired or was opened in another browser. <Link to="/auth/reset-password">Request a new link</Link>.
      </p>
    );
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters for the password.`);
    if (password !== confirm) return setError('The two passwords do not match.');
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await client.auth.updateUser({ password });
      if (err) setError(passwordChangeMessage(err.code));
      else navigate('/account', { replace: true });
    } catch {
      setError(authErrorMessage('generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={onSubmit} aria-label="Set a new password">
      {error && <div className="form-error" role="alert"><p>{error}</p></div>}
      <FormField label="New password" required hint={`At least ${MIN_PASSWORD} characters.`}>
        {(p) => <input {...p} className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
      </FormField>
      <FormField label="Confirm new password" required>
        {(p) => <input {...p} className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
      </FormField>
      <div className="action-row">
        <button type="submit" className="btn btn-primary" disabled={busy}>Save new password</button>
      </div>
    </form>
  );
}

export default function UpdatePasswordPage() {
  return <AuthPage title="Set a new password">{(client) => <UpdateForm client={client} />}</AuthPage>;
}

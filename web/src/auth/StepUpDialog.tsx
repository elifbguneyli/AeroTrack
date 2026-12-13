import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '../components/Modal';
import { FormField } from '../components/FormField';
import { useAuth } from './authContext';
import { MFA_CODE_ERROR } from './messages';
import { TOTP_CODE, verifiedTotpFactors, type StepUpHint } from './mfa';

interface StepUpDialogProps {
  /** From the server's `mfa` member; the dialog re-checks the factors itself. */
  hint: StepUpHint;
  /** true after challengeAndVerify succeeded (session is now aal2), false when closed. */
  onDone: (ok: boolean) => void;
}

/** 6-digit TOTP prompt (Zara WP-3 M2). The code is never logged, stored or shown back. */
export function StepUpDialog({ hint, onDone }: StepUpDialogProps) {
  const auth = useAuth();
  const client = auth.client;
  const [factorId, setFactorId] = useState<string | null | undefined>(undefined);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    let active = true;
    verifiedTotpFactors(client).then((f) => {
      if (active) setFactorId(f[0]?.id ?? null);
    });
    return () => {
      active = false;
    };
  }, [client]);

  const needsEnrol = !client || factorId === null || (hint === 'enroll' && factorId === undefined);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!client || !factorId) return;
    if (!TOTP_CODE.test(code)) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await client.auth.mfa.challengeAndVerify({ factorId, code });
      if (err) {
        setCode('');
        setError(MFA_CODE_ERROR);
        return;
      }
      await auth.refreshRole();
      onDone(true);
    } catch {
      setCode('');
      setError(MFA_CODE_ERROR);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title="Two-step verification" onClose={() => onDone(false)}>
      {needsEnrol ? (
        <p>
          This action needs two-step verification. Set up an authenticator app on your{' '}
          <Link to="/account" onClick={() => onDone(false)}>Account page</Link> first.
        </p>
      ) : factorId === undefined ? (
        <p className="muted" role="status">Checking your authenticator…</p>
      ) : (
        <form onSubmit={onSubmit} aria-label="Enter your authenticator code">
          {error && <div className="form-error" role="alert"><p>{error}</p></div>}
          <FormField label="6-digit code" required hint="From your authenticator app.">
            {(p) => (
              <input
                {...p}
                className="input"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            )}
          </FormField>
          <div className="action-row">
            <button type="submit" className="btn btn-primary" disabled={busy}>Verify</button>
            <button type="button" className="btn" onClick={() => onDone(false)}>Cancel</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

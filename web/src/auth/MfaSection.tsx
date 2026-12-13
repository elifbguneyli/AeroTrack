import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { Factor } from '@supabase/supabase-js';
import { FormField } from '../components/FormField';
import { useAuth } from './authContext';
import { authErrorMessage, MFA_CODE_ERROR } from './messages';
import { removeUnverifiedTotp, TOTP_CODE, verifiedTotpFactors } from './mfa';
import { StepUpDialog } from './StepUpDialog';

interface Enrolment {
  factorId: string;
  qrCode: string;
  secret: string;
}

/**
 * Account page: TOTP enrolment (Zara WP-3 M1) and removal only from an aal2 session (M4).
 * The QR code and setup secret live only in component state, are shown once and never logged or sent to a function.
 */
export function MfaSection() {
  const auth = useAuth();
  const client = auth.client;
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [reload, setReload] = useState(0);
  const pendingFactor = useRef<string | null>(null);

  useEffect(() => {
    if (!client) return;
    let active = true;
    verifiedTotpFactors(client).then((f) => {
      if (active) setFactors(f);
    });
    return () => {
      active = false;
    };
  }, [client, reload]);

  // Leaving the page mid-enrolment removes the unverified factor.
  useEffect(
    () => () => {
      const id = pendingFactor.current;
      if (client && id) void client.auth.mfa.unenroll({ factorId: id }).catch(() => undefined);
    },
    [client],
  );

  const finish = useCallback(() => {
    pendingFactor.current = null;
    setEnrolment(null);
    setCode('');
    setReload((n) => n + 1);
  }, []);

  if (!client || factors === null) return null;

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      await removeUnverifiedTotp(client);
      const { data, error: err } = await client.auth.mfa.enroll({ factorType: 'totp' });
      if (err || !data) {
        setError(authErrorMessage('generic'));
        return;
      }
      pendingFactor.current = data.id;
      setEnrolment({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
    } catch {
      setError(authErrorMessage('generic'));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    const id = pendingFactor.current;
    finish();
    if (id) await client.auth.mfa.unenroll({ factorId: id }).catch(() => undefined);
  };

  const confirm = async (e: FormEvent) => {
    e.preventDefault();
    if (!enrolment) return;
    if (!TOTP_CODE.test(code)) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await client.auth.mfa.challengeAndVerify({ factorId: enrolment.factorId, code });
      if (err) {
        setCode('');
        setError(MFA_CODE_ERROR);
        return;
      }
      finish();
      await auth.refreshRole();
    } catch {
      setCode('');
      setError(MFA_CODE_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (factorId: string) => {
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await client.auth.mfa.unenroll({ factorId });
      if (err) setError(authErrorMessage('generic'));
      else {
        await client.auth.refreshSession();
        setReload((n) => n + 1);
        await auth.refreshRole();
      }
    } catch {
      setError(authErrorMessage('generic'));
    } finally {
      setBusy(false);
    }
  };

  const verified = factors[0];

  return (
    <section className="card section" aria-labelledby="mfa-heading">
      <h2 id="mfa-heading">Two-step verification</h2>
      {error && <div className="form-error" role="alert"><p>{error}</p></div>}
      {enrolment ? (
        <form onSubmit={confirm} aria-label="Confirm your authenticator">
          <p>Scan this QR code with your authenticator app, or type the setup key. It is shown only now; do not screenshot or share it.</p>
          <img src={enrolment.qrCode} alt="QR code for your authenticator app" width={180} height={180} />
          <p className="field-hint">Setup key: <code data-testid="totp-secret">{enrolment.secret}</code></p>
          <FormField label="6-digit code" required>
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
            <button type="submit" className="btn btn-primary" disabled={busy}>Turn on</button>
            <button type="button" className="btn" onClick={cancel}>Cancel</button>
          </div>
        </form>
      ) : verified ? (
        <>
          <p>Two-step verification is on. Approve, commit and merge ask for a code.</p>
          {auth.aal === 'aal2' ? (
            <button type="button" className="btn btn-danger-outline" disabled={busy} onClick={() => remove(verified.id)}>
              Remove authenticator
            </button>
          ) : (
            <>
              <p className="field-hint">To remove the authenticator, verify with a code first.</p>
              <button type="button" className="btn" onClick={() => setVerifying(true)}>Verify now</button>
            </>
          )}
        </>
      ) : (
        <>
          <p>Add an authenticator app (TOTP). It is required for approve, commit and merge.</p>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={start}>Set up authenticator</button>
        </>
      )}
      {verifying && <StepUpDialog hint="verify" onDone={() => setVerifying(false)} />}
    </section>
  );
}

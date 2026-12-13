import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/authContext';
import { MfaSection } from '../../auth/MfaSection';
import { RequireRole } from '../../auth/RequireRole';
import { PageHeader } from '../../components/PageHeader';

function AccountDetails() {
  const auth = useAuth();
  const navigate = useNavigate();
  return (
    <>
      <PageHeader title="Account" description="Your role comes from the server. Only the owner can change roles." />
      <section className="card section" aria-label="Account details">
        <dl>
          <dt>Role</dt>
          <dd data-testid="account-role">{auth.role ?? 'unknown'}</dd>
          <dt>Sign-in level</dt>
          <dd>{auth.aal === 'aal2' ? 'aal2 (two-step verified)' : auth.aal ?? 'unknown'}</dd>
        </dl>
        <div className="action-row">
          <Link className="btn" to="/auth/update-password">Change password</Link>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              await auth.signOut();
              navigate('/', { replace: true });
            }}
          >
            Sign out
          </button>
        </div>
      </section>
      <MfaSection />
    </>
  );
}

export default function AccountPage() {
  return (
    <RequireRole minRole="viewer">
      <AccountDetails />
    </RequireRole>
  );
}

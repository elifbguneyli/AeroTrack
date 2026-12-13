import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './authContext';

/** Top-bar sign-in / account control. Renders nothing in demo mode (previews and A1 behaviour stay unchanged). */
export function AuthControl() {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (auth.status === 'demo' || auth.status === 'loading') return null;

  if (auth.status === 'signedOut') {
    const onAuthPage = location.pathname.startsWith('/auth/');
    const next = onAuthPage ? '/' : `${location.pathname}${location.search}`;
    return (
      <Link className="btn btn-ghost" to={`/auth/sign-in?next=${encodeURIComponent(next)}`}>
        Sign in
      </Link>
    );
  }

  return (
    <div className="action-row">
      <Link className="btn btn-ghost" to="/account">
        Account{auth.role ? ` (${auth.role === 'super_admin' ? 'super_admin' : 'viewer'})` : ''}
      </Link>
      <button
        type="button"
        className="btn btn-ghost"
        onClick={async () => {
          await auth.signOut();
          navigate('/', { replace: true });
        }}
      >
        Sign out
      </button>
    </div>
  );
}

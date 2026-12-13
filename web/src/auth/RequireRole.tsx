import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { DEMO_MESSAGE, hasRole, useAuth, type AppRole } from './authContext';

interface RequireRoleProps {
  /** 'viewer' = any signed-in user; 'super_admin' = owner only. */
  minRole: AppRole;
  children: ReactNode;
}

/**
 * Route guard (UX only). Signed out -> /auth/sign-in?next=<here>; wrong role -> "no access"; demo mode -> message.
 * The real check is server-side: every privileged function re-reads the role (requireRole).
 */
export function RequireRole({ minRole, children }: RequireRoleProps) {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'demo') {
    return (
      <>
        <PageHeader title="Sign-in required" />
        <EmptyState title={DEMO_MESSAGE} message="This page needs a signed-in account. The rest of the app works as before." />
      </>
    );
  }
  if (auth.status === 'loading' || (auth.status === 'signedIn' && auth.rolePending)) {
    return <p className="muted" role="status">Checking your sign-in…</p>;
  }
  if (auth.status === 'signedOut') {
    const next = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={`/auth/sign-in?next=${encodeURIComponent(next)}`} replace />;
  }
  if (!hasRole(auth.role, minRole)) {
    return (
      <>
        <PageHeader title="No access" />
        <EmptyState
          title="Your account does not have access to this page"
          message={auth.roleError ? 'Your role could not be checked. Try again later.' : 'Ask the owner if you need access.'}
          action={<Link className="btn" to="/">Go to Dashboard</Link>}
        />
      </>
    );
  }
  return <>{children}</>;
}

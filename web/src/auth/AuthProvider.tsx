import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { AuthContext, DEMO_AUTH, type AuthState, type MeResponse } from './authContext';
import { fetchMe } from './me';
import { supabase as defaultClient } from './supabaseClient';

interface AuthProviderProps {
  children: ReactNode;
  /** Injected in tests; defaults to the module client (null in demo mode). */
  client?: SupabaseClient | null;
  fetchRole?: (accessToken: string) => Promise<MeResponse | null>;
}

interface RoleResult {
  token: string;
  me: MeResponse | null;
}

export function AuthProvider({ children, client = defaultClient, fetchRole = fetchMe }: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [roleResult, setRoleResult] = useState<RoleResult | null>(null);
  const [recovery, setRecovery] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!client) return;
    let active = true;
    client.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session);
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });
    const { data } = client.auth.onAuthStateChange((event, next) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_OUT') setRecovery(false);
      setSession(next);
      setReady(true);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [client]);

  const token = session?.access_token ?? null;

  // Role is re-read from the server whenever the access token changes (sign-in, refresh, MFA step-up).
  useEffect(() => {
    if (!client || !token) return;
    let active = true;
    fetchRole(token).then(
      (me) => active && setRoleResult({ token, me }),
      () => active && setRoleResult({ token, me: null }),
    );
    return () => {
      active = false;
    };
  }, [client, token, fetchRole, reload]);

  const refreshRole = useCallback(async () => {
    setReload((n) => n + 1);
  }, []);

  const signOut = useCallback(async () => {
    if (!client) return;
    try {
      await client.auth.signOut();
    } finally {
      setSession(null);
      setRoleResult(null);
    }
  }, [client]);

  const value = useMemo<AuthState>(() => {
    if (!client) return DEMO_AUTH;
    const current = token !== null && roleResult?.token === token ? roleResult : null;
    // Role counts only when it belongs to this session's user.
    const me = current?.me && session && current.me.userId === session.user.id ? current.me : null;
    return {
      status: !ready ? 'loading' : session ? 'signedIn' : 'signedOut',
      client,
      session,
      role: me?.role ?? null,
      aal: me?.aal ?? null,
      rolePending: token !== null && current === null,
      roleError: current !== null && me === null,
      recovery,
      refreshRole,
      signOut,
    };
  }, [client, ready, session, token, roleResult, recovery, refreshRole, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

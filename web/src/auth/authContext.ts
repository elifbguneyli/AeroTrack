import { createContext, useContext } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';

export type AppRole = 'viewer' | 'super_admin';

/** Server-derived identity from GET /.netlify/functions/me (never the email). */
export interface MeResponse {
  userId: string;
  role: AppRole;
  aal: 'aal1' | 'aal2';
  mfaEnrolled?: boolean;
}

export type AuthStatus = 'demo' | 'loading' | 'signedOut' | 'signedIn';

export interface AuthState {
  status: AuthStatus;
  client: SupabaseClient | null;
  session: Session | null;
  /** Role from the server (`me`); null while unknown or when the check failed. UI hint only: functions re-check. */
  role: AppRole | null;
  aal: 'aal1' | 'aal2' | null;
  /** True while the server role for the current token is still being fetched. */
  rolePending: boolean;
  /** True when the server role check failed (treated as no privilege). */
  roleError: boolean;
  /** True after a PASSWORD_RECOVERY event in this tab. */
  recovery: boolean;
  refreshRole: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const DEMO_AUTH: AuthState = {
  status: 'demo',
  client: null,
  session: null,
  role: null,
  aal: null,
  rolePending: false,
  roleError: false,
  recovery: false,
  refreshRole: async () => {},
  signOut: async () => {},
};

export const AuthContext = createContext<AuthState>(DEMO_AUTH);

export function useAuth(): AuthState {
  return useContext(AuthContext);
}

const RANK: Record<AppRole, number> = { viewer: 1, super_admin: 2 };

/** True when the server-reported role is at least `needed`. */
export function hasRole(role: AppRole | null, needed: AppRole): boolean {
  return role !== null && RANK[role] >= RANK[needed];
}

export const DEMO_MESSAGE = 'Sign-in is not configured (demo mode)';

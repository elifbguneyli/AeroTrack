import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { publicConfig, type PublicConfig } from '../config/publicConfig';

/**
 * Browser Supabase client (publishable key only). Created ONLY when both public values are present; in demo mode
 * this is null and no auth feature runs (ADR-0008 (c), supabase-auth-rls rule 8).
 * PKCE flow; codes are exchanged only on /auth/callback (detectSessionInUrl false).
 */
export function createBrowserClient(config: PublicConfig): SupabaseClient | null {
  if (!config.authEnabled || !config.supabaseUrl || !config.supabasePublishableKey) return null;
  return createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: false,
      persistSession: true,
      autoRefreshToken: true,
      storageKey: 'aerotrack:auth',
    },
  });
}

export const supabase: SupabaseClient | null = createBrowserClient(publicConfig);

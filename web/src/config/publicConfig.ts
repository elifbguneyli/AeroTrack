/** Public (browser-safe) configuration. Reads ONLY the two allowed public names (D-8, A2-S-07). */
export interface PublicConfig {
  authEnabled: boolean;
  supabaseUrl: string | null;
  supabasePublishableKey: string | null;
}

export interface PublicEnv {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

const DEMO: PublicConfig = { authEnabled: false, supabaseUrl: null, supabasePublishableKey: null };
const PLACEHOLDER = /your-|placeholder|changeme|example|xxxx|<|>|todo/i;

function usable(value: string | undefined): value is string {
  return typeof value === 'string' && value.trim() !== '' && !PLACEHOLDER.test(value);
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Demo mode (authEnabled false) when either value is absent, a placeholder or malformed. */
export function readPublicConfig(env: PublicEnv): PublicConfig {
  const url = env.VITE_SUPABASE_URL?.trim();
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!usable(url) || !usable(key) || !isHttpsUrl(url) || !key.startsWith('sb_publishable_')) return DEMO;
  return { authEnabled: true, supabaseUrl: url, supabasePublishableKey: key };
}

export const publicConfig: PublicConfig = readPublicConfig({
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
});

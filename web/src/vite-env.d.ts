/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

/** Build-time commit (40 hex or "local"); same value that is written to dist/version.json. */
declare const __APP_COMMIT__: string;

/** Build flag: register the service worker on any host (PWA_REGISTER=1). Default false. */
declare const __PWA_REGISTER__: boolean;

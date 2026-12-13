/** Production hostname of Assignment 2 (public site name). Deploy Previews and localhost never match. */
export const PRODUCTION_HOSTNAME = 'aerotrack-v2.netlify.app';

/**
 * Registration guard (ADR-0010 D2). Register only on the production hostname, or when the build was made with the
 * explicit PWA_REGISTER=1 flag (local offline tests). Deploy Previews, branch deploys and plain localhost never
 * register, so a bad service worker cannot appear outside production.
 */
export function shouldRegisterServiceWorker(hostname: string, buildFlag: boolean): boolean {
  if (buildFlag) return true;
  return hostname === PRODUCTION_HOSTNAME;
}

type Listener = () => void;
let applyUpdate: (() => void) | null = null;
const listeners = new Set<Listener>();

export function setUpdateAvailable(apply: (() => void) | null): void {
  applyUpdate = apply;
  listeners.forEach((l) => l());
}
export function subscribeUpdate(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
export function isUpdateAvailable(): boolean {
  return applyUpdate !== null;
}
export function applyServiceWorkerUpdate(): void {
  applyUpdate?.();
}

/** Registers the SW when allowed. Never throws; the app works without a service worker. */
export async function registerServiceWorker(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  if (!shouldRegisterServiceWorker(window.location.hostname, __PWA_REGISTER__)) return;
  try {
    const { registerSW } = await import('virtual:pwa-register');
    const update = registerSW({
      onNeedRefresh: () => setUpdateAvailable(() => void update(true)),
      onRegisteredSW: (_url, reg) => {
        if (!reg) return;
        // Coarse update check, 60 minutes (ADR-0010 D3).
        window.setInterval(() => void reg.update().catch(() => undefined), 60 * 60 * 1000);
      },
    });
  } catch {
    /* registration failure must never break the app */
  }
}

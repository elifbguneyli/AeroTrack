/** Storage keys and a safe localStorage wrapper with an in-memory fallback. */
export const STORAGE_KEYS = {
  db: 'aerotrack:db',
  backup: 'aerotrack:db:backup',
  theme: 'aerotrack:theme',
} as const;

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createMemoryStorage(initial: Record<string, string> = {}): KeyValueStorage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
  };
}

/** Returns window.localStorage when usable, otherwise an in-memory store (`persistent: false`). */
export function resolveStorage(): { storage: KeyValueStorage; persistent: boolean } {
  try {
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    if (!ls) throw new Error('no localStorage');
    const probe = '__aerotrack_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return { storage: ls, persistent: true };
  } catch {
    return { storage: createMemoryStorage(), persistent: false };
  }
}

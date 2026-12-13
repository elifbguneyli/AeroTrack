/** Storage keys and a safe localStorage wrapper with an in-memory fallback. */
export const STORAGE_KEYS = {
  db: 'aerotrack:db',
  /** Single raw copy kept when stored data is corrupt or records are dropped (legacy v1 key). */
  backup: 'aerotrack:db:backup',
  /** JSON array of versioned pre-migration / pre-import backup keys, oldest first (OD-7). */
  backupIndex: 'aerotrack:db:backup:index',
  /** Same for the separate pre-import / pre-reset pool, so those can never evict a pre-migration backup. */
  safetyBackupIndex: 'aerotrack:db:backup:pre:index',
  theme: 'aerotrack:theme',
} as const;

/** Versioned backup keys are `aerotrack:db:backup:v<fromSchema>:<iso timestamp>`. */
export const BACKUP_KEY_PREFIX = 'aerotrack:db:backup:v';
/** Pre-import / pre-reset backups: `aerotrack:db:backup:pre:v<fromSchema>:<iso timestamp>`. */
export const SAFETY_KEY_PREFIX = 'aerotrack:db:backup:pre:v';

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

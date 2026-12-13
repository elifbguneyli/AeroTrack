/**
 * Data-loss prevention (OD-7): versioned backups before migrations/imports, and the validated JSON backup envelope.
 * Pure functions over a KeyValueStorage; the store wires them in. Educational prototype, synthetic data only.
 */
import { COLLECTION_NAMES, SCHEMA_VERSION, type CollectionName, type DbState, type IsoDate } from '../domain/types';
import { loadState, type LoadOptions } from './persistence';
import { StorageError } from './errors';
import { BACKUP_KEY_PREFIX, SAFETY_KEY_PREFIX, STORAGE_KEYS, type KeyValueStorage } from './storage';

/**
 * Import size cap in characters. Browsers allow roughly 5 million characters per origin in localStorage, so a larger file
 * could never be stored anyway; rejecting it up front also bounds JSON.parse work. The synthetic seed is far below this.
 */
export const MAX_IMPORT_CHARS = 5_000_000;
/** Backups kept per pool (pre-migration pool, and pre-import/pre-reset pool); the oldest is pruned. */
export const MAX_VERSIONED_BACKUPS = 3;

/** Thrown by every mutation while the store is read-only (newer schema found in storage). */
export class ReadOnlyError extends Error {
  constructor(message = 'Stored data was saved by a newer version of AeroTrack. This version is read-only; reload to update or restore a backup.') {
    super(message);
    this.name = 'ReadOnlyError';
  }
}

/** A required backup could not be written, so the data-changing action was not performed (subclass of StorageError). */
export class BackupFailedError extends StorageError {
  constructor(message = 'The current data could not be backed up, so nothing was changed. Export a backup now, free browser storage, then retry.') {
    super(message);
    this.name = 'BackupFailedError';
  }
}

export interface BackupEnvelope {
  app: 'aerotrack';
  kind: 'backup';
  schemaVersion: number;
  exportedAt: string;
  /** Educational-prototype marker, informational only. */
  notice: 'Educational prototype - synthetic data';
  data: unknown;
}

export function buildEnvelope(data: unknown, schemaVersion: number, exportedAt: string): BackupEnvelope {
  return { app: 'aerotrack', kind: 'backup', schemaVersion, exportedAt, notice: 'Educational prototype - synthetic data', data };
}

export type ImportErrorCode =
  | 'TOO_LARGE'
  | 'NOT_JSON'
  | 'BAD_ENVELOPE'
  | 'WRONG_KIND'
  | 'NEWER_SCHEMA'
  | 'INVALID_DATA'
  | 'READ_ONLY'
  | 'BACKUP_FAILED'
  | 'STORAGE_FAILED';

export type ImportCounts = Record<CollectionName | 'activity', number>;

export type ImportResult =
  | {
      ok: true;
      /** Records or activity entries skipped by validation (0 = clean). */
      droppedCount: number;
      /** Records accepted per collection. */
      counts: ImportCounts;
      /** Schema version of the file. */
      fromSchemaVersion: number;
      /** True when migrations ran on the imported data. */
      migrated: boolean;
      /** True for a v1 "Export JSON" file (no envelope). */
      legacyFormat: boolean;
      /** Key of the backup of the replaced data, or null when the store held nothing readable. */
      safetyBackupKey: string | null;
    }
  | { ok: false; code: ImportErrorCode; message: string };

const fail = (code: ImportErrorCode, message: string): { ok: false; code: ImportErrorCode; message: string } => ({ ok: false, code, message });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export type ParsedBackup =
  | { ok: true; state: DbState; droppedCount: number; counts: ImportCounts; fromSchemaVersion: number; migrated: boolean; legacyFormat: boolean }
  | { ok: false; code: ImportErrorCode; message: string };

export const countRecords = (s: DbState): ImportCounts => ({
  ...(Object.fromEntries(COLLECTION_NAMES.map((c) => [c, s[c].length])) as Record<CollectionName, number>),
  activity: s.activity.length,
});

/** Validate backup text without touching storage: size, JSON, envelope, schema, then the normal loadState validation. */
export function parseBackupText(text: unknown, today: IsoDate, options: LoadOptions = {}): ParsedBackup {
  const current = options.currentVersion ?? SCHEMA_VERSION;
  if (typeof text !== 'string') return fail('NOT_JSON', 'The backup is not text.');
  if (text.length > MAX_IMPORT_CHARS) return fail('TOO_LARGE', `The file is larger than ${MAX_IMPORT_CHARS / 1_000_000} million characters (about ${MAX_IMPORT_CHARS / 1_000_000} MB).`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return fail('NOT_JSON', 'The file is not valid JSON.');
  }
  if (!isObj(parsed)) return fail('BAD_ENVELOPE', 'The file is not an AeroTrack backup.');

  let data: unknown;
  let version: unknown;
  let legacyFormat = false;
  if (parsed.app === undefined && parsed.kind === undefined && Array.isArray(parsed.suppliers)) {
    // v1 "Export JSON" file: the state spread at top level (extra keys such as notice/exportedAt are ignored by loadState).
    legacyFormat = true;
    data = parsed;
    version = parsed.schemaVersion;
  } else {
    if (parsed.app !== 'aerotrack') return fail('BAD_ENVELOPE', 'The file is not an AeroTrack backup.');
    if (parsed.kind !== 'backup') return fail('WRONG_KIND', 'The file is an AeroTrack file, but not a backup.');
    data = parsed.data;
    version = parsed.schemaVersion;
  }
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return fail('BAD_ENVELOPE', 'The backup has no valid schema version.');
  if (version > current) return fail('NEWER_SCHEMA', `The backup was made by a newer version of AeroTrack (schema ${version}); this version understands ${current}. Update first.`);
  if (!isObj(data) || data.schemaVersion !== version) return fail('BAD_ENVELOPE', 'The backup data is missing or does not match its schema version.');

  const res = loadState(JSON.stringify(data), today, options);
  if (res.readOnly || res.notice?.kind === 'DATA_RESET') return fail('INVALID_DATA', 'The backup data could not be read and was not imported.');
  return {
    ok: true,
    state: res.state,
    droppedCount: res.notice?.droppedCount ?? 0,
    counts: countRecords(res.state),
    fromSchemaVersion: version,
    migrated: res.migratedFrom !== undefined,
    legacyFormat,
  };
}

// ---- versioned backups -----------------------------------------------------------------------------------------
// Two pools, so that user actions can never evict the recovery copy made before a schema migration:
//   'migration' -> aerotrack:db:backup:v<from>:<iso>      (index aerotrack:db:backup:index)
//   'safety'    -> aerotrack:db:backup:pre:v<from>:<iso>  (index aerotrack:db:backup:pre:index; pre-import and pre-reset)
export type BackupPool = 'migration' | 'safety';
const POOLS: Record<BackupPool, { prefix: string; index: string }> = {
  migration: { prefix: BACKUP_KEY_PREFIX, index: STORAGE_KEYS.backupIndex },
  safety: { prefix: SAFETY_KEY_PREFIX, index: STORAGE_KEYS.safetyBackupIndex },
};

const readIndex = (storage: KeyValueStorage, pool: BackupPool): string[] => {
  try {
    const v: unknown = JSON.parse(storage.getItem(POOLS[pool].index) ?? '[]');
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string' && k.startsWith(POOLS[pool].prefix)) : [];
  } catch {
    return [];
  }
};
const writeIndex = (storage: KeyValueStorage, pool: BackupPool, keys: string[]): void => {
  try {
    storage.setItem(POOLS[pool].index, JSON.stringify(keys));
  } catch {
    /* index is advisory; an orphan backup is still a valid backup */
  }
};
const removeQuietly = (storage: KeyValueStorage, key: string): void => {
  try {
    storage.removeItem(key);
  } catch {
    /* ignore */
  }
};

/** Keys of the versioned backups currently kept in a pool (default: pre-migration), oldest first. */
export function listVersionedBackups(storage: KeyValueStorage, pool: BackupPool = 'migration'): string[] {
  return readIndex(storage, pool);
}

/**
 * Write `raw` to `<pool prefix><fromVersion>:<iso>` and keep at most MAX_VERSIONED_BACKUPS in that pool.
 * On a quota error older backups are dropped one by one and the write retried; the primary value is never touched.
 * Eviction order: the 'safety' pool first, then (only for a 'migration' write) the oldest migration backup.
 * A 'safety' write never evicts a pre-migration backup.
 * Returns the key, or null when no backup could be written (caller must then not overwrite the data it wanted to protect).
 */
export function writeVersionedBackup(storage: KeyValueStorage, fromVersion: number, raw: string, nowIso: string, pool: BackupPool = 'migration'): string | null {
  const key = `${POOLS[pool].prefix}${fromVersion}:${nowIso}`;
  const keys = readIndex(storage, pool).filter((k) => k !== key);
  const safetyKeys = pool === 'migration' ? readIndex(storage, 'safety') : [];
  for (;;) {
    try {
      storage.setItem(key, raw);
      break;
    } catch {
      const victim = safetyKeys.shift();
      if (victim !== undefined) {
        removeQuietly(storage, victim);
        writeIndex(storage, 'safety', safetyKeys);
        continue;
      }
      const oldest = keys.shift();
      if (oldest === undefined) return null;
      removeQuietly(storage, oldest);
    }
  }
  keys.push(key);
  while (keys.length > MAX_VERSIONED_BACKUPS) removeQuietly(storage, keys.shift() as string);
  writeIndex(storage, pool, keys);
  return key;
}

/** Public surface the store adds for the UI (WP1.10). */
export interface StoreSafetyApi {
  /** True while stored data has a newer schema than this build: every mutation rejects with ReadOnlyError. */
  isReadOnly(): boolean;
  /** Full validated-on-import backup envelope of the current data (in read-only mode: the raw stored data, unmodified). */
  exportBackup(): BackupEnvelope;
  /** Validate and replace all data from backup text; backs up current data first; never throws. */
  importBackup(text: string): Promise<ImportResult>;
}

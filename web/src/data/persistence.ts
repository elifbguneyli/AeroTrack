/** Load path: JSON parse -> envelope check -> migrations -> record-by-record rebuild + validation (SEC-04/05). */
import { isIsoDateTime } from '../domain/dates';
import {
  COLLECTION_NAMES,
  ACTIVITY_LIMIT,
  SCHEMA_VERSION,
  type ActivityLogEntry,
  type CollectionName,
  type DbData,
  type DbState,
  type IsoDate,
} from '../domain/types';
import { normalizeRecord, pickActivityEntry, validateActivityEntry, validateRecord } from '../domain/validation';
import { generateSeed } from './seed';

export type NoticeKind = 'DATA_RESET' | 'RECORDS_DROPPED' | 'STORAGE_UNAVAILABLE' | 'READ_ONLY_NEWER_SCHEMA' | 'BACKUP_FAILED' | 'MIGRATION_FAILED' | 'EXTERNAL_CHANGE_IGNORED';
export interface StoreNotice {
  kind: NoticeKind;
  message: string;
  droppedCount?: number;
}

export interface LoadResult {
  state: DbState;
  notice: StoreNotice | null;
  /** True when state differs from what is stored (seeded / repaired) and should be written back. */
  needsSave: boolean;
  /** Raw value to back up before overwriting (corruption or dropped records). */
  backupRaw?: string;
  /** Set when MIGRATIONS ran: the schema version the stored data had. Back up `raw` (versioned) before writing. */
  migratedFrom?: number;
  /** Stored data has a newer schema than this build: view only, never write, never reset (OD-7). */
  readOnly?: boolean;
}

export type MigrationMap = Record<number, (s: Record<string, unknown>) => Record<string, unknown>>;

/** Forward-only migrations: MIGRATIONS[n] converts schema n -> n+1. Empty in v1 (current = 1). */
export const MIGRATIONS: MigrationMap = {};

/** Test seam: inject migrations and the "current" schema version without changing SCHEMA_VERSION. */
export interface LoadOptions {
  migrations?: MigrationMap;
  currentVersion?: number;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Schema version of a raw stored value, or null when it is not a readable envelope. Cheap guard used before every write. */
export function peekSchemaVersion(raw: string | null): number | null {
  if (raw === null) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return isObj(v) && typeof v.schemaVersion === 'number' && Number.isInteger(v.schemaVersion) ? v.schemaVersion : null;
  } catch {
    return null;
  }
}

export const readOnlyNotice = (storedVersion: number | null, current: number): StoreNotice => ({
  kind: 'READ_ONLY_NEWER_SCHEMA',
  message:
    `Stored data was saved by a newer version of AeroTrack (schema ${storedVersion ?? 'newer'}, this version understands ${current}). ` +
    'It is shown read-only and nothing is changed. Reload to get the latest version, or restore a backup.',
});

export const migrationFailedNotice = (storedVersion: number, current: number): StoreNotice => ({
  kind: 'MIGRATION_FAILED',
  message:
    `Stored data (schema ${storedVersion}) could not be upgraded to schema ${current}. It is shown read-only and nothing is changed or deleted. ` +
    'Export a backup now and report this problem.',
});

const reset = (raw: string, today: IsoDate, current: number): LoadResult => ({
  state: { ...generateSeed(today), schemaVersion: current },
  notice: { kind: 'DATA_RESET', message: 'Stored data could not be read and was reset to demo data. A copy of the old data was kept as a backup.' },
  needsSave: true,
  backupRaw: raw,
});

interface Rebuilt {
  state: DbState;
  dropped: number;
}

/** Record-by-record rebuild + validation (SEC-04/05) of an envelope whose collections are known to be arrays. */
function rebuild(env: Record<string, unknown>, today: IsoDate, current: number): Rebuilt {
  let dropped = 0;
  const accepted: DbData = { suppliers: [], purchaseOrders: [], spareParts: [], repairOrders: [], shipments: [] };
  const ids = new Set<string>();
  const order: CollectionName[] = ['suppliers', 'spareParts', 'purchaseOrders', 'repairOrders', 'shipments'];
  for (const name of order) {
    for (const rawRec of env[name] as unknown[]) {
      const rec = normalizeRecord(name, rawRec);
      const baseOk =
        typeof rec.id === 'string' && rec.id.length > 0 && rec.id.length <= 60 && !ids.has(rec.id) && isIsoDateTime(rec.createdAt) && isIsoDateTime(rec.updatedAt);
      if (!baseOk || Object.keys(validateRecord(name, rec, { today, db: accepted, selfId: rec.id as string })).length) {
        dropped++;
        continue;
      }
      ids.add(rec.id as string);
      (accepted[name] as unknown[]).push(rec);
    }
  }
  const activity: ActivityLogEntry[] = [];
  for (const rawAct of env.activity as unknown[]) {
    const a = pickActivityEntry(rawAct);
    if (Object.keys(validateActivityEntry(a)).length) dropped++;
    else activity.push(a as unknown as ActivityLogEntry);
  }
  return { dropped, state: { schemaVersion: current, seededAt: env.seededAt as string, ...accepted, activity: activity.slice(-ACTIVITY_LIMIT) } };
}

const hasEnvelopeShape = (p: Record<string, unknown>): boolean =>
  isIsoDateTime(p.seededAt) && Array.isArray(p.activity) && COLLECTION_NAMES.every((c) => Array.isArray(p[c]));

export function loadState(raw: string | null, today: IsoDate, options: LoadOptions = {}): LoadResult {
  const migrations = options.migrations ?? MIGRATIONS;
  const current = options.currentVersion ?? SCHEMA_VERSION;
  if (raw === null) return { state: { ...generateSeed(today), schemaVersion: current }, notice: null, needsSave: true };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return reset(raw, today, current);
  }
  if (!isObj(parsed) || typeof parsed.schemaVersion !== 'number' || !Number.isInteger(parsed.schemaVersion)) return reset(raw, today, current);
  const storedVersion = parsed.schemaVersion;
  if (storedVersion < 1) return reset(raw, today, current);
  if (storedVersion > current) {
    // Forward guard (OD-7): newer data is never reset or rewritten. Show what this build can read, view only.
    const view = hasEnvelopeShape(parsed)
      ? rebuild(parsed, today, storedVersion).state
      : { schemaVersion: storedVersion, seededAt: '1970-01-01T00:00:00.000Z', suppliers: [], purchaseOrders: [], spareParts: [], repairOrders: [], shipments: [], activity: [] };
    return { state: view, notice: readOnlyNotice(storedVersion, current), needsSave: false, readOnly: true };
  }
  if (!hasEnvelopeShape(parsed)) return reset(raw, today, current);
  // A failed migration is a code defect, not corrupt user data: never reset, keep the stored value, view only.
  const migrationFailed = (): LoadResult => ({
    state: rebuild(parsed, today, storedVersion).state,
    notice: migrationFailedNotice(storedVersion, current),
    needsSave: false,
    readOnly: true,
  });
  let env: Record<string, unknown> = parsed;
  try {
    for (let v = storedVersion; v < current; v++) {
      const m = migrations[v];
      if (!m) return migrationFailed();
      env = { ...m(env), schemaVersion: v + 1 };
    }
  } catch {
    return migrationFailed();
  }
  if (!hasEnvelopeShape(env)) return migrationFailed();

  const { state, dropped } = rebuild(env, today, current);
  const migrated = storedVersion !== current;
  return {
    state,
    notice: dropped
      ? { kind: 'RECORDS_DROPPED', droppedCount: dropped, message: `${dropped} stored record(s) were invalid and were skipped. Use Reset demo data to restore a clean data set.` }
      : null,
    needsSave: dropped > 0 || migrated,
    ...(dropped > 0 ? { backupRaw: raw } : {}),
    ...(migrated ? { migratedFrom: storedVersion } : {}),
  };
}

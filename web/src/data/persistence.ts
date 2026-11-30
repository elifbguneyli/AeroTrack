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

export type NoticeKind = 'DATA_RESET' | 'RECORDS_DROPPED' | 'STORAGE_UNAVAILABLE';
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
  /** Raw value to back up before overwriting (corruption). */
  backupRaw?: string;
}

/** Forward-only migrations: MIGRATIONS[n] converts schema n -> n+1. Empty in v1 (current = 1). */
export const MIGRATIONS: Record<number, (s: Record<string, unknown>) => Record<string, unknown>> = {};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const reset = (raw: string, today: IsoDate): LoadResult => ({
  state: generateSeed(today),
  notice: { kind: 'DATA_RESET', message: 'Stored data could not be read and was reset to demo data. A copy of the old data was kept as a backup.' },
  needsSave: true,
  backupRaw: raw,
});

export function loadState(raw: string | null, today: IsoDate): LoadResult {
  if (raw === null) return { state: generateSeed(today), notice: null, needsSave: true };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return reset(raw, today);
  }
  if (!isObj(parsed) || typeof parsed.schemaVersion !== 'number' || !Number.isInteger(parsed.schemaVersion)) return reset(raw, today);
  if (parsed.schemaVersion > SCHEMA_VERSION || parsed.schemaVersion < 1) return reset(raw, today);
  if (!isIsoDateTime(parsed.seededAt) || !Array.isArray(parsed.activity) || COLLECTION_NAMES.some((c) => !Array.isArray(parsed[c]))) {
    return reset(raw, today);
  }
  let env: Record<string, unknown> = parsed;
  try {
    for (let v = env.schemaVersion as number; v < SCHEMA_VERSION; v++) {
      const m = MIGRATIONS[v];
      if (!m) return reset(raw, today);
      env = { ...m(env), schemaVersion: v + 1 };
    }
  } catch {
    return reset(raw, today);
  }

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
  const state: DbState = {
    schemaVersion: SCHEMA_VERSION,
    seededAt: env.seededAt as string,
    ...accepted,
    activity: activity.slice(-ACTIVITY_LIMIT),
  };
  const migrated = (parsed.schemaVersion as number) !== SCHEMA_VERSION;
  return {
    state,
    notice: dropped
      ? { kind: 'RECORDS_DROPPED', droppedCount: dropped, message: `${dropped} stored record(s) were invalid and were skipped. Use Reset demo data to restore a clean data set.` }
      : null,
    needsSave: dropped > 0 || migrated,
    ...(dropped > 0 ? { backupRaw: raw } : {}),
  };
}

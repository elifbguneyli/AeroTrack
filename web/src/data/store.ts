/** localStorage-backed store: in-memory snapshot, Promise-returning writes, activity log, corruption fallback. */
import { localToday } from '../domain/dates';
import { computeAlerts } from '../domain/alerts';
import { ID_PREFIX, newId, nextBusinessNumber, nextSupplierNumber } from '../domain/ids';
import {
  canDeletePo,
  canDeleteRo,
  canDeleteShipment,
  canDeleteSparePart,
  canDeleteSupplier,
  isSupplierBlocked,
  supplierBlockedMessage,
  type DeleteGuard,
} from '../domain/rules';
import {
  ACTIVITY_LIMIT,
  COLLECTION_ENTITY_TYPE,
  DEMO_ACTOR,
  SCHEMA_VERSION,
  type Alert,
  type CollectionName,
  type DbState,
  type EntityOf,
  type IsoDate,
  type IsoDateTime,
  type PurchaseOrder,
  type RepairOrder,
  type Shipment,
  type SparePart,
} from '../domain/types';
import { normalizeRecord, validateRecord, type FieldErrors } from '../domain/validation';
import { applyTransition, type TransitionEntityType, type TransitionPayload } from '../domain/workflows';
import { editableFields, lockedUpdateFields } from '../domain/workflows';
import { BlockedError, NotFoundError, StorageError, TransitionError, ValidationError } from './errors';
import { BackupFailedError, buildEnvelope, parseBackupText, ReadOnlyError, writeVersionedBackup, type BackupEnvelope, type ImportResult, type StoreSafetyApi } from './backup';
import { loadState, peekSchemaVersion, readOnlyNotice, type MigrationMap, type StoreNotice } from './persistence';
import { generateSeed } from './seed';
import { resolveStorage, STORAGE_KEYS, type KeyValueStorage } from './storage';
import type { InputOf, Repository, Store, TransitionOutcome } from './repository';

export interface StoreOptions {
  storage?: KeyValueStorage;
  /** Local calendar date provider (default: browser local date). */
  today?: () => IsoDate;
  /** Clock for timestamps (default: new Date().toISOString()). */
  now?: () => IsoDateTime;
  /** Listen to `storage` events from other tabs (default false). */
  listenToStorageEvents?: boolean;
  /** Test seam: replace MIGRATIONS (e.g. a fake v1 -> v2) without changing SCHEMA_VERSION. */
  migrations?: MigrationMap;
  /** Test seam: the schema version this "build" understands (default SCHEMA_VERSION). */
  currentSchemaVersion?: number;
}

/** The store plus the data-safety API (read-only state, validated backup export/import). */
export type SafeStore = Store & StoreSafetyApi;

type Rec = Record<string, unknown>;

/** Fields stripped on create and rejected on update, per collection (set only by workflow actions). */
const OWNED: Record<CollectionName, readonly string[]> = {
  suppliers: [],
  spareParts: [],
  purchaseOrders: ['status', 'fx', 'originalPromisedDate', 'actualDeliveryDate', 'submittedAt', 'acknowledgedAt', 'shippedAt', 'receivedAt', 'closedAt', 'cancelledAt', 'cancelReason'],
  repairOrders: ['status', 'quotedFx', 'finalFx', 'sentDate', 'vendorReceivedDate', 'quoteReceivedDate', 'quoteApprovedDate', 'completedDate', 'returnedDate', 'closedDate', 'closeReason', 'quotedCost', 'finalCost', 'outcome'],
  shipments: ['status', 'customsStatus', 'customsHoldReason', 'actualDeliveryDate', 'shippedAt', 'arrivedAt', 'customsHeldAt', 'customsReleasedAt', 'exceptionAt', 'exceptionNote', 'cancelledAt', 'cancelReason'],
};
const COLLECTION_OF: Record<TransitionEntityType, CollectionName> = {
  PURCHASE_ORDER: 'purchaseOrders',
  REPAIR_ORDER: 'repairOrders',
  SHIPMENT: 'shipments',
};
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function entityLabel(collection: CollectionName, e: Rec): string {
  if (collection === 'spareParts') {
    const p = e as unknown as SparePart;
    return `${p.partNumber} ${p.serialNumber ?? p.batchNumber ?? ''}`.trim();
  }
  return String(e.number);
}

export function createStore(options: StoreOptions = {}): SafeStore {
  const resolved = options.storage ? { storage: options.storage, persistent: true } : resolveStorage();
  const storage = resolved.storage;
  const today = options.today ?? (() => localToday());
  const nowFn = options.now ?? (() => new Date().toISOString());
  const listeners = new Set<() => void>();
  const currentVersion = options.currentSchemaVersion ?? SCHEMA_VERSION;
  const loadOpts = { currentVersion, ...(options.migrations ? { migrations: options.migrations } : {}) };
  let readOnly = false;
  /** Backups still owed for data loaded this session (each returns true once written). No backup -> no write (OD-7). */
  let owedBackups: Array<() => boolean> = [];

  let state: DbState;
  let notice: StoreNotice | null = null;
  let alertCache: { state: DbState; today: IsoDate; alerts: Alert[] } | null = null;

  const assertWritable = (): void => {
    if (readOnly) throw new ReadOnlyError();
  };
  const enterReadOnly = (storedVersion: number | null): void => {
    readOnly = true;
    notice = readOnlyNotice(storedVersion, currentVersion);
    notify();
  };
  /** Compare-and-set: re-read the stored schemaVersion; if another tab/build wrote a newer one, abort and go read-only. */
  const writeRaw = (value: string): void => {
    assertWritable();
    let stored: string | null = null;
    try {
      stored = storage.getItem(STORAGE_KEYS.db);
    } catch {
      /* unreadable storage: the write below reports StorageError */
    }
    const storedVersion = peekSchemaVersion(stored);
    if (storedVersion !== null && storedVersion > currentVersion) {
      enterReadOnly(storedVersion);
      throw new ReadOnlyError();
    }
    if (owedBackups.length) {
      owedBackups = owedBackups.filter((write) => !write());
      if (owedBackups.length) throw new BackupFailedError('Stored data still could not be backed up, so nothing was saved. Export a backup now, free browser storage, then retry.');
    }
    try {
      storage.setItem(STORAGE_KEYS.db, value);
    } catch {
      throw new StorageError();
    }
  };
  const notify = () => listeners.forEach((l) => l());

  const initialLoad = (raw: string | null) => {
    const res = loadState(raw, today(), loadOpts);
    state = res.state;
    notice = res.notice;
    if (res.readOnly) {
      readOnly = true; // forward guard: no backup, no write, raw value stays byte-identical
      return;
    }
    const owed: Array<() => boolean> = [];
    if (res.backupRaw !== undefined) {
      const rawCopy = res.backupRaw;
      owed.push(() => {
        try {
          storage.setItem(STORAGE_KEYS.backup, rawCopy);
          return true;
        } catch {
          return false;
        }
      });
    }
    if (res.migratedFrom !== undefined && raw !== null) {
      const from = res.migratedFrom;
      owed.push(() => writeVersionedBackup(storage, from, raw, nowFn()) !== null);
    }
    owedBackups = owed.filter((write) => !write());
    if (owedBackups.length && res.needsSave) {
      // Never overwrite stored data we could not back up. The backup is retried before every later write, which stays
      // blocked (StorageError) until it succeeds, so the original value is never lost without a copy.
      notice = {
        kind: 'BACKUP_FAILED',
        message: 'Stored data could not be backed up, so it was left unchanged and changes cannot be saved yet. Export a backup now, then free browser storage and reload.',
      };
      return;
    }
    owedBackups = [];
    if (res.needsSave) {
      try {
        storage.setItem(STORAGE_KEYS.db, JSON.stringify(state));
      } catch {
        /* in-memory state still works */
      }
    }
  };
  let raw0: string | null = null;
  try {
    raw0 = storage.getItem(STORAGE_KEYS.db);
  } catch {
    raw0 = null;
  }
  initialLoad(raw0);
  if (!resolved.persistent && !notice) {
    notice = { kind: 'STORAGE_UNAVAILABLE', message: 'Browser storage is unavailable. Changes are kept in memory only and are lost on reload.' };
  }

  const commit = (next: DbState): void => {
    writeRaw(JSON.stringify(next)); // throws StorageError before any state change
    state = next;
    notify();
  };

  const withActivity = (s: DbState, entries: DbState['activity']): DbState => ({
    ...s,
    activity: [...s.activity, ...entries].slice(-ACTIVITY_LIMIT),
  });
  const activityEntry = (
    collection: CollectionName,
    entity: Rec,
    action: DbState['activity'][number]['action'],
    summary: string,
    when: IsoDateTime,
    from?: string,
    to?: string,
  ): DbState['activity'][number] => ({
    id: newId(ID_PREFIX.activity),
    at: when,
    actor: DEMO_ACTOR,
    entity: COLLECTION_ENTITY_TYPE[collection],
    entityId: String(entity.id),
    entityLabel: entityLabel(collection, entity),
    action,
    ...(from ? { fromStatus: from } : {}),
    ...(to ? { toStatus: to } : {}),
    summary: summary.slice(0, 300),
  });

  const list = <K extends CollectionName>(c: K): readonly EntityOf<K>[] => state[c] as unknown as readonly EntityOf<K>[];
  const find = (c: CollectionName, id: string): Rec | undefined => (state[c] as unknown as Rec[]).find((r) => r.id === id);

  const blockedSupplierError = (c: CollectionName, e: Rec): FieldErrors | undefined => {
    if (c !== 'purchaseOrders' && c !== 'repairOrders') return undefined;
    const key = c === 'purchaseOrders' ? 'supplierId' : 'vendorId';
    const sup = state.suppliers.find((s) => s.id === e[key]);
    return sup && isSupplierBlocked(sup) ? { [key]: supplierBlockedMessage(sup) } : undefined;
  };

  function build(c: CollectionName, input: Rec, now: IsoDateTime): Rec {
    const raw: Rec = { ...input };
    for (const k of OWNED[c]) delete raw[k];
    for (const k of ['id', 'createdAt', 'updatedAt', 'number']) delete raw[k];
    const t = today();
    const rec: Rec = { ...raw, id: newId(ID_PREFIX[c === 'suppliers' ? 'supplier' : c === 'purchaseOrders' ? 'po' : c === 'spareParts' ? 'part' : c === 'repairOrders' ? 'ro' : 'shipment']), createdAt: now, updatedAt: now };
    if (c === 'suppliers') rec.number = nextSupplierNumber(state.suppliers.map((s) => s.number));
    if (c === 'purchaseOrders') {
      rec.number = nextBusinessNumber('PO', t, state.purchaseOrders.map((p) => p.number));
      rec.status = 'DRAFT';
      rec.currency = rec.currency ?? 'USD';
      rec.lines = ((raw.lines as Rec[] | undefined) ?? []).map((l) => ({ ...l, id: typeof l.id === 'string' && l.id ? l.id : newId(ID_PREFIX.line) }));
    }
    if (c === 'spareParts') {
      rec.documents = ((raw.documents as Rec[] | undefined) ?? []).map((d) => ({ ...d, id: typeof d.id === 'string' && d.id ? d.id : newId(ID_PREFIX.doc) }));
    }
    if (c === 'repairOrders') {
      rec.number = nextBusinessNumber('RO', t, state.repairOrders.map((r) => r.number));
      rec.status = 'DRAFT';
      rec.currency = rec.currency ?? 'USD';
      if (rec.contractedTatDays === undefined) {
        const v = state.suppliers.find((s) => s.id === rec.vendorId);
        if (v?.contractedTatDays) rec.contractedTatDays = v.contractedTatDays;
      }
    }
    if (c === 'shipments') {
      rec.number = nextBusinessNumber('SH', t, state.shipments.map((s) => s.number));
      rec.status = 'BOOKED';
      rec.customsStatus = rec.isInternational === true ? 'PENDING' : 'NOT_REQUIRED';
    }
    return normalizeRecord(c, rec);
  }

  function repo<K extends CollectionName>(c: K): Repository<K> {
    return {
      list: () => list(c),
      get: (id) => list(c).find((r) => r.id === id),
      async create(input: InputOf<K>) {
        assertWritable();
        const now = nowFn();
        const rec = build(c, input as unknown as Rec, now);
        const errors = validateRecord(c, rec, { today: today(), db: state, selfId: rec.id as string });
        const blocked = blockedSupplierError(c, rec);
        const all = { ...errors, ...(blocked ?? {}) };
        if (Object.keys(all).length) throw new ValidationError(all);
        const next = withActivity(
          { ...state, [c]: [...(state[c] as unknown[]), rec] } as DbState,
          [activityEntry(c, rec, 'CREATE', `Created ${COLLECTION_ENTITY_TYPE[c].toLowerCase().replace('_', ' ')} ${entityLabel(c, rec)}`, now)],
        );
        commit(next);
        return rec as unknown as EntityOf<K>;
      },
      async update(id: string, patch: Partial<InputOf<K>>) {
        assertWritable();
        const existing = find(c, id);
        if (!existing) throw new NotFoundError('Record');
        const now = nowFn();
        const merged: Rec = { ...existing };
        const touched: string[] = [];
        for (const [k, v] of Object.entries(patch as Rec)) {
          if (['id', 'createdAt', 'updatedAt', 'number'].includes(k)) {
            if (v !== undefined && v !== existing[k]) throw new ValidationError({ [k]: 'This field cannot be changed' });
            continue;
          }
          if (v === undefined || v === '') delete merged[k];
          else merged[k] = v;
          touched.push(k);
        }
        const normalized = normalizeRecord(c, merged);
        const changed = touched.filter((k) => !sameJson(normalized[k], existing[k]));
        if (changed.length === 0) return existing as unknown as EntityOf<K>;
        const fe: FieldErrors = {};
        for (const k of changed) if (OWNED[c].includes(k)) fe[k] = 'This field changes only through workflow actions';
        const locked = lockedUpdateFields(c, existing as { quotedCost?: number });
        for (const k of changed) if (k in locked) fe[k] = locked[k] as string;
        const allowed = editableFields(c, String(existing.status ?? ''));
        if (allowed !== 'ALL') for (const k of changed) if (!OWNED[c].includes(k) && !allowed.includes(k)) fe[k] = 'This field is locked at the current status';
        if (Object.keys(fe).length) throw new ValidationError(fe);
        if (c === 'shipments' && existing.status === 'BOOKED' && changed.includes('isInternational')) {
          normalized.customsStatus = normalized.isInternational === true ? 'PENDING' : 'NOT_REQUIRED';
        }
        normalized.updatedAt = now;
        const errors = validateRecord(c, normalized, { today: today(), db: state, selfId: id });
        const supplierKey = c === 'purchaseOrders' ? 'supplierId' : 'vendorId';
        const blocked =
          (c === 'purchaseOrders' || c === 'repairOrders') && (changed.includes(supplierKey) || existing.status === 'DRAFT')
            ? blockedSupplierError(c, normalized)
            : undefined;
        const all = { ...errors, ...(blocked ?? {}) };
        if (Object.keys(all).length) throw new ValidationError(all);
        const nextList = (state[c] as unknown as Rec[]).map((r) => (r.id === id ? normalized : r));
        commit(withActivity({ ...state, [c]: nextList } as DbState, [activityEntry(c, normalized, 'UPDATE', `Updated ${entityLabel(c, normalized)}: ${changed.join(', ')}`, now)]));
        return normalized as unknown as EntityOf<K>;
      },
      canRemove(id: string): DeleteGuard {
        const e = find(c, id);
        if (!e) return { allowed: false, reason: 'Record not found', blockers: [] };
        if (c === 'suppliers') return canDeleteSupplier(e as never, state);
        if (c === 'purchaseOrders') return canDeletePo(e as unknown as PurchaseOrder, state);
        if (c === 'repairOrders') return canDeleteRo(e as unknown as RepairOrder, state);
        if (c === 'spareParts') return canDeleteSparePart(e as unknown as SparePart);
        return canDeleteShipment();
      },
      async remove(id: string) {
        assertWritable();
        const e = find(c, id);
        if (!e) throw new NotFoundError('Record');
        const guard = this.canRemove(id);
        if (!guard.allowed) throw new BlockedError(guard);
        const now = nowFn();
        let next: DbState = { ...state, [c]: (state[c] as unknown as Rec[]).filter((r) => r.id !== id) } as DbState;
        if (c === 'spareParts') {
          next = {
            ...next,
            repairOrders: next.repairOrders.map((r) => {
              if (r.sparePartId !== id) return r;
              const { sparePartId: _removed, ...rest } = r;
              void _removed;
              return { ...rest, updatedAt: now };
            }),
          };
        }
        // activity keeps only entity, business label, action DELETE, summary, time (never the full record)
        commit(withActivity(next, [activityEntry(c, { id, ...(c === 'spareParts' ? e : { number: e.number }) }, 'DELETE', `Deleted ${entityLabel(c, e)}`, now)]));
      },
    };
  }

  async function transition(kind: TransitionEntityType, id: string, event: string, payload: TransitionPayload = {}): Promise<TransitionOutcome<CollectionName>> {
    assertWritable();
    const c = COLLECTION_OF[kind];
    const existing = find(c, id);
    if (!existing) throw new NotFoundError('Record');
    const now = nowFn();
    const supplierId = c === 'purchaseOrders' ? existing.supplierId : c === 'repairOrders' ? existing.vendorId : undefined;
    const supplier = supplierId ? state.suppliers.find((s) => s.id === supplierId) : undefined;
    const res = applyTransition(kind, existing as unknown as PurchaseOrder & RepairOrder & Shipment, event, payload, today(), { ...(supplier ? { supplier } : {}), now, db: state });
    if (!res.ok) throw new TransitionError(res.error.code, res.error.message, res.error.fieldErrors, res.error.reasonCode);
    const entity = { ...res.entity, updatedAt: now } as unknown as Rec;
    const label = entityLabel(c, entity);
    const entry =
      res.from === res.to
        ? activityEntry(c, entity, 'UPDATE', `${label}: ${res.summary}`, now)
        : activityEntry(c, entity, 'STATUS_CHANGE', `${label}: ${res.summary}`, now, res.from, res.to);
    commit(withActivity({ ...state, [c]: (state[c] as unknown as Rec[]).map((r) => (r.id === id ? entity : r)) } as DbState, [entry]));
    return { entity: entity as unknown as EntityOf<CollectionName>, warnings: res.warnings };
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEYS.db) return;
    const storedVersion = peekSchemaVersion(e.newValue);
    if (storedVersion !== null && storedVersion > currentVersion) {
      // Another tab (newer build) migrated the data: keep our snapshot, stop writing, never reset (OD-7).
      enterReadOnly(storedVersion);
      return;
    }
    // Another tab removed the key (newValue null) or left unreadable data: this tab keeps its own snapshot and writes
    // nothing. Its next save restores the key from memory. A copy of unreadable data goes to the legacy backup key.
    const res = e.newValue === null ? null : loadState(e.newValue, today(), loadOpts);
    if (res === null || res.notice?.kind === 'DATA_RESET') {
      if (res?.backupRaw !== undefined) {
        try {
          storage.setItem(STORAGE_KEYS.backup, res.backupRaw);
        } catch {
          /* best effort */
        }
      }
      if (!readOnly) {
        notice = { kind: 'EXTERNAL_CHANGE_IGNORED', message: 'Another tab removed or damaged the stored data. This tab keeps its current data and your next change saves it again.' };
        notify();
      }
      return;
    }
    if (res.backupRaw !== undefined) {
      try {
        storage.setItem(STORAGE_KEYS.backup, res.backupRaw);
      } catch {
        /* best effort */
      }
    }
    readOnly = res.readOnly === true; // readable again (rollback/restore elsewhere) lifts it; a failed migration sets it
    state = res.state;
    notice = res.notice;
    notify();
  };
  if (options.listenToStorageEvents && typeof window !== 'undefined') window.addEventListener('storage', onStorage);

  const store: SafeStore = {
    suppliers: repo('suppliers'),
    purchaseOrders: repo('purchaseOrders'),
    spareParts: repo('spareParts'),
    repairOrders: repo('repairOrders'),
    shipments: repo('shipments'),
    getSnapshot: () => state,
    subscribe(l) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    getNotice: () => notice,
    dismissNotice() {
      if (notice) {
        notice = null;
        notify();
      }
    },
    today,
    getAlerts() {
      const t = today();
      if (!alertCache || alertCache.state !== state || alertCache.today !== t) alertCache = { state, today: t, alerts: computeAlerts(state, t) };
      return alertCache.alerts;
    },
    transition: transition as Store['transition'],
    async resetDemoData() {
      assertWritable();
      // Reset replaces the user's records, so they are backed up first (pre-reset pool); no backup -> no reset.
      let rawNow: string | null = null;
      try {
        rawNow = storage.getItem(STORAGE_KEYS.db);
      } catch {
        rawNow = null;
      }
      if (rawNow !== null && writeVersionedBackup(storage, peekSchemaVersion(rawNow) ?? state.schemaVersion, rawNow, nowFn(), 'safety') === null) throw new BackupFailedError();
      const fresh = { ...generateSeed(today(), nowFn()), schemaVersion: currentVersion };
      writeRaw(JSON.stringify(fresh));
      state = fresh;
      notice = null;
      notify();
    },
    exportJson: () => JSON.stringify({ notice: 'Educational prototype - synthetic data', exportedAt: nowFn(), ...state }, null, 2),
    isReadOnly: () => readOnly,
    exportBackup(): BackupEnvelope {
      if (readOnly) {
        // Newer-schema data: export what is stored, untouched, so it can be restored by a newer build.
        try {
          const rawStored = storage.getItem(STORAGE_KEYS.db);
          const v = peekSchemaVersion(rawStored);
          if (rawStored !== null && v !== null) return buildEnvelope(JSON.parse(rawStored), v, nowFn());
        } catch {
          /* fall through to the in-memory view */
        }
      }
      return buildEnvelope(state, state.schemaVersion, nowFn());
    },
    async importBackup(text: string): Promise<ImportResult> {
      try {
        if (readOnly) return { ok: false, code: 'READ_ONLY', message: new ReadOnlyError().message };
        const parsed = parseBackupText(text, today(), loadOpts);
        if (!parsed.ok) return parsed;
        // Back up what is stored right now before replacing it (versioned, at most 3 kept).
        let rawNow: string | null = null;
        try {
          rawNow = storage.getItem(STORAGE_KEYS.db);
        } catch {
          rawNow = null;
        }
        const storedVersion = peekSchemaVersion(rawNow);
        if (storedVersion !== null && storedVersion > currentVersion) {
          enterReadOnly(storedVersion);
          return { ok: false, code: 'READ_ONLY', message: new ReadOnlyError().message };
        }
        let safetyBackupKey: string | null = null;
        if (rawNow !== null) {
          safetyBackupKey = writeVersionedBackup(storage, storedVersion ?? state.schemaVersion, rawNow, nowFn(), 'safety');
          if (safetyBackupKey === null) return { ok: false, code: 'BACKUP_FAILED', message: 'The current data could not be backed up, so nothing was imported. Free browser storage and retry.' };
        }
        try {
          writeRaw(JSON.stringify(parsed.state)); // single setItem: replaced entirely or not at all
        } catch (e) {
          if (e instanceof ReadOnlyError) return { ok: false, code: 'READ_ONLY', message: e.message };
          return { ok: false, code: 'STORAGE_FAILED', message: 'The imported data could not be saved to browser storage. Nothing was changed.' };
        }
        state = parsed.state;
        notice = null;
        notify();
        return {
          ok: true,
          droppedCount: parsed.droppedCount,
          counts: parsed.counts,
          fromSchemaVersion: parsed.fromSchemaVersion,
          migrated: parsed.migrated,
          legacyFormat: parsed.legacyFormat,
          safetyBackupKey,
        };
      } catch {
        return { ok: false, code: 'STORAGE_FAILED', message: 'The backup could not be imported. Nothing was changed.' };
      }
    },
    dispose() {
      if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
    },
  };
  return store;
}

let defaultStore: SafeStore | null = null;
/** Lazily created app-wide store (localStorage, local date). */
export function getDefaultStore(): SafeStore {
  if (!defaultStore) defaultStore = createStore({ listenToStorageEvents: true });
  return defaultStore;
}
/** Test helper: drop the singleton. */
export function resetDefaultStoreForTests(): void {
  defaultStore?.dispose();
  defaultStore = null;
}

/** OD-7 data-loss prevention: forward guard, multi-tab compare-and-set, pre-migration backups, validated backup/restore. */
import { describe, expect, it } from 'vitest';
import { createStore } from './store';
import { createMemoryStorage, STORAGE_KEYS, BACKUP_KEY_PREFIX, SAFETY_KEY_PREFIX, type KeyValueStorage } from './storage';
import { generateSeed } from './seed';
import { loadState, type MigrationMap } from './persistence';
import { BackupFailedError, ReadOnlyError, MAX_IMPORT_CHARS, MAX_VERSIONED_BACKUPS, listVersionedBackups, writeVersionedBackup } from './backup';
import { StorageError } from './errors';
import type { SupplierInput } from './repository';
import { SCHEMA_VERSION } from '../domain/types';

/** The schema this build understands, and the next one (a "future build" for the forward-guard and migration-mechanics tests). */
const CUR = SCHEMA_VERSION;
const NEXT = CUR + 1;
const TODAY = '2026-11-30';
const NOW = '2026-11-30T10:00:00.000Z';
const seed = () => JSON.parse(JSON.stringify(generateSeed(TODAY)));
const supplierInput = (over: Partial<SupplierInput> = {}): SupplierInput => ({
  name: 'Test Aero Ltd (fictional)',
  type: 'DISTRIBUTOR',
  approvalStatus: 'APPROVED',
  country: 'DE',
  contactName: 'Anna Berg',
  contactEmail: 'anna.b@example.com',
  ...over,
});
/** An envelope as a future build (schema NEXT) would store it, with an extra field. */
const futureRaw = () => JSON.stringify({ ...seed(), schemaVersion: NEXT, futureField: { fx: 'ECB' } });
const mk = (initial: Record<string, string> = {}, extra: Partial<Parameters<typeof createStore>[0]> = {}) => {
  const storage = createMemoryStorage(initial);
  return { storage, store: createStore({ storage, today: () => TODAY, now: () => NOW, ...extra }) };
};
const backupKeys = (s: KeyValueStorage) => listVersionedBackups(s);
/** Fake CUR -> NEXT migration: adds a field and renames nothing destructive. */
const FAKE: MigrationMap = { [CUR]: (s) => ({ ...s, migratedMarker: true }) };

describe('forward guard (newer schema)', () => {
  it('v2 envelope loaded by v1 code: read-only, notice, storage byte-identical', async () => {
    const raw = futureRaw();
    const { storage, store } = mk({ [STORAGE_KEYS.db]: raw });
    expect(store.isReadOnly()).toBe(true);
    expect(store.getNotice()?.kind).toBe('READ_ONLY_NEWER_SCHEMA');
    expect(store.getSnapshot().suppliers.length).toBe(11); // still viewable
    await expect(store.suppliers.create(supplierInput())).rejects.toBeInstanceOf(ReadOnlyError);
    await expect(store.resetDemoData()).rejects.toBeInstanceOf(ReadOnlyError);
    await expect(store.transition('PURCHASE_ORDER', store.purchaseOrders.list()[0]!.id, 'submit')).rejects.toBeInstanceOf(ReadOnlyError);
    await expect(store.suppliers.remove(store.suppliers.list()[0]!.id)).rejects.toBeInstanceOf(ReadOnlyError);
    await expect(store.suppliers.update(store.suppliers.list()[0]!.id, { name: 'X Ltd (fictional)' })).rejects.toBeInstanceOf(ReadOnlyError);
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(raw);
    expect(storage.getItem(STORAGE_KEYS.backup)).toBeNull();
    expect(backupKeys(storage)).toEqual([]);
  });

  it('loadState on newer data never asks for a write or a backup', () => {
    const res = loadState(futureRaw(), TODAY);
    expect(res.readOnly).toBe(true);
    expect(res.needsSave).toBe(false);
    expect(res.backupRaw).toBeUndefined();
  });

  it('newer data with an unreadable shape shows an empty read-only view, still untouched', () => {
    const raw = JSON.stringify({ schemaVersion: 5, somethingNew: [] });
    const { storage, store } = mk({ [STORAGE_KEYS.db]: raw });
    expect(store.isReadOnly()).toBe(true);
    expect(store.getSnapshot().suppliers).toEqual([]);
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(raw);
  });

  it('read-only export returns the stored newer data unmodified; import is refused', async () => {
    const raw = futureRaw();
    const { store } = mk({ [STORAGE_KEYS.db]: raw });
    const env = store.exportBackup();
    expect(env.schemaVersion).toBe(NEXT);
    expect(env.data).toEqual(JSON.parse(raw));
    const good = JSON.stringify(mk().store.exportBackup());
    const res = await store.importBackup(good);
    expect(res).toMatchObject({ ok: false, code: 'READ_ONLY' });
  });

  it('corrupt data still resets but always backs up first', () => {
    const { storage, store } = mk({ [STORAGE_KEYS.db]: '{broken' });
    expect(storage.getItem(STORAGE_KEYS.backup)).toBe('{broken');
    expect(store.getNotice()?.kind).toBe('DATA_RESET');
    expect(store.isReadOnly()).toBe(false);
  });

  it('corrupt data is left untouched when it cannot be backed up', () => {
    const mem = createMemoryStorage({ [STORAGE_KEYS.db]: '{broken' });
    const orig = mem.setItem;
    mem.setItem = (k, v) => {
      if (k === STORAGE_KEYS.backup) throw new Error('quota');
      orig(k, v);
    };
    const store = createStore({ storage: mem, today: () => TODAY, now: () => NOW });
    expect(mem.getItem(STORAGE_KEYS.db)).toBe('{broken');
    expect(store.getNotice()?.kind).toBe('BACKUP_FAILED');
    expect(store.getSnapshot().suppliers.length).toBe(11);
  });
});

describe('multi-tab', () => {
  it('a storage event carrying a newer schema: read-only, no reset, no write', async () => {
    const { storage, store } = mk({}, { listenToStorageEvents: true });
    const before = store.getSnapshot();
    expect(store.isReadOnly()).toBe(false);
    const raw = futureRaw();
    storage.setItem(STORAGE_KEYS.db, raw); // tab B migrated to v2
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEYS.db, newValue: raw }));
    expect(store.isReadOnly()).toBe(true);
    expect(store.getNotice()?.kind).toBe('READ_ONLY_NEWER_SCHEMA');
    expect(store.getSnapshot()).toBe(before); // not reset to seed, not replaced
    await expect(store.suppliers.create(supplierInput())).rejects.toBeInstanceOf(ReadOnlyError);
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(raw);
    expect(storage.getItem(STORAGE_KEYS.backup)).toBeNull();
    store.dispose();
  });

  it('a storage event with a readable value after read-only lifts read-only (rollback/restore)', () => {
    const { storage, store } = mk({ [STORAGE_KEYS.db]: futureRaw() }, { listenToStorageEvents: true });
    expect(store.isReadOnly()).toBe(true);
    const good = JSON.stringify(generateSeed(TODAY));
    storage.setItem(STORAGE_KEYS.db, good);
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEYS.db, newValue: good }));
    expect(store.isReadOnly()).toBe(false);
    store.dispose();
  });

  it('compare-and-set: a write after another tab stored a newer schema is aborted', async () => {
    const { storage, store } = mk();
    expect(store.isReadOnly()).toBe(false);
    const raw = futureRaw();
    storage.setItem(STORAGE_KEYS.db, raw); // other tab wrote v2; this tab got no event
    await expect(store.suppliers.create(supplierInput())).rejects.toBeInstanceOf(ReadOnlyError);
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(raw);
    expect(store.isReadOnly()).toBe(true);
    expect(store.getNotice()?.kind).toBe('READ_ONLY_NEWER_SCHEMA');
    expect(store.suppliers.list().some((s) => s.name === 'Test Aero Ltd (fictional)')).toBe(false); // memory rolled back
  });

  it('compare-and-set also protects import', async () => {
    const donor = mk();
    const text = JSON.stringify(donor.store.exportBackup());
    const { storage, store } = mk();
    const raw = futureRaw();
    storage.setItem(STORAGE_KEYS.db, raw);
    expect(await store.importBackup(text)).toMatchObject({ ok: false, code: 'READ_ONLY' });
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(raw);
  });
});

describe('pre-migration backup (injected fake migration to the next schema)', () => {
  const v1 = () => JSON.stringify(generateSeed(TODAY));
  it('writes a versioned backup of the exact v1 bytes before saving v2', () => {
    const raw = v1();
    const { storage, store } = mk({ [STORAGE_KEYS.db]: raw }, { migrations: FAKE, currentSchemaVersion: NEXT });
    const keys = backupKeys(storage);
    expect(keys).toEqual([`${BACKUP_KEY_PREFIX}${CUR}:${NOW}`]);
    expect(storage.getItem(keys[0]!)).toBe(raw);
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.db) as string).schemaVersion).toBe(NEXT);
    expect(store.getSnapshot().schemaVersion).toBe(NEXT);
    expect(store.isReadOnly()).toBe(false);
  });

  it('does not write at all when the backup cannot be written (primary stays v1)', () => {
    const raw = v1();
    const mem = createMemoryStorage({ [STORAGE_KEYS.db]: raw });
    const orig = mem.setItem;
    mem.setItem = (k, v) => {
      if (k.startsWith(BACKUP_KEY_PREFIX)) throw new Error('quota');
      orig(k, v);
    };
    const store = createStore({ storage: mem, today: () => TODAY, now: () => NOW, migrations: FAKE, currentSchemaVersion: NEXT });
    expect(mem.getItem(STORAGE_KEYS.db)).toBe(raw);
    expect(store.getNotice()?.kind).toBe('BACKUP_FAILED');
    expect(store.getSnapshot().schemaVersion).toBe(NEXT); // usable in memory
  });

  it('keeps at most 3 versioned backups, newest last', () => {
    const storage = createMemoryStorage();
    for (let i = 1; i <= 5; i++) writeVersionedBackup(storage, 1, `raw${i}`, `2026-11-30T10:00:0${i}.000Z`);
    const keys = backupKeys(storage);
    expect(keys).toHaveLength(MAX_VERSIONED_BACKUPS);
    expect(keys.map((k) => storage.getItem(k))).toEqual(['raw3', 'raw4', 'raw5']);
    expect(storage.getItem(`${BACKUP_KEY_PREFIX}1:2026-11-30T10:00:01.000Z`)).toBeNull();
  });

  it('quota error prunes older backups and retries, never touching the primary value', () => {
    const mem = createMemoryStorage({ [STORAGE_KEYS.db]: 'primary' });
    writeVersionedBackup(mem, 1, 'old1', '2026-11-30T10:00:01.000Z');
    writeVersionedBackup(mem, 1, 'old2', '2026-11-30T10:00:02.000Z');
    const orig = mem.setItem;
    mem.setItem = (k, v) => {
      const held = ['2026-11-30T10:00:01.000Z', '2026-11-30T10:00:02.000Z'].filter((t) => mem.getItem(`${BACKUP_KEY_PREFIX}1:${t}`) !== null).length;
      if (k.startsWith(BACKUP_KEY_PREFIX) && !k.endsWith('index') && held >= 2) throw new Error('quota');
      orig(k, v);
    };
    const key = writeVersionedBackup(mem, 1, 'new', '2026-11-30T10:00:03.000Z');
    expect(key).not.toBeNull();
    expect(mem.getItem(key as string)).toBe('new');
    expect(mem.getItem(STORAGE_KEYS.db)).toBe('primary');
  });

  it.each([
    ['a throwing step', { [CUR]: () => { throw new Error('boom'); } } as MigrationMap],
    ['a missing step', {} as MigrationMap],
    ['an invalid shape after migrating', { [CUR]: () => ({ schemaVersion: NEXT }) } as MigrationMap],
  ])('P2: %s -> read-only MIGRATION_FAILED, stored value untouched, never reset', async (_n, migrations) => {
    const raw = v1();
    const { storage, store } = mk({ [STORAGE_KEYS.db]: raw }, { migrations, currentSchemaVersion: NEXT });
    expect(store.isReadOnly()).toBe(true);
    expect(store.getNotice()?.kind).toBe('MIGRATION_FAILED');
    expect(store.getSnapshot().suppliers.length).toBe(11); // view of the un-migrated data
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(raw);
    expect(storage.getItem(STORAGE_KEYS.backup)).toBeNull();
    await expect(store.suppliers.create(supplierInput())).rejects.toBeInstanceOf(ReadOnlyError);
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(raw);
  });

  it('P1: no backup -> no write for the whole session; the owed backup is retried before the next write', async () => {
    const raw = v1();
    const mem = createMemoryStorage({ [STORAGE_KEYS.db]: raw });
    const orig = mem.setItem;
    let blocked = true;
    mem.setItem = (k, v) => {
      if (blocked && k.startsWith(BACKUP_KEY_PREFIX)) throw new Error('quota');
      orig(k, v);
    };
    const store = createStore({ storage: mem, today: () => TODAY, now: () => NOW, migrations: FAKE, currentSchemaVersion: NEXT });
    expect(store.getNotice()?.kind).toBe('BACKUP_FAILED');
    expect(store.getNotice()?.message).toMatch(/export a backup now/i);
    await expect(store.suppliers.create(supplierInput())).rejects.toBeInstanceOf(StorageError);
    await expect(store.suppliers.create(supplierInput())).rejects.toBeInstanceOf(BackupFailedError);
    expect(mem.getItem(STORAGE_KEYS.db)).toBe(raw); // still the original v1 bytes
    blocked = false;
    await store.suppliers.create(supplierInput());
    const keys = backupKeys(mem);
    expect(keys).toHaveLength(1);
    expect(mem.getItem(keys[0]!)).toBe(raw);
    expect(JSON.parse(mem.getItem(STORAGE_KEYS.db) as string).schemaVersion).toBe(NEXT);
  });

  it('P1b: an owed corruption backup also blocks writes until it succeeds', async () => {
    const mem = createMemoryStorage({ [STORAGE_KEYS.db]: '{broken' });
    const orig = mem.setItem;
    let blocked = true;
    mem.setItem = (k, v) => {
      if (blocked && k === STORAGE_KEYS.backup) throw new Error('quota');
      orig(k, v);
    };
    const store = createStore({ storage: mem, today: () => TODAY, now: () => NOW });
    await expect(store.suppliers.create(supplierInput())).rejects.toBeInstanceOf(StorageError);
    expect(mem.getItem(STORAGE_KEYS.db)).toBe('{broken');
    blocked = false;
    await store.suppliers.create(supplierInput());
    expect(mem.getItem(STORAGE_KEYS.backup)).toBe('{broken');
  });

  it('P3: three imports never evict the pre-migration backup (separate pools)', async () => {
    const raw = v1();
    const storage = createMemoryStorage({ [STORAGE_KEYS.db]: raw });
    let t = 0;
    const store = createStore({ storage, today: () => TODAY, now: () => `2026-11-30T10:00:0${t++}.000Z`, migrations: FAKE, currentSchemaVersion: NEXT });
    const migKey = backupKeys(storage)[0]!;
    const text = JSON.stringify(store.exportBackup());
    for (let i = 0; i < 4; i++) expect(await store.importBackup(text)).toMatchObject({ ok: true });
    expect(storage.getItem(migKey)).toBe(raw);
    expect(backupKeys(storage)).toEqual([migKey]);
    const safety = listVersionedBackups(storage, 'safety');
    expect(safety).toHaveLength(MAX_VERSIONED_BACKUPS);
    expect(safety.every((k) => k.startsWith(SAFETY_KEY_PREFIX))).toBe(true);
  });

  it('quota pressure evicts safety backups before a pre-migration backup, never the reverse', () => {
    const mem = createMemoryStorage();
    writeVersionedBackup(mem, 1, 'mig', '2026-11-30T10:00:01.000Z');
    const s1 = writeVersionedBackup(mem, 2, 'safe1', '2026-11-30T10:00:02.000Z', 'safety') as string;
    const orig = mem.setItem;
    let full = true;
    mem.setItem = (k, v) => {
      if (full && k.startsWith('aerotrack:db:backup:') && !k.endsWith('index') && mem.getItem(s1) !== null) throw new Error('quota');
      orig(k, v);
    };
    // a safety write cannot evict the pre-migration backup: it fails instead (s1 is its own pool's oldest and is evicted first)
    const k2 = writeVersionedBackup(mem, 2, 'safe2', '2026-11-30T10:00:03.000Z', 'safety');
    expect(k2).not.toBeNull();
    expect(mem.getItem(s1)).toBeNull();
    expect(mem.getItem(`${BACKUP_KEY_PREFIX}1:2026-11-30T10:00:01.000Z`)).toBe('mig');
    full = false;
  });

  it('rollback safety: data saved by the migrated "v2 build" is read-only and untouched in a v1 build', async () => {
    const storage = createMemoryStorage({ [STORAGE_KEYS.db]: v1() });
    createStore({ storage, today: () => TODAY, now: () => NOW, migrations: FAKE, currentSchemaVersion: NEXT });
    const v2Stored = storage.getItem(STORAGE_KEYS.db) as string;
    const old = createStore({ storage, today: () => TODAY, now: () => NOW }); // the real v1 build
    expect(old.isReadOnly()).toBe(true);
    await expect(old.suppliers.create(supplierInput())).rejects.toBeInstanceOf(ReadOnlyError);
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(v2Stored);
  });
});

describe('backup export / import', () => {
  it('exports the documented envelope', () => {
    const { store } = mk();
    const env = store.exportBackup();
    expect(env).toMatchObject({ app: 'aerotrack', kind: 'backup', schemaVersion: CUR, exportedAt: NOW });
    expect(env.data).toEqual(store.getSnapshot());
  });

  it('round-trips: import of an export equals the original, and the old data is backed up first', async () => {
    const a = mk();
    await a.store.suppliers.create(supplierInput());
    const text = JSON.stringify(a.store.exportBackup());
    const b = mk();
    expect(b.store.getSnapshot()).not.toEqual(a.store.getSnapshot());
    const before = b.storage.getItem(STORAGE_KEYS.db);
    const res = await b.store.importBackup(text);
    expect(res).toMatchObject({ ok: true, droppedCount: 0, migrated: false, legacyFormat: false, fromSchemaVersion: CUR });
    expect(b.store.getSnapshot()).toEqual(a.store.getSnapshot());
    expect(JSON.parse(b.storage.getItem(STORAGE_KEYS.db) as string)).toEqual(a.store.getSnapshot());
    const key = res.ok ? res.safetyBackupKey : null;
    expect(key).not.toBeNull();
    expect(b.storage.getItem(key as string)).toBe(before);
    expect(res.ok && res.counts.suppliers).toBe(12);
  });

  it('notifies subscribers and clears the notice on a successful import', async () => {
    const donor = mk();
    const { store } = mk({ [STORAGE_KEYS.db]: '{broken' });
    expect(store.getNotice()).not.toBeNull();
    let calls = 0;
    store.subscribe(() => calls++);
    await store.importBackup(JSON.stringify(donor.store.exportBackup()));
    expect(calls).toBe(1);
    expect(store.getNotice()).toBeNull();
  });

  it('accepts a v1 "Export JSON" file (no envelope)', async () => {
    const a = mk();
    const b = mk();
    const res = await b.store.importBackup(a.store.exportJson());
    expect(res).toMatchObject({ ok: true, legacyFormat: true, droppedCount: 0 });
    expect(b.store.getSnapshot()).toEqual(a.store.getSnapshot());
  });

  const rejects = async (text: string, code: string) => {
    const { storage, store } = mk();
    const raw = storage.getItem(STORAGE_KEYS.db);
    const snap = store.getSnapshot();
    const res = await store.importBackup(text);
    expect(res).toMatchObject({ ok: false, code });
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(raw);
    expect(store.getSnapshot()).toBe(snap);
    expect(backupKeys(storage)).toEqual([]);
  };
  const env = (over: Record<string, unknown> = {}) => ({ app: 'aerotrack', kind: 'backup', schemaVersion: CUR, exportedAt: NOW, data: generateSeed(TODAY), ...over });

  it('rejects corrupt JSON', () => rejects('{nope', 'NOT_JSON'));
  it('rejects a non-object / foreign JSON', async () => {
    await rejects('[1,2]', 'BAD_ENVELOPE');
    await rejects(JSON.stringify({ hello: 'world' }), 'BAD_ENVELOPE');
    await rejects(JSON.stringify(env({ app: 'other' })), 'BAD_ENVELOPE');
  });
  it('rejects the wrong kind', () => rejects(JSON.stringify(env({ kind: 'export' })), 'WRONG_KIND'));
  it('rejects a newer schema', () => rejects(JSON.stringify(env({ schemaVersion: NEXT, data: { ...generateSeed(TODAY), schemaVersion: NEXT } })), 'NEWER_SCHEMA'));
  it('rejects mismatching or missing data / version', async () => {
    await rejects(JSON.stringify(env({ schemaVersion: 0 })), 'BAD_ENVELOPE');
    await rejects(JSON.stringify(env({ data: { ...generateSeed(TODAY), schemaVersion: NEXT } })), 'BAD_ENVELOPE');
    await rejects(JSON.stringify(env({ data: null })), 'BAD_ENVELOPE');
  });
  it('rejects data that fails the envelope check instead of resetting to demo data', () =>
    rejects(JSON.stringify(env({ data: { schemaVersion: CUR, suppliers: [] } })), 'INVALID_DATA'));
  it('rejects oversize input', () => rejects(' '.repeat(MAX_IMPORT_CHARS + 1), 'TOO_LARGE'));
  it('rejects non-string input without throwing', async () => {
    const { store } = mk();
    expect(await store.importBackup(undefined as unknown as string)).toMatchObject({ ok: false });
  });

  it('partial-drop import reports counts and keeps the valid records', async () => {
    const s = seed();
    s.suppliers[0].name = 'No suffix GmbH';
    s.purchaseOrders[1].status = 'HACKED';
    const { store } = mk();
    const res = await store.importBackup(JSON.stringify(env({ data: s })));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.droppedCount).toBeGreaterThanOrEqual(2);
    expect(res.counts.suppliers).toBe(10);
    expect(store.getSnapshot().suppliers).toHaveLength(10);
  });

  it('import runs the migrations: older-schema backup is upgraded and flagged', async () => {
    const { store } = mk({}, { migrations: FAKE, currentSchemaVersion: NEXT });
    const res = await store.importBackup(JSON.stringify(env()));
    expect(res).toMatchObject({ ok: true, migrated: true, fromSchemaVersion: CUR });
    expect(store.getSnapshot().schemaVersion).toBe(NEXT);
  });

  it('a failing safety backup leaves state unchanged and reports BACKUP_FAILED', async () => {
    const donor = mk();
    const mem = createMemoryStorage();
    const store = createStore({ storage: mem, today: () => TODAY, now: () => NOW });
    const raw = mem.getItem(STORAGE_KEYS.db);
    const orig = mem.setItem;
    mem.setItem = (k, v) => {
      if (k.startsWith('aerotrack:db:backup:')) throw new Error('quota');
      orig(k, v);
    };
    const res = await store.importBackup(JSON.stringify(donor.store.exportBackup()));
    expect(res).toMatchObject({ ok: false, code: 'BACKUP_FAILED' });
    expect(mem.getItem(STORAGE_KEYS.db)).toBe(raw);
  });

  it('a failing primary write reports STORAGE_FAILED and leaves memory and storage unchanged', async () => {
    const donor = mk();
    await donor.store.suppliers.create(supplierInput());
    const mem = createMemoryStorage();
    const store = createStore({ storage: mem, today: () => TODAY, now: () => NOW });
    const raw = mem.getItem(STORAGE_KEYS.db);
    const snap = store.getSnapshot();
    const orig = mem.setItem;
    mem.setItem = (k, v) => {
      if (k === STORAGE_KEYS.db) throw new Error('quota');
      orig(k, v);
    };
    const res = await store.importBackup(JSON.stringify(donor.store.exportBackup()));
    expect(res).toMatchObject({ ok: false, code: 'STORAGE_FAILED' });
    expect(mem.getItem(STORAGE_KEYS.db)).toBe(raw);
    expect(store.getSnapshot()).toBe(snap);
  });
});

describe('read-only negatives (every mutation path)', () => {
  const mkReadOnly = () => {
    const raw = futureRaw();
    return { raw, ...mk({ [STORAGE_KEYS.db]: raw }) };
  };
  it.each([
    ['update', (s: ReturnType<typeof createStore>) => s.suppliers.update(s.suppliers.list()[0]!.id, { country: 'FR' })],
    ['remove', (s: ReturnType<typeof createStore>) => s.suppliers.remove(s.suppliers.list()[0]!.id)],
    ['transition', (s: ReturnType<typeof createStore>) => s.transition('PURCHASE_ORDER', s.purchaseOrders.list()[0]!.id, 'submit')],
    ['resetDemoData', (s: ReturnType<typeof createStore>) => s.resetDemoData()],
  ])('%s rejects with ReadOnlyError and storage is byte-identical', async (_n, run) => {
    const { raw, storage, store } = mkReadOnly();
    await expect(run(store)).rejects.toBeInstanceOf(ReadOnlyError);
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(raw);
    expect(listVersionedBackups(storage, 'safety')).toEqual([]);
  });

  it('after CAS-triggered read-only, resetDemoData is rejected and storage unchanged', async () => {
    const { storage, store } = mk();
    const raw = futureRaw();
    storage.setItem(STORAGE_KEYS.db, raw);
    await expect(store.suppliers.create(supplierInput())).rejects.toBeInstanceOf(ReadOnlyError);
    await expect(store.resetDemoData()).rejects.toBeInstanceOf(ReadOnlyError);
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(raw);
  });

  it('resetDemoData directly after another tab wrote a newer schema: no reset (CAS), data untouched', async () => {
    const { storage, store } = mk();
    const raw = futureRaw();
    storage.setItem(STORAGE_KEYS.db, raw);
    await expect(store.resetDemoData()).rejects.toBeInstanceOf(ReadOnlyError);
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(raw);
  });
});

describe('resetDemoData backs up first', () => {
  it('writes a pre-reset backup of the exact previous bytes, then resets', async () => {
    const { storage, store } = mk();
    await store.suppliers.create(supplierInput());
    const before = storage.getItem(STORAGE_KEYS.db) as string;
    await store.resetDemoData();
    const keys = listVersionedBackups(storage, 'safety');
    expect(keys).toHaveLength(1);
    expect(storage.getItem(keys[0]!)).toBe(before);
    expect(store.getSnapshot().suppliers).toHaveLength(11);
  });

  it('no backup -> no reset (typed BackupFailedError), state and storage unchanged', async () => {
    const mem = createMemoryStorage();
    const store = createStore({ storage: mem, today: () => TODAY, now: () => NOW });
    await store.suppliers.create(supplierInput());
    const raw = mem.getItem(STORAGE_KEYS.db);
    const snap = store.getSnapshot();
    const orig = mem.setItem;
    mem.setItem = (k, v) => {
      if (k.startsWith('aerotrack:db:backup:')) throw new Error('quota');
      orig(k, v);
    };
    await expect(store.resetDemoData()).rejects.toBeInstanceOf(BackupFailedError);
    expect(mem.getItem(STORAGE_KEYS.db)).toBe(raw);
    expect(store.getSnapshot()).toBe(snap);
  });
});

describe('storage event edge cases', () => {
  const fire = (newValue: string | null) => window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEYS.db, newValue }));

  it('newValue null (other tab cleared storage): keeps this tab data, no write, not read-only, notice; next save restores', async () => {
    const { storage, store } = mk({}, { listenToStorageEvents: true });
    await store.suppliers.create(supplierInput());
    const snap = store.getSnapshot();
    storage.removeItem(STORAGE_KEYS.db);
    fire(null);
    expect(store.getSnapshot()).toBe(snap);
    expect(store.isReadOnly()).toBe(false);
    expect(store.getNotice()?.kind).toBe('EXTERNAL_CHANGE_IGNORED');
    expect(storage.getItem(STORAGE_KEYS.db)).toBeNull(); // this tab wrote nothing
    await store.suppliers.create(supplierInput({ name: 'Second Aero Ltd (fictional)' }));
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.db) as string).suppliers.length).toBe(13); // restored from memory
    store.dispose();
  });

  it('corrupt newValue: keeps this tab data, copies the corrupt value to the legacy backup key, does not write the primary', () => {
    const { storage, store } = mk({}, { listenToStorageEvents: true });
    const snap = store.getSnapshot();
    storage.setItem(STORAGE_KEYS.db, '{broken');
    fire('{broken');
    expect(store.getSnapshot()).toBe(snap);
    expect(store.isReadOnly()).toBe(false);
    expect(storage.getItem(STORAGE_KEYS.db)).toBe('{broken');
    expect(storage.getItem(STORAGE_KEYS.backup)).toBe('{broken');
    store.dispose();
  });

  it('read-only stays read-only when another tab clears the key', () => {
    const { storage, store } = mk({ [STORAGE_KEYS.db]: futureRaw() }, { listenToStorageEvents: true });
    storage.removeItem(STORAGE_KEYS.db);
    fire(null);
    expect(store.isReadOnly()).toBe(true);
    store.dispose();
  });

  it('older-version newValue: migrated in memory only, nothing written', () => {
    const { storage, store } = mk({}, { migrations: FAKE, currentSchemaVersion: NEXT, listenToStorageEvents: true });
    const v1raw = JSON.stringify(generateSeed(TODAY));
    storage.setItem(STORAGE_KEYS.db, v1raw);
    fire(v1raw);
    expect(store.getSnapshot().schemaVersion).toBe(NEXT);
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(v1raw);
    store.dispose();
  });
});

describe('import hardening', () => {
  it('accepts exactly MAX_IMPORT_CHARS and rejects one more', async () => {
    const { store } = mk();
    const base = JSON.stringify(mk().store.exportBackup());
    const exact = base + ' '.repeat(MAX_IMPORT_CHARS - base.length);
    expect(exact.length).toBe(MAX_IMPORT_CHARS);
    expect(await store.importBackup(exact)).toMatchObject({ ok: true });
    expect(await store.importBackup(exact + ' ')).toMatchObject({ ok: false, code: 'TOO_LARGE' });
  });

  it('__proto__ / constructor keys in imported records do not pollute and are not kept', async () => {
    const s = seed();
    s.suppliers[0] = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"x":1},"id":"x"}');
    const text = JSON.stringify({ app: 'aerotrack', kind: 'backup', schemaVersion: CUR, exportedAt: NOW, data: s });
    const { store } = mk();
    const res = await store.importBackup(text);
    expect(res).toMatchObject({ ok: true });
    expect(res.ok && res.droppedCount).toBeGreaterThanOrEqual(1);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(store.getSnapshot().suppliers.some((x) => x.id === 'x')).toBe(false);
  });
});

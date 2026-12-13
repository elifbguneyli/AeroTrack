/** Schema v2 (WP2.2): persistence round trips, migration 1 -> 2, store locks, replacement and the v1-build regression (data-model s11.9). */
import { describe, expect, it } from 'vitest';
import { createStore } from './store';
import { createMemoryStorage, STORAGE_KEYS, BACKUP_KEY_PREFIX } from './storage';
import { generateSeed } from './seed';
import { MIGRATIONS, loadState, migrateV1ToV2, hasEnvelopeShape } from './persistence';
import { listVersionedBackups, parseBackupText } from './backup';
import { TransitionError, ValidationError } from './errors';
import { COLLECTION_NAMES, SCHEMA_VERSION, type DbState, type PurchaseOrder, type RepairOrder } from '../domain/types';
import { validateRecord } from '../domain/validation';
import { isPoOnTime, poTotal } from '../domain/rules';
import { monthlySpend, procurementSpend, supplierOnTimeDelivery } from '../lib/kpi';
import type { FxCandidate } from '../domain/money';
import type { PurchaseOrderInput, RepairOrderInput } from './repository';

const TODAY = '2026-11-30';
const NOW = '2026-11-30T10:00:00.000Z';
const mk = (storage = createMemoryStorage(), extra: Partial<Parameters<typeof createStore>[0]> = {}) => ({
  storage,
  store: createStore({ storage, today: () => TODAY, now: () => NOW, ...extra }),
});
const ECB = (over: Partial<FxCandidate> = {}): FxCandidate => ({ fxRate: 0.8312345678, fxSource: 'FRANKFURTER_V2_ECB', fxRateDate: '2026-11-30', fxRetrievedAt: '2026-11-30T08:00:00.000Z', ...over });
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** The seed as a v1 build stored it: no currency on ROs, no settings, no countries, no v2 records. */
function toV1(state: DbState): Record<string, unknown> {
  const s = clone(state) as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  s.schemaVersion = 1;
  delete s.settings;
  s.purchaseOrders = s.purchaseOrders.filter((p: any) => !p.id.includes('seedfx')); // eslint-disable-line @typescript-eslint/no-explicit-any
  s.repairOrders = s.repairOrders.filter((r: any) => !r.id.includes('seedfx')).map((r: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    delete r.currency;
    return r;
  });
  s.shipments = s.shipments.map((x: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    delete x.declaredValueCurrency;
    delete x.originCountry;
    delete x.destinationCountry;
    return x;
  });
  s.activity = s.activity.filter((a: any) => !a.entityId.includes('seedfx')); // eslint-disable-line @typescript-eslint/no-explicit-any
  return s;
}
const seed = () => generateSeed(TODAY);
const v1Seed = () => toV1(seed());

describe('v2 seed (data-model s11.7)', () => {
  const s = seed();
  it('carries settings, a EUR PO and a GBP RO with MANUAL snapshots and no invented ECB rate', () => {
    expect(s.schemaVersion).toBe(2);
    expect(SCHEMA_VERSION).toBe(2);
    expect(s.settings).toEqual({ homeCountry: 'TR' });
    const eur = s.purchaseOrders.filter((p) => p.currency === 'EUR');
    const gbp = s.repairOrders.filter((r) => r.currency === 'GBP');
    expect(eur).toHaveLength(1);
    expect(gbp).toHaveLength(1);
    for (const f of [eur[0]!.fx, gbp[0]!.quotedFx]) {
      expect(f).toMatchObject({ fxSource: 'MANUAL', manualReason: 'Synthetic seed rate (demo data)' });
    }
    for (const rec of [...s.purchaseOrders, ...s.repairOrders]) {
      for (const f of [(rec as PurchaseOrder).fx, (rec as RepairOrder).quotedFx, (rec as RepairOrder).finalFx]) {
        if (f) expect(f.fxSource).toBe('MANUAL');
      }
    }
  });

  it('every record validates (snapshots, countries, currencies), and the docs/11 records stay USD', () => {
    for (const name of COLLECTION_NAMES) {
      for (const rec of s[name]) expect(validateRecord(name, rec, { today: TODAY, db: s, selfId: rec.id })).toEqual({});
    }
    const scenarioPo = s.purchaseOrders.find((p) => p.number === 'PO-26-0318')!;
    expect(scenarioPo.currency).toBe('USD');
    expect(poTotal(scenarioPo)).toBe(38350);
    const scenarioRo = s.repairOrders.find((r) => r.number === 'RO-26-0127')!;
    expect(scenarioRo).toMatchObject({ currency: 'USD', quotedCost: 14700, finalCost: 14700 });
    expect(scenarioRo.quotedFx).toBeUndefined();
  });

  it('shipments with a declared value have a currency; ports map to countries; business numbers keep their next value', () => {
    for (const sh of s.shipments) {
      if (sh.declaredValue !== undefined) expect(sh.declaredValueCurrency).toBe('USD');
    }
    const sh101 = s.shipments.find((x) => x.number === 'SH-26-0101')!;
    expect(sh101).toMatchObject({ originCountry: 'DE', destinationCountry: 'TR' });
    const numbers = s.purchaseOrders.map((p) => p.number);
    expect(numbers.filter((n) => /^PO-26-03\d\d$/.test(n)).sort().slice(-1)[0]).toBe('PO-26-0318'); // next created PO is still PO-26-0319
    expect(s.repairOrders.map((r) => r.number).filter((n) => /^RO-26-01\d\d$/.test(n)).sort().slice(-1)[0]).toBe('RO-26-0127');
  });

  it('is deterministic and the added records do not shift earlier seed values', () => {
    expect(JSON.stringify(generateSeed(TODAY))).toBe(JSON.stringify(s));
    const v1 = v1Seed() as unknown as { purchaseOrders: PurchaseOrder[] };
    const sameIds = s.purchaseOrders.filter((p) => !p.id.includes('seedfx')).map((p) => p.id);
    expect(v1.purchaseOrders.map((p) => p.id)).toEqual(sameIds);
  });
});

describe('save -> load -> export -> import round trip (item 1)', () => {
  it('a v2 state with fx, quotedFx, finalFx, declaredValueCurrency, countries and settings survives unchanged', async () => {
    const { storage, store } = mk();
    // a real ECB-source snapshot on a fresh EUR PO, with a rate that has many digits
    const sup = store.suppliers.list()[0]!;
    const po = await store.purchaseOrders.create({
      supplierId: sup.id,
      priority: 'ROUTINE',
      orderDate: '2026-11-29',
      promisedDeliveryDate: '2026-12-20',
      currency: 'EUR',
      lines: [{ partNumber: 'syn-hp-30421-03', description: 'Hydraulic pump', quantity: 3, unitPrice: 1234.56, condition: 'OH' }],
      shippingCost: 99.99,
    } as PurchaseOrderInput);
    const out = await store.transition('PURCHASE_ORDER', po.id, 'submit', { fx: ECB() });
    expect(out.entity.fx?.fxRate).toBe(0.8312345678);
    // an RO with both snapshots
    const vendor = store.suppliers.list().find((x) => x.type === 'REPAIR_STATION' && x.approvalStatus === 'APPROVED')!;
    const ro = await store.repairOrders.create({ itemType: 'COMPONENT', partNumber: 'SYN-HP-30421-03', serialNumber: 'SYN-HP-9001', description: 'Hydraulic pump', vendorId: vendor.id, priority: 'ROUTINE', workscope: 'Repair per CMM', expectedCompletionDate: '2026-12-30', currency: 'GBP', estimatedCost: 5000 } as RepairOrderInput);
    for (const [ev, p] of [['send', {}], ['vendor_receive', {}], ['begin_evaluation', {}], ['record_quote', { quotedCost: 5400.5 }], ['approve_quote', { fx: ECB({ fxRate: 1.1764705882 }) }], ['start_repair', {}], ['complete', { outcome: 'REPAIRED', finalCost: 5300.25, fx: ECB({ fxRate: 1.1764705882 }) }]] as const) {
      await store.transition('REPAIR_ORDER', ro.id, ev, p);
    }
    const sh = store.shipments.list().find((x) => x.declaredValueCurrency)!;
    expect(sh.originCountry).toBeTruthy();
    const snap = store.getSnapshot();
    const rec = snap.repairOrders.find((r) => r.id === ro.id)!;
    expect(rec.quotedFx?.fxRate).toBe(1.1764705882);
    expect(rec.finalFx).toMatchObject({ amountOriginal: 5300.25, fxRate: 1.1764705882 });

    // save -> load
    const reloaded = createStore({ storage, today: () => TODAY, now: () => NOW });
    expect(reloaded.getNotice()).toBeNull();
    expect(reloaded.getSnapshot()).toEqual(snap);
    expect(reloaded.getSnapshot().purchaseOrders.find((p) => p.id === po.id)?.fx?.fxRate).toBe(0.8312345678);
    // export -> import (into a different store)
    const text = JSON.stringify(reloaded.exportBackup());
    const other = mk();
    const res = await other.store.importBackup(text);
    expect(res).toMatchObject({ ok: true, droppedCount: 0, migrated: false });
    expect(other.store.getSnapshot()).toEqual(snap);
    expect(other.store.getSnapshot().settings).toEqual({ homeCountry: 'TR' });
    expect(JSON.stringify(other.store.getSnapshot().repairOrders.find((r) => r.id === ro.id)?.finalFx)).toBe(JSON.stringify(rec.finalFx));
  });
});

describe('load validation of v2 records (items 2 and 7)', () => {
  const withPoFx = (patch: (fx: Record<string, unknown>) => Record<string, unknown>): string => {
    const s = clone(seed()) as unknown as DbState;
    const po = s.purchaseOrders.find((p) => p.fx)!;
    po.fx = patch(po.fx as unknown as Record<string, unknown>) as never;
    return JSON.stringify(s);
  };

  it('a snapshot with an extra key is dropped on load with RECORDS_DROPPED and a backup', () => {
    const res = loadState(withPoFx((fx) => ({ ...fx, extra: 1 })), TODAY);
    expect(res.notice).toMatchObject({ kind: 'RECORDS_DROPPED', droppedCount: 1 });
    expect(res.state.purchaseOrders.some((p) => p.id === 'po_seedfx01')).toBe(false);
    expect(res.backupRaw).toBeDefined();
    expect(res.needsSave).toBe(true);
  });

  it('a snapshot with an own __proto__ key is dropped and nothing is polluted', () => {
    const raw = withPoFx((fx) => JSON.parse(`{"__proto__":{"polluted":true},${JSON.stringify(fx).slice(1)}`) as Record<string, unknown>);
    expect(raw).toContain('"__proto__"');
    const res = loadState(raw, TODAY);
    expect(res.notice).toMatchObject({ kind: 'RECORDS_DROPPED' });
    expect(res.state.purchaseOrders.some((p) => p.id === 'po_seedfx01')).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('a valid snapshot is kept with the rate bit-identical', () => {
    const res = loadState(withPoFx((fx) => ({ ...fx, fxRate: 1.0856123456789, amountBase: Math.round(4580 * 1.0856123456789 * 100) / 100 })), TODAY);
    expect(res.notice).toBeNull();
    expect(res.state.purchaseOrders.find((p) => p.id === 'po_seedfx01')?.fx?.fxRate).toBe(1.0856123456789);
  });

  it('settings: an invalid homeCountry is removed and counted; unknown keys are dropped; missing settings is fine', () => {
    const s = clone(seed()) as unknown as Record<string, unknown>;
    s.settings = { homeCountry: 'turkey', extra: 1 };
    const res = loadState(JSON.stringify(s), TODAY);
    expect(res.state.settings).toEqual({});
    expect(res.notice).toMatchObject({ kind: 'RECORDS_DROPPED', droppedCount: 1 });
    delete s.settings;
    const none = loadState(JSON.stringify(s), TODAY);
    expect(none.state.settings).toEqual({});
    expect(none.notice).toBeNull();
    expect(hasEnvelopeShape(s)).toBe(true);
  });

  it('replacesPoId survives save/load, even when the replacement is stored before its target', async () => {
    const { storage, store } = mk();
    const sup = store.suppliers.list().find((x) => x.approvalStatus === 'APPROVED')!;
    const input = (over: Partial<PurchaseOrderInput> = {}): PurchaseOrderInput => ({ supplierId: sup.id, priority: 'ROUTINE', orderDate: '2026-11-29', promisedDeliveryDate: '2026-12-20', currency: 'EUR', lines: [{ partNumber: 'SYN-HP-30421-03', description: 'Pump', quantity: 1, unitPrice: 1000, condition: 'OH' }], ...over });
    const old = await store.purchaseOrders.create(input());
    await store.transition('PURCHASE_ORDER', old.id, 'submit', { fx: ECB() });
    await store.transition('PURCHASE_ORDER', old.id, 'cancel', { reason: 'Price correction needed' });
    const repl = await store.purchaseOrders.create(input({ replacesPoId: old.id, promisedDeliveryDate: '2026-12-28' }));
    const reloaded = createStore({ storage, today: () => TODAY, now: () => NOW });
    expect(reloaded.getNotice()).toBeNull();
    expect(reloaded.purchaseOrders.get(repl.id)?.replacesPoId).toBe(old.id);
    // reverse the order inside the stored array: still loads
    const raw = JSON.parse(storage.getItem(STORAGE_KEYS.db) as string) as DbState;
    raw.purchaseOrders = [...raw.purchaseOrders.filter((p) => p.id === repl.id), ...raw.purchaseOrders.filter((p) => p.id !== repl.id)];
    const res = loadState(JSON.stringify(raw), TODAY);
    expect(res.notice).toBeNull();
    expect(res.state.purchaseOrders.find((p) => p.id === repl.id)?.replacesPoId).toBe(old.id);
  });
});

describe('migration 1 -> 2 (item 4, data-model s11.7)', () => {
  it('sets the defaults and is registered as MIGRATIONS[1]', () => {
    expect(MIGRATIONS[1]).toBe(migrateV1ToV2);
    const v1 = v1Seed() as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const m = migrateV1ToV2(v1) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(m.settings).toEqual({});
    expect(m.repairOrders.every((r: RepairOrder) => r.currency === 'USD')).toBe(true);
    expect(m.purchaseOrders.every((p: PurchaseOrder) => p.currency === 'USD')).toBe(true);
    for (const sh of m.shipments) {
      expect(sh.declaredValueCurrency).toBe(sh.declaredValue === undefined ? undefined : 'USD');
      expect(sh.originCountry).toBeUndefined(); // nothing guessed
    }
    expect(m.purchaseOrders.some((p: PurchaseOrder) => p.fx)).toBe(false); // no snapshots are invented
    expect(v1.settings).toBeUndefined(); // input not mutated
    expect(v1.repairOrders[0].currency).toBeUndefined();
  });

  it('is idempotent: M(M(s)) deep-equals M(s)', () => {
    const once = migrateV1ToV2(v1Seed());
    expect(migrateV1ToV2(once)).toEqual(once);
    const v2 = clone(seed()) as unknown as Record<string, unknown>;
    expect(migrateV1ToV2(v2)).toEqual(v2); // already v2: untouched
  });

  it('keeps explicit values and does not guess a home country', () => {
    const m = migrateV1ToV2({ purchaseOrders: [{ currency: 'EUR' }], repairOrders: [{ currency: 'GBP' }], shipments: [{ declaredValue: 5, declaredValueCurrency: 'CHF' }, { declaredValue: 5 }, { notes: 'x' }], settings: { homeCountry: 'DE' } }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(m.purchaseOrders[0].currency).toBe('EUR');
    expect(m.repairOrders[0].currency).toBe('GBP');
    expect(m.shipments.map((x: Record<string, unknown>) => x.declaredValueCurrency)).toEqual(['CHF', 'USD', undefined]);
    expect(m.settings).toEqual({ homeCountry: 'DE' });
  });

  it('never throws on malformed rows or collections', () => {
    for (const bad of [null, 5, 'x', [], {}, [null, 5, 'x', [1], { currency: null }]]) {
      expect(() => migrateV1ToV2({ purchaseOrders: bad, repairOrders: bad, shipments: bad, settings: bad })).not.toThrow();
    }
    expect(() => migrateV1ToV2({})).not.toThrow();
    const m = migrateV1ToV2({ purchaseOrders: [null, 5, 'x', { currency: null }], repairOrders: 'bad', shipments: undefined }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(m.purchaseOrders).toEqual([null, 5, 'x', { currency: 'USD' }]);
    expect(m.repairOrders).toBe('bad');
    expect(m.settings).toEqual({});
  });

  it('total and monthly spend are identical before and after the migration; PO-26-0318 stays 38,350.00', () => {
    const v1 = v1Seed() as unknown as DbState;
    const res = loadState(JSON.stringify(v1), TODAY);
    expect(res.migratedFrom).toBe(1);
    expect(res.needsSave).toBe(true);
    expect(res.notice).toBeNull();
    expect(res.state.schemaVersion).toBe(2);
    expect(procurementSpend(res.state)).toBe(procurementSpend(v1));
    expect(monthlySpend(res.state, TODAY)).toEqual(monthlySpend(v1, TODAY));
    expect(res.state.purchaseOrders.length).toBe(v1.purchaseOrders.length);
    expect(res.state.repairOrders.length).toBe(v1.repairOrders.length);
    expect(res.state.settings).toEqual({});
    const po = res.state.purchaseOrders.find((p) => p.number === 'PO-26-0318')!;
    expect(poTotal(po)).toBe(38350);
  });

  it('a v1 store load writes a versioned backup of the exact v1 bytes, then saves v2', () => {
    const raw = JSON.stringify(v1Seed());
    const storage = createMemoryStorage({ [STORAGE_KEYS.db]: raw });
    const store = createStore({ storage, today: () => TODAY, now: () => NOW });
    expect(store.isReadOnly()).toBe(false);
    expect(store.getNotice()).toBeNull();
    const keys = listVersionedBackups(storage);
    expect(keys).toEqual([`${BACKUP_KEY_PREFIX}1:${NOW}`]);
    expect(storage.getItem(keys[0]!)).toBe(raw);
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.db) as string).schemaVersion).toBe(2);
    expect(store.getSnapshot().settings).toEqual({});
  });

  it('a v1 "Export JSON" file and a v1 envelope import and migrate', async () => {
    const v1 = v1Seed();
    const legacy = await mk().store.importBackup(JSON.stringify(v1));
    expect(legacy).toMatchObject({ ok: true, legacyFormat: true, migrated: true, fromSchemaVersion: 1, droppedCount: 0 });
    const enveloped = JSON.stringify({ app: 'aerotrack', kind: 'backup', schemaVersion: 1, exportedAt: NOW, data: v1 });
    const { store } = mk();
    const res = await store.importBackup(enveloped);
    expect(res).toMatchObject({ ok: true, legacyFormat: false, migrated: true, fromSchemaVersion: 1, droppedCount: 0 });
    expect(store.getSnapshot().schemaVersion).toBe(2);
    expect(store.getSnapshot().repairOrders.every((r) => r.currency === 'USD')).toBe(true);
    expect(procurementSpend(store.getSnapshot())).toBe(procurementSpend(v1 as unknown as DbState));
    expect(parseBackupText(enveloped, TODAY)).toMatchObject({ ok: true, migrated: true });
  });

  it('a v2 export without settings stays importable (hasEnvelopeShape tolerates it)', async () => {
    const s = clone(seed()) as unknown as Record<string, unknown>;
    delete s.settings;
    const text = JSON.stringify({ app: 'aerotrack', kind: 'backup', schemaVersion: 2, exportedAt: NOW, data: s });
    const { store } = mk();
    expect(await store.importBackup(text)).toMatchObject({ ok: true, droppedCount: 0 });
    expect(store.getSnapshot().settings).toEqual({});
  });
});

describe('newer-schema guard regression (item 10, ADR-0013)', () => {
  it('a v1 build (currentVersion 1) opens v2 data read-only, byte-identical', async () => {
    const raw = JSON.stringify(seed());
    const res = loadState(raw, TODAY, { currentVersion: 1 });
    expect(res.readOnly).toBe(true);
    expect(res.needsSave).toBe(false);
    expect(res.backupRaw).toBeUndefined();
    expect(res.notice?.kind).toBe('READ_ONLY_NEWER_SCHEMA');
    const { storage, store } = mk(createMemoryStorage({ [STORAGE_KEYS.db]: raw }), { currentSchemaVersion: 1 });
    expect(store.isReadOnly()).toBe(true);
    await expect(store.suppliers.update(store.suppliers.list()[0]!.id, { country: 'FR' })).rejects.toThrow();
    await expect(store.resetDemoData()).rejects.toThrow();
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(raw);
    expect(listVersionedBackups(storage)).toEqual([]);
    expect(listVersionedBackups(storage, 'safety')).toEqual([]);
    expect(store.exportBackup().data).toEqual(JSON.parse(raw));
  });
});

describe('store: locks and workflow wiring (item 6)', () => {
  const approvedSupplier = (store: ReturnType<typeof createStore>) => store.suppliers.list().find((x) => x.approvalStatus === 'APPROVED' && x.type === 'DISTRIBUTOR')!;
  const poInput = (supplierId: string, over: Partial<PurchaseOrderInput> = {}): PurchaseOrderInput => ({
    supplierId,
    priority: 'ROUTINE',
    orderDate: '2026-11-29',
    promisedDeliveryDate: '2026-12-20',
    currency: 'EUR',
    lines: [{ partNumber: 'syn-hp-30421-03', description: 'Hydraulic pump', quantity: 2, unitPrice: 500, condition: 'OH' }],
    shippingCost: 20,
    ...over,
  });
  const roInput = (vendorId: string, over: Partial<RepairOrderInput> = {}): RepairOrderInput => ({
    itemType: 'COMPONENT',
    partNumber: 'SYN-HP-30421-03',
    serialNumber: 'SYN-HP-9002',
    description: 'Hydraulic pump',
    vendorId,
    priority: 'ROUTINE',
    workscope: 'Repair per CMM',
    expectedCompletionDate: '2026-12-30',
    estimatedCost: 1000,
    ...over,
  });
  const fail = async (p: Promise<unknown>): Promise<unknown> => p.then(() => undefined, (e: unknown) => e);

  it('a PO defaults to USD, takes a currency on create, edits it in DRAFT and locks it after submit', async () => {
    const { store } = mk();
    const sup = approvedSupplier(store);
    const usd = await store.purchaseOrders.create({ ...poInput(sup.id), currency: undefined });
    expect(usd.currency).toBe('USD');
    const eur = await store.purchaseOrders.create(poInput(sup.id));
    expect(eur.currency).toBe('EUR');
    expect((await store.purchaseOrders.update(eur.id, { currency: 'GBP' })).currency).toBe('GBP');
    await store.purchaseOrders.update(eur.id, { currency: 'EUR' });
    const out = await store.transition('PURCHASE_ORDER', eur.id, 'submit', { fx: ECB() });
    expect(out.entity.fx).toMatchObject({ quoteCurrency: 'EUR', amountOriginal: 1020, amountBase: 847.86 });
    for (const patch of [{ currency: 'GBP' }, { lines: [{ partNumber: 'SYN-HP-30421-03', description: 'Pump', quantity: 1, unitPrice: 1, condition: 'OH' as const }] }, { shippingCost: 1 }] as Partial<PurchaseOrderInput>[]) {
      const e = await fail(store.purchaseOrders.update(eur.id, patch));
      expect(e).toBeInstanceOf(ValidationError);
      expect(Object.values((e as ValidationError).fieldErrors)[0]).toContain('locked');
    }
    const e = await fail(store.purchaseOrders.update(eur.id, { fx: { ...out.entity.fx!, fxRate: 2 } } as never));
    expect((e as ValidationError).fieldErrors.fx).toContain('workflow actions');
  });

  it('a blocked rate surfaces as a TransitionError with the stable reason code; nothing is written', async () => {
    const { storage, store } = mk();
    const sup = approvedSupplier(store);
    const eur = await store.purchaseOrders.create(poInput(sup.id));
    const before = storage.getItem(STORAGE_KEYS.db);
    const e = (await fail(store.transition('PURCHASE_ORDER', eur.id, 'submit'))) as TransitionError;
    expect(e).toBeInstanceOf(TransitionError);
    expect(e).toMatchObject({ code: 'GUARD_FAILED', reasonCode: 'FX_RATE_UNAVAILABLE' });
    expect(storage.getItem(STORAGE_KEYS.db)).toBe(before);
    expect(store.purchaseOrders.get(eur.id)?.status).toBe('DRAFT');
    const stale = (await fail(store.transition('PURCHASE_ORDER', eur.id, 'submit', { fx: ECB({ fxRateDate: '2026-11-24' }) }))) as TransitionError;
    expect(stale.reasonCode).toBe('FX_RATE_STALE');
  });

  it('the activity entry of a committing transition carries rate, rate date and source', async () => {
    const { store } = mk();
    const sup = approvedSupplier(store);
    const a = await store.purchaseOrders.create(poInput(sup.id));
    await store.transition('PURCHASE_ORDER', a.id, 'submit', { fx: ECB() });
    const last = store.getSnapshot().activity.at(-1)!;
    expect(last.summary).toContain('0.8312345678');
    expect(last.summary).toContain('2026-11-30');
    expect(last.summary).toContain('ECB reference rate via Frankfurter');
    expect(last.toStatus).toBe('SUBMITTED');
    const b = await store.purchaseOrders.create(poInput(sup.id));
    await store.transition('PURCHASE_ORDER', b.id, 'submit', { fx: { fxRate: 1.05, fxSource: 'MANUAL', manualReason: 'Rate on supplier quote' } });
    expect(store.getSnapshot().activity.at(-1)!.summary).toContain('Manual rate');
  });

  it('RO: record_quote sets the currency and clears a different-currency estimate; later changes are locked; snapshots are workflow-owned', async () => {
    const { store } = mk();
    const vendor = store.suppliers.list().find((x) => x.type === 'REPAIR_STATION' && x.approvalStatus === 'APPROVED')!;
    const ro = await store.repairOrders.create(roInput(vendor.id));
    expect(ro.currency).toBe('USD');
    // currency editable while no quote is recorded
    expect((await store.repairOrders.update(ro.id, { currency: 'GBP' })).currency).toBe('GBP');
    await store.repairOrders.update(ro.id, { currency: 'USD' });
    for (const ev of ['send', 'vendor_receive', 'begin_evaluation']) await store.transition('REPAIR_ORDER', ro.id, ev);
    const q = await store.transition('REPAIR_ORDER', ro.id, 'record_quote', { quotedCost: 1800, currency: 'EUR' });
    expect(q.entity).toMatchObject({ currency: 'EUR', quotedCost: 1800, estimatedCost: 0 });
    expect(q.warnings.join(' ')).toContain('Estimate cleared');
    expect(store.getSnapshot().activity.at(-1)!.summary).toContain('Estimate cleared: it was in USD and the quote is in EUR');
    const locked = (await fail(store.repairOrders.update(ro.id, { currency: 'GBP' }))) as ValidationError;
    expect(locked.fieldErrors.currency).toBe('Currency is fixed once a quote is recorded');
    for (const k of ['quotedFx', 'finalFx']) {
      const e = (await fail(store.repairOrders.update(ro.id, { [k]: { fxRate: 1 } } as never))) as ValidationError;
      expect(e.fieldErrors[k]).toContain('workflow actions');
    }
    await expect(store.transition('REPAIR_ORDER', ro.id, 'approve_quote')).rejects.toMatchObject({ reasonCode: 'FX_RATE_UNAVAILABLE' });
    const a = await store.transition('REPAIR_ORDER', ro.id, 'approve_quote', { fx: ECB({ fxRate: 0.9 }) });
    expect(a.entity.quotedFx).toMatchObject({ amountOriginal: 1800, amountBase: 1620 });
    for (const ev of ['record_quote', 'approve_quote']) {
      const e = (await fail(store.transition('REPAIR_ORDER', ro.id, ev, { quotedCost: 5, fx: ECB() }))) as TransitionError;
      expect(e.code).toBe('INVALID_TRANSITION');
    }
  });
});

describe('PO replacement through the store (item 7)', () => {
  const setup = async () => {
    const m = mk();
    const sups = m.store.suppliers.list().filter((x) => x.approvalStatus === 'APPROVED' && x.type === 'DISTRIBUTOR');
    const sup = sups[0]!;
    const input = (over: Partial<PurchaseOrderInput> = {}): PurchaseOrderInput => ({
      supplierId: sup.id,
      priority: 'ROUTINE',
      orderDate: '2026-11-29',
      promisedDeliveryDate: '2026-12-20',
      currency: 'EUR',
      lines: [{ partNumber: 'SYN-HP-30421-03', description: 'Hydraulic pump', quantity: 1, unitPrice: 1000, condition: 'OH' }],
      ...over,
    });
    const old = await m.store.purchaseOrders.create(input());
    await m.store.transition('PURCHASE_ORDER', old.id, 'submit', { fx: ECB({ fxRate: 0.9 }) });
    await m.store.transition('PURCHASE_ORDER', old.id, 'cancel', { reason: 'Price correction needed' });
    return { ...m, sup, sups, input, old };
  };
  const reject = async (p: Promise<unknown>) => {
    const e = await p.then(() => undefined, (x: unknown) => x);
    expect(e).toBeInstanceOf(ValidationError);
    expect((e as ValidationError).fieldErrors).toHaveProperty('replacesPoId');
  };

  it('the cancelled PO keeps its fx, leaves spend and is not an OTD miss; the replacement has its own baseline and fx', async () => {
    const { store, input, old } = await setup();
    const kept = store.purchaseOrders.get(old.id)!;
    expect(kept.status).toBe('CANCELLED');
    expect(kept.fx).toMatchObject({ amountOriginal: 1000, amountBase: 900 });
    expect(isPoOnTime(kept)).toBeUndefined();
    const spendBefore = procurementSpend(store.getSnapshot());
    const otdBefore = supplierOnTimeDelivery(store.getSnapshot()).overall;
    const repl = await store.purchaseOrders.create(input({ replacesPoId: old.id, promisedDeliveryDate: '2026-12-28', lines: [{ partNumber: 'SYN-HP-30421-03', description: 'Hydraulic pump', quantity: 1, unitPrice: 1100, condition: 'OH' }] }));
    expect(repl.replacesPoId).toBe(old.id);
    expect(repl.originalPromisedDate).toBeUndefined(); // set at its own submit
    const out = await store.transition('PURCHASE_ORDER', repl.id, 'submit', { fx: ECB({ fxRate: 0.92 }) });
    expect(out.entity.originalPromisedDate).toBe('2026-12-28');
    expect(out.entity.fx).toMatchObject({ amountOriginal: 1100, amountBase: 1012 });
    expect(procurementSpend(store.getSnapshot())).toBe(spendBefore + 1012);
    expect(supplierOnTimeDelivery(store.getSnapshot()).overall).toEqual(otdBefore);
    expect(store.purchaseOrders.get(old.id)?.fx).toEqual(kept.fx);
    expect(store.purchaseOrders.canRemove(old.id)).toMatchObject({ allowed: false });
  });

  it('rejected: missing target, target not cancelled, cancelled from DRAFT, another supplier, already replaced', async () => {
    const { store, sups, input, old } = await setup();
    await reject(store.purchaseOrders.create(input({ replacesPoId: 'po_does_not_exist' })));
    const draft = await store.purchaseOrders.create(input());
    await reject(store.purchaseOrders.create(input({ replacesPoId: draft.id })));
    const draftCancelled = await store.purchaseOrders.create(input());
    await store.transition('PURCHASE_ORDER', draftCancelled.id, 'cancel', { reason: 'Not needed' });
    await reject(store.purchaseOrders.create(input({ replacesPoId: draftCancelled.id })));
    await reject(store.purchaseOrders.create(input({ replacesPoId: old.id, supplierId: sups[1]!.id })));
    await store.purchaseOrders.create(input({ replacesPoId: old.id }));
    await reject(store.purchaseOrders.create(input({ replacesPoId: old.id })));
  });

  it('rejected: changed after create (set later, changed, cleared)', async () => {
    const { store, input, old } = await setup();
    const plain = await store.purchaseOrders.create(input());
    await reject(store.purchaseOrders.update(plain.id, { replacesPoId: old.id }));
    const repl = await store.purchaseOrders.create(input({ replacesPoId: old.id }));
    await reject(store.purchaseOrders.update(repl.id, { replacesPoId: undefined }));
    await reject(store.purchaseOrders.update(repl.id, { replacesPoId: plain.id }));
  });
});

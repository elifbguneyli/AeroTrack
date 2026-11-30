import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from './store';
import { createMemoryStorage, STORAGE_KEYS, resolveStorage, type KeyValueStorage } from './storage';
import { BlockedError, NotFoundError, StorageError, TransitionError, ValidationError } from './errors';
import { generateSeed } from './seed';
import { loadState } from './persistence';
import type { SupplierInput, PurchaseOrderInput, RepairOrderInput, ShipmentInput, SparePartInput } from './repository';

const TODAY = '2026-11-30';
const NOW = '2026-11-30T10:00:00.000Z';
const mk = (storage: KeyValueStorage = createMemoryStorage()) => ({ storage, store: createStore({ storage, today: () => TODAY, now: () => NOW }) });

const supplierInput = (over: Partial<SupplierInput> = {}): SupplierInput => ({
  name: 'Test Aero Ltd (fictional)',
  type: 'DISTRIBUTOR',
  approvalStatus: 'APPROVED',
  country: 'DE',
  contactName: 'Anna Berg',
  contactEmail: 'anna.b@example.com',
  ...over,
});
const poInput = (supplierId: string, over: Partial<PurchaseOrderInput> = {}): PurchaseOrderInput => ({
  supplierId,
  priority: 'ROUTINE',
  orderDate: '2026-11-29',
  promisedDeliveryDate: '2026-12-20',
  lines: [{ partNumber: 'syn-hp-30421-03', description: 'Hydraulic pump', quantity: 1, unitPrice: 1000, condition: 'OH' }],
  ...over,
});

afterEach(() => vi.restoreAllMocks());

describe('persistence', () => {
  it('seeds on first run and persists; second load round-trips identical data', () => {
    const { storage, store } = mk();
    const raw = storage.getItem(STORAGE_KEYS.db);
    expect(raw).toBeTruthy();
    expect(store.getNotice()).toBeNull();
    const second = createStore({ storage, today: () => TODAY, now: () => NOW });
    expect(second.getSnapshot()).toEqual(store.getSnapshot());
    expect(JSON.parse(raw as string).schemaVersion).toBe(1);
  });

  it('writes survive a reload', async () => {
    const { storage, store } = mk();
    const s = await store.suppliers.create(supplierInput());
    const again = createStore({ storage, today: () => TODAY, now: () => NOW });
    expect(again.suppliers.get(s.id)?.name).toBe('Test Aero Ltd (fictional)');
  });

  it.each([
    ['invalid JSON', '{not json'],
    ['non-object', '[1,2]'],
    ['missing schemaVersion', JSON.stringify({ suppliers: [] })],
    ['future schemaVersion', JSON.stringify({ ...generateSeed(TODAY), schemaVersion: 99 })],
    ['missing collection', JSON.stringify({ ...generateSeed(TODAY), shipments: undefined })],
  ])('corruption (%s): backs up raw, reseeds, sets notice', (_n, raw) => {
    const storage = createMemoryStorage({ [STORAGE_KEYS.db]: raw });
    const store = createStore({ storage, today: () => TODAY, now: () => NOW });
    expect(storage.getItem(STORAGE_KEYS.backup)).toBe(raw);
    expect(store.getNotice()?.kind).toBe('DATA_RESET');
    expect(store.getSnapshot().suppliers.length).toBe(11);
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.db) as string).suppliers.length).toBe(11);
    store.dismissNotice();
    expect(store.getNotice()).toBeNull();
  });

  it('drops individually invalid records, rebuilds from known keys, reports count', () => {
    const seed = JSON.parse(JSON.stringify(generateSeed(TODAY)));
    seed.suppliers[0].name = 'No suffix GmbH';
    seed.purchaseOrders[1].status = 'HACKED';
    seed.spareParts[0].__proto__x = 1;
    seed.shipments[0] = JSON.parse('{"__proto__":{"polluted":true},"id":"x"}');
    seed.suppliers[1].isAdmin = true;
    const total = seed.suppliers.length + seed.purchaseOrders.length + seed.shipments.length;
    const res = loadState(JSON.stringify(seed), TODAY);
    expect(res.notice?.kind).toBe('RECORDS_DROPPED');
    expect(res.notice?.droppedCount).toBeGreaterThanOrEqual(3);
    expect(res.state.suppliers.length + res.state.purchaseOrders.length + res.state.shipments.length).toBeLessThan(total);
    expect(res.state.suppliers.some((s) => 'isAdmin' in s)).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    // records that reference a dropped supplier are dropped too (no dangling references)
    const ids = new Set(res.state.suppliers.map((s) => s.id));
    expect(res.state.purchaseOrders.every((p) => ids.has(p.supplierId))).toBe(true);
    expect(res.backupRaw).toBeDefined();
  });

  it('caps activity at 500 on load', () => {
    const seed = generateSeed(TODAY);
    const many = Array.from({ length: 700 }, (_, i) => ({ ...seed.activity[0]!, id: `act_${i}` }));
    expect(loadState(JSON.stringify({ ...seed, activity: many }), TODAY).state.activity).toHaveLength(500);
  });

  it('falls back to memory when localStorage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const { persistent } = resolveStorage();
    expect(persistent).toBe(false);
    const store = createStore({ today: () => TODAY, now: () => NOW });
    expect(store.getNotice()?.kind).toBe('STORAGE_UNAVAILABLE');
    expect(store.getSnapshot().suppliers.length).toBe(11);
  });

  it('a failing write rejects with StorageError and rolls back', async () => {
    const mem = createMemoryStorage();
    const { store } = mk(mem);
    const before = store.getSnapshot();
    mem.setItem = () => {
      throw new Error('quota');
    };
    await expect(store.suppliers.create(supplierInput())).rejects.toBeInstanceOf(StorageError);
    expect(store.getSnapshot()).toBe(before);
  });

  it('resetDemoData restores the seed and clears notices; export has no import path', async () => {
    const { store } = mk();
    await store.suppliers.create(supplierInput());
    await store.resetDemoData();
    expect(store.getSnapshot().suppliers).toHaveLength(11);
    expect(JSON.parse(store.exportJson()).notice).toBe('Educational prototype - synthetic data');
    expect(JSON.parse(store.exportJson()).purchaseOrders.length).toBe(store.purchaseOrders.list().length);
  });
});

describe('subscribe / snapshot', () => {
  it('notifies listeners and swaps the snapshot reference only on change', async () => {
    const { store } = mk();
    const fn = vi.fn();
    const off = store.subscribe(fn);
    const snap = store.getSnapshot();
    expect(store.getSnapshot()).toBe(snap);
    const alerts = store.getAlerts();
    expect(store.getAlerts()).toBe(alerts);
    await store.suppliers.create(supplierInput());
    expect(fn).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot()).not.toBe(snap);
    expect(store.getSnapshot().purchaseOrders).toBe(snap.purchaseOrders);
    off();
    await store.suppliers.create(supplierInput({ name: 'Other Aero Ltd (fictional)' }));
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('create / update / remove', () => {
  it('stamps ids, numbers, timestamps; normalises input; logs activity', async () => {
    const { store } = mk();
    const sup = await store.suppliers.create(supplierInput());
    expect(sup).toMatchObject({ number: 'SUP-0012', createdAt: NOW, updatedAt: NOW });
    expect(sup.id).toMatch(/^sup_[a-z0-9]{12}$/);
    const po = await store.purchaseOrders.create(poInput(sup.id));
    expect(po).toMatchObject({ number: 'PO-26-0319', status: 'DRAFT', currency: 'USD' });
    expect(po.lines[0]).toMatchObject({ partNumber: 'SYN-HP-30421-03' });
    expect(po.lines[0]!.id).toMatch(/^pol_/);
    const last = store.getSnapshot().activity.at(-1)!;
    expect(last).toMatchObject({ action: 'CREATE', entity: 'PURCHASE_ORDER', entityLabel: 'PO-26-0319', actor: 'Demo user' });
  });

  it('create ignores workflow-owned fields and rejects invalid input with field errors', async () => {
    const { store } = mk();
    const sup = await store.suppliers.create(supplierInput());
    const po = await store.purchaseOrders.create({ ...poInput(sup.id), status: 'RECEIVED', actualDeliveryDate: '2026-11-01' } as never);
    expect(po.status).toBe('DRAFT');
    expect(po.actualDeliveryDate).toBeUndefined();
    const err = await store.purchaseOrders.create(poInput(sup.id, { lines: [] })).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).fieldErrors).toHaveProperty('lines');
    await expect(store.suppliers.create(supplierInput({ name: 'test aero ltd (FICTIONAL)' }))).rejects.toBeInstanceOf(ValidationError);
  });

  it('update merges, clears undefined, logs changed fields and is a no-op without changes', async () => {
    const { store } = mk();
    const sup = await store.suppliers.create(supplierInput({ city: 'Berlin' }));
    const before = store.getSnapshot();
    expect(await store.suppliers.update(sup.id, { city: 'Berlin' })).toEqual(sup);
    expect(store.getSnapshot()).toBe(before);
    const up = await store.suppliers.update(sup.id, { city: undefined, qualityRating: 4 });
    expect(up.city).toBeUndefined();
    expect(up.qualityRating).toBe(4);
    expect(store.getSnapshot().activity.at(-1)).toMatchObject({ action: 'UPDATE', summary: 'Updated SUP-0012: city, qualityRating' });
    await expect(store.suppliers.update('nope', { city: 'x' })).rejects.toBeInstanceOf(NotFoundError);
    await expect(store.suppliers.update(sup.id, { number: 'SUP-9999' } as never)).rejects.toBeInstanceOf(ValidationError);
  });

  it('status cannot be edited directly; PO fields lock by status (V1-BR-01/04)', async () => {
    const { store } = mk();
    const sup = await store.suppliers.create(supplierInput());
    const po = await store.purchaseOrders.create(poInput(sup.id));
    await expect(store.purchaseOrders.update(po.id, { status: 'RECEIVED' } as never)).rejects.toBeInstanceOf(ValidationError);
    await store.transition('PURCHASE_ORDER', po.id, 'submit');
    const err = await store.purchaseOrders.update(po.id, { orderDate: '2026-11-01' }).catch((e: unknown) => e);
    expect((err as ValidationError).fieldErrors.orderDate).toMatch(/locked/);
    const ok = await store.purchaseOrders.update(po.id, { notes: 'ok', priority: 'CRITICAL' });
    expect(ok).toMatchObject({ notes: 'ok', priority: 'CRITICAL' });
  });

  it('shipment customs status is derived on create and while BOOKED', async () => {
    const { store } = mk();
    const input: ShipmentInput = { direction: 'OUTBOUND', mode: 'AIR_FREIGHT', reason: 'REPAIR', carrier: 'Bluewing Air Logistics BV (fictional)', origin: 'Istanbul (IST)', destination: 'Houston (IAH)', isInternational: true, isDangerousGoods: false, shipDate: '2026-12-01', expectedDeliveryDate: '2026-12-04' };
    const s = await store.shipments.create({ ...input, customsStatus: 'RELEASED' } as never);
    expect(s).toMatchObject({ status: 'BOOKED', customsStatus: 'PENDING', number: 'SH-26-0145' });
    expect((await store.shipments.update(s.id, { isInternational: false })).customsStatus).toBe('NOT_REQUIRED');
    await expect(store.shipments.update(s.id, { customsStatus: 'RELEASED' } as never)).rejects.toBeInstanceOf(ValidationError);
  });

  it('RO create inherits contracted TAT from the vendor; suspended vendor blocked (V1-BR-20)', async () => {
    const { store } = mk();
    const vendor = store.suppliers.list().find((s) => s.number === 'SUP-0004')!;
    const suspended = store.suppliers.list().find((s) => s.approvalStatus === 'SUSPENDED')!;
    const input: RepairOrderInput = { itemType: 'COMPONENT', partNumber: 'SYN-HP-30421-03', serialNumber: 'SYN-HP-5555', description: 'Hydraulic pump', vendorId: vendor.id, priority: 'ROUTINE', workscope: 'Repair per CMM', expectedCompletionDate: '2026-12-20', estimatedCost: 9000 };
    const ro = await store.repairOrders.create(input);
    expect(ro).toMatchObject({ contractedTatDays: 21, status: 'DRAFT', number: 'RO-26-0128' });
    const err = await store.repairOrders.create({ ...input, vendorId: suspended.id }).catch((e: unknown) => e);
    expect((err as ValidationError).fieldErrors).toHaveProperty('vendorId');
    const po = await store.purchaseOrders.create(poInput(vendor.id));
    await store.suppliers.update(vendor.id, { approvalStatus: 'SUSPENDED' });
    const blocked = await store.transition('PURCHASE_ORDER', po.id, 'submit').catch((e: unknown) => e);
    expect(blocked).toBeInstanceOf(TransitionError);
    expect((blocked as TransitionError).code).toBe('SUPPLIER_BLOCKED');
    expect(store.purchaseOrders.get(po.id)?.status).toBe('DRAFT');
  });

  it('remove enforces guards, logs only a label snapshot, and cascades part links', async () => {
    const { store } = mk();
    const snap = store.getSnapshot();
    const sup = snap.suppliers[0]!;
    const guard = store.suppliers.canRemove(sup.id);
    expect(guard.allowed).toBe(false);
    await expect(store.suppliers.remove(sup.id)).rejects.toBeInstanceOf(BlockedError);
    const shipped = snap.purchaseOrders.find((p) => p.status === 'SHIPPED')!;
    await expect(store.purchaseOrders.remove(shipped.id)).rejects.toBeInstanceOf(BlockedError);
    // new supplier with nothing referencing it: deletable
    const fresh = await store.suppliers.create(supplierInput({ name: 'Disposable Ltd (fictional)' }));
    await store.suppliers.remove(fresh.id);
    expect(store.suppliers.get(fresh.id)).toBeUndefined();
    const del = store.getSnapshot().activity.at(-1)!;
    expect(del).toMatchObject({ action: 'DELETE', entityLabel: 'SUP-0012' });
    expect(JSON.stringify(del)).not.toContain('Disposable');
    // part with a linked RO: link removed
    const linked = snap.repairOrders.find((r) => r.sparePartId)!;
    await store.spareParts.remove(linked.sparePartId!);
    expect(store.repairOrders.get(linked.id)?.sparePartId).toBeUndefined();
    expect(store.repairOrders.get(linked.id)?.partNumber).toBe(linked.partNumber);
    await expect(store.suppliers.remove('missing')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('draft PO can be deleted once unlinked; linked shipment blocks it', async () => {
    const { store } = mk();
    const sup = store.suppliers.list()[0]!;
    const po = await store.purchaseOrders.create(poInput(sup.id));
    const sh = await store.shipments.create({ direction: 'INBOUND', mode: 'ROAD', reason: 'PURCHASE', carrier: 'Skyline Express Cargo Ltd (fictional)', origin: 'Frankfurt (FRA)', destination: 'Istanbul (IST)', isInternational: false, isDangerousGoods: false, shipDate: '2026-12-01', expectedDeliveryDate: '2026-12-03', purchaseOrderId: po.id });
    await expect(store.purchaseOrders.remove(po.id)).rejects.toBeInstanceOf(BlockedError);
    await store.shipments.update(sh.id, { purchaseOrderId: undefined });
    await store.purchaseOrders.remove(po.id);
    expect(store.purchaseOrders.get(po.id)).toBeUndefined();
  });

  it('spare part create validates the documents rule', async () => {
    const { store } = mk();
    const input: SparePartInput = { partNumber: 'SYN-FCV-20418-02', isSerialized: true, serialNumber: 'SYN-FCV-9001', description: 'Fuel control valve', quantity: 1, unitOfMeasure: 'EA', condition: 'OH', location: 'IST-R-01-A', status: 'IN_STOCK', documents: [], unitCost: 5000 };
    const err = await store.spareParts.create(input).catch((e: unknown) => e);
    expect((err as ValidationError).fieldErrors.status).toBe('Documents missing — keep in Quarantine');
    const ok = await store.spareParts.create({ ...input, documents: [{ type: 'EASA_FORM_1', reference: 'SYN-F1-12345' }] });
    expect(ok.documents[0]!.id).toMatch(/^doc_/);
  });

  it('activity log is capped at 500, newest kept', async () => {
    const { store } = mk();
    const sup = await store.suppliers.create(supplierInput());
    for (let i = 0; i < 520; i++) await store.suppliers.update(sup.id, { notes: `n${i}` });
    const a = store.getSnapshot().activity;
    expect(a).toHaveLength(500);
    expect(a.at(-1)!.summary).toContain('notes');
  });
});

describe('transition wrapper', () => {
  it('applies events, stamps updatedAt, logs STATUS_CHANGE and returns warnings', async () => {
    const { store } = mk();
    const sup = store.suppliers.list().find((s) => s.approvalStatus === 'CONDITIONAL')!;
    const po = await store.purchaseOrders.create(poInput(sup.id));
    const res = await store.transition('PURCHASE_ORDER', po.id, 'submit');
    expect(res.entity.status).toBe('SUBMITTED');
    expect(res.warnings.join(' ')).toContain('Consumables only');
    expect(store.getSnapshot().activity.at(-1)).toMatchObject({ action: 'STATUS_CHANGE', fromStatus: 'DRAFT', toStatus: 'SUBMITTED' });
    const bad = await store.transition('PURCHASE_ORDER', po.id, 'close').catch((e: unknown) => e);
    expect(bad).toBeInstanceOf(TransitionError);
    expect((bad as TransitionError).code).toBe('INVALID_TRANSITION');
    await expect(store.transition('PURCHASE_ORDER', 'missing', 'submit')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('shipment departure carries checklist errors and records quote as UPDATE', async () => {
    const { store } = mk();
    const out = await store.shipments.create({ direction: 'OUTBOUND', mode: 'AIR_FREIGHT', reason: 'REPAIR', carrier: 'Bluewing Air Logistics BV (fictional)', origin: 'Istanbul (IST)', destination: 'Houston (IAH)', isInternational: true, isDangerousGoods: false, shipDate: '2026-12-01', expectedDeliveryDate: '2026-12-04', trackingNumber: 'abc-123' });
    const err = await store.transition('SHIPMENT', out.id, 'depart').catch((e: unknown) => e);
    expect((err as TransitionError).code).toBe('CHECKLIST_INCOMPLETE');
    expect((err as TransitionError).fieldErrors).toHaveProperty('screeningRef');
    await store.shipments.update(out.id, { exportClassification: 'N/A - test', screeningRef: 'SCR-1', invoiceRef: 'INV-1' });
    expect((await store.transition('SHIPMENT', out.id, 'depart')).entity.status).toBe('IN_TRANSIT');
    const ro = store.getSnapshot().repairOrders.find((r) => r.status === 'UNDER_EVALUATION' && !r.quoteReceivedDate)!;
    await store.transition('REPAIR_ORDER', ro.id, 'record_quote', { quotedCost: 1000 });
    expect(store.getSnapshot().activity.at(-1)).toMatchObject({ action: 'UPDATE' });
    expect(store.repairOrders.get(ro.id)?.quoteReceivedDate).toBe(TODAY);
  });
});

describe('multi-tab storage event', () => {
  it('reloads the snapshot when another tab writes', () => {
    const storage = createMemoryStorage();
    const store = createStore({ storage, today: () => TODAY, now: () => NOW, listenToStorageEvents: true });
    const other = JSON.stringify({ ...generateSeed(TODAY), suppliers: generateSeed(TODAY).suppliers.slice(0, 2), purchaseOrders: [], repairOrders: [], shipments: [], spareParts: [], activity: [] });
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEYS.db, newValue: other }));
    expect(store.getSnapshot().suppliers).toHaveLength(2);
    store.dispose();
  });
});

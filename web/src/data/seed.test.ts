import { describe, expect, it } from 'vitest';
import { generateSeed } from './seed';
import { computeAlerts } from '../domain/alerts';
import { validateActivityEntry, validateRecord } from '../domain/validation';
import { COLLECTION_NAMES, ALERT_TYPES, PO_STATUSES, RO_STATUSES, SHIPMENT_STATUSES, PART_STATUSES, SUPPLIER_APPROVAL_STATUSES, type CollectionName } from '../domain/types';
import { FORBIDDEN_WORDING } from '../domain/labels';
import { isPoOverdue, isRoDelayed, isPoUpcoming, completedOrderCount, shopTatDays, shopTatExclDelayDays, totalTatDays, poTotal, canDeleteSupplier } from '../domain/rules';

const TODAY = '2026-11-30';
const seed = generateSeed(TODAY);

describe('seed validity', () => {
  it('every record passes its validator (with uniqueness and references)', () => {
    for (const name of COLLECTION_NAMES) {
      for (const rec of seed[name]) {
        const errors = validateRecord(name as CollectionName, rec, { today: TODAY, db: seed, selfId: rec.id });
        expect({ name, id: rec.id, errors }).toEqual({ name, id: rec.id, errors: {} });
      }
    }
    for (const a of seed.activity) expect(validateActivityEntry(a)).toEqual({});
  });

  it('is deterministic for the same today and shifts with today', () => {
    expect(JSON.stringify(generateSeed(TODAY))).toBe(JSON.stringify(seed));
    expect(JSON.stringify(generateSeed('2026-12-15'))).not.toBe(JSON.stringify(seed));
  });

  it('valid for other reference dates', () => {
    const later = generateSeed('2027-02-10');
    for (const name of COLLECTION_NAMES) {
      for (const rec of later[name]) expect(validateRecord(name, rec, { today: '2027-02-10', db: later, selfId: rec.id })).toEqual({});
    }
  });

  it('has the requested counts and ids are unique', () => {
    expect(seed.suppliers).toHaveLength(11);
    expect(seed.purchaseOrders.length).toBeGreaterThanOrEqual(25);
    expect(seed.spareParts.length).toBeGreaterThanOrEqual(30);
    expect(seed.repairOrders.length).toBeGreaterThanOrEqual(15);
    expect(seed.shipments.length).toBeGreaterThanOrEqual(15);
    const ids = COLLECTION_NAMES.flatMap((n) => seed[n].map((r) => r.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('covers every enum value of PO, RO, shipment, part and supplier statuses', () => {
    const has = (vals: readonly string[], got: string[]) => vals.forEach((v) => expect(got).toContain(v));
    has(PO_STATUSES, seed.purchaseOrders.map((p) => p.status));
    has(RO_STATUSES, seed.repairOrders.map((p) => p.status));
    has(SHIPMENT_STATUSES, seed.shipments.map((p) => p.status));
    has(PART_STATUSES, seed.spareParts.map((p) => p.status));
    has(SUPPLIER_APPROVAL_STATUSES.filter((s) => s !== 'DISQUALIFIED'), seed.suppliers.map((p) => p.approvalStatus));
  });

  it('has overdue PO, delayed RO, upcoming delivery and every alert type', () => {
    expect(seed.purchaseOrders.some((p) => isPoOverdue(p, TODAY))).toBe(true);
    expect(seed.repairOrders.some((r) => isRoDelayed(r, TODAY))).toBe(true);
    expect(seed.purchaseOrders.some((p) => isPoUpcoming(p, TODAY))).toBe(true);
    const types = new Set(computeAlerts(seed, TODAY).map((a) => a.type));
    for (const t of ALERT_TYPES) expect(types.has(t)).toBe(true);
    const sev = new Set(computeAlerts(seed, TODAY).map((a) => a.severity));
    expect(sev.size).toBe(3);
  });

  it('reproduces the docs/11 scenario values (D11 calendar days)', () => {
    const ro = seed.repairOrders.find((r) => r.number === 'RO-26-0127')!;
    expect(shopTatDays(ro)).toBe(23);
    expect(shopTatExclDelayDays(ro)).toBe(18);
    expect(totalTatDays(ro)).toEqual({ days: 36, from: 'removal' });
    const po = seed.purchaseOrders.find((p) => p.number === 'PO-26-0318')!;
    expect(poTotal(po)).toBe(38350);
    expect(seed.shipments.filter((s) => ['SH-26-0101', 'SH-26-0109', 'SH-26-0144'].includes(s.number))).toHaveLength(3);
    expect(seed.suppliers.find((s) => s.name.startsWith('Bayou'))).toBeTruthy();
    expect(seed.repairOrders.find((r) => r.number === 'RO-26-0127')?.vendorId).toBe(seed.suppliers.find((s) => s.number === 'SUP-0004')?.id);
  });

  it('is synthetic only and uses neutral wording', () => {
    const text = JSON.stringify(seed).toLowerCase();
    for (const w of FORBIDDEN_WORDING) expect(text).not.toContain(w);
    expect(seed.suppliers.every((s) => s.name.endsWith('(fictional)') && /@example\.(com|org)$/.test(s.contactEmail))).toBe(true);
    expect(seed.spareParts.every((p) => p.partNumber.startsWith('SYN-'))).toBe(true);
    expect(seed.repairOrders.every((p) => p.partNumber.startsWith('SYN-'))).toBe(true);
    expect(seed.repairOrders.every((r) => seed.suppliers.find((s) => s.id === r.vendorId)?.type === 'REPAIR_STATION')).toBe(true);
    expect(seed.repairOrders.filter((r) => r.itemType === 'ENGINE').length).toBeGreaterThanOrEqual(4);
  });

  it('gives most suppliers a visible score basis and leaves some insufficient', () => {
    const counts = seed.suppliers.map((s) => completedOrderCount(seed, s.id));
    expect(counts.filter((c) => c >= 3).length).toBeGreaterThanOrEqual(4);
    expect(counts.filter((c) => c > 0 && c < 3).length).toBeGreaterThanOrEqual(1);
  });

  it('keeps carriers tied to logistics suppliers (delete guard sees shipments)', () => {
    const bluewing = seed.suppliers.find((s) => s.name.startsWith('Bluewing'))!;
    expect(canDeleteSupplier(bluewing, seed).allowed).toBe(false);
  });

  it('activity log is within the cap and sorted', () => {
    expect(seed.activity.length).toBeLessThanOrEqual(500);
    const sorted = [...seed.activity].sort((a, b) => a.at.localeCompare(b.at));
    expect(seed.activity.map((a) => a.id)).toEqual(sorted.map((a) => a.id));
  });
});

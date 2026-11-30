import { describe, expect, it } from 'vitest';
import { generateSeed } from '../data/seed';
import { po, ro, shipment, supplier, TODAY } from '../domain/fixtures.test-util';
import {
  allSupplierPerformance,
  averageRepairTat,
  averageRepairTatByItemType,
  dashboardKpis,
  gradeFor,
  monthlySpend,
  openRepairOrders,
  overdueDeliveries,
  procurementSpend,
  roStatusDistribution,
  supplierOnTimeDelivery,
  supplierPerformance,
  totalPurchaseOrders,
  type KpiData,
} from './kpi';
import { repairTatDays, shopTatDays, shopTatExclDelayDays, totalTatDays } from '../domain/rules';

const empty: KpiData = { suppliers: [], purchaseOrders: [], repairOrders: [], shipments: [] };
const line = (q: number, p: number) => [{ id: 'l', partNumber: 'SYN-A', description: 'x', quantity: q, unitPrice: p, condition: 'NE' as const }];
const delivered = (id: string, actual: string, over = {}) =>
  po({ id, status: 'RECEIVED', originalPromisedDate: '2026-10-10', promisedDeliveryDate: '2026-10-10', actualDeliveryDate: actual, ...over });

describe('empty data', () => {
  it('returns zeros and nulls', () => {
    const k = dashboardKpis(empty, TODAY);
    expect(k.totalPos.total).toBe(0);
    expect(k.openRos).toBe(0);
    expect(k.overdue).toEqual({ total: 0, pos: 0, shipments: 0 });
    expect(k.spend).toBe(0);
    expect(k.tat.averageDays).toBeNull();
    expect(k.otd.percent).toBeNull();
    expect(roStatusDistribution(empty)).toEqual([]);
    expect(monthlySpend(empty, TODAY)).toHaveLength(12);
  });
});

describe('counts', () => {
  it('total POs counts all, sub-count excludes cancelled', () => {
    const db = { purchaseOrders: [po({ id: '1' }), po({ id: '2', status: 'CANCELLED' }), po({ id: '3', status: 'SHIPPED' })] };
    expect(totalPurchaseOrders(db)).toEqual({ total: 3, excludingCancelled: 2 });
  });
  it('open ROs: sent to vendor through Completed; Draft excluded', () => {
    const statuses = ['DRAFT', 'IN_REPAIR', 'COMPLETED', 'RETURNED', 'RETURNED_AS_IS', 'BER', 'SCRAPPED', 'CANCELLED'] as const;
    expect(openRepairOrders({ repairOrders: statuses.map((s, i) => ro({ id: `r${i}`, status: s })) })).toBe(2);
  });
});

describe('overdue deliveries (D10)', () => {
  const late = { promisedDeliveryDate: '2026-11-29' };
  it('counts overdue POs, boundary: due today is not overdue', () => {
    const pos = [po({ id: 'a', status: 'SUBMITTED', ...late }), po({ id: 'b', status: 'SHIPPED', promisedDeliveryDate: TODAY }), po({ id: 'c', status: 'RECEIVED', ...late }), po({ id: 'd', status: 'CANCELLED', ...late }), po({ id: 'e', status: 'DRAFT', ...late })];
    expect(overdueDeliveries({ purchaseOrders: pos, shipments: [] }, TODAY)).toEqual({ total: 1, pos: 1, shipments: 0 });
  });
  it('shipment linked to an overdue PO is not double counted; unlinked and delivered handled', () => {
    const pos = [po({ id: 'a', status: 'SUBMITTED', ...late }), po({ id: 'ok', status: 'SHIPPED', promisedDeliveryDate: '2026-12-20' })];
    const sh = [
      shipment({ id: 's1', status: 'IN_TRANSIT', expectedDeliveryDate: '2026-11-25', purchaseOrderId: 'a' }),
      shipment({ id: 's2', status: 'IN_TRANSIT', expectedDeliveryDate: '2026-11-25', purchaseOrderId: 'ok' }),
      shipment({ id: 's3', status: 'AT_CUSTOMS', expectedDeliveryDate: '2026-11-25' }),
      shipment({ id: 's4', status: 'DELIVERED', expectedDeliveryDate: '2026-11-25' }),
      shipment({ id: 's5', status: 'CANCELLED', expectedDeliveryDate: '2026-11-25' }),
    ];
    expect(overdueDeliveries({ purchaseOrders: pos, shipments: sh }, TODAY)).toEqual({ total: 3, pos: 1, shipments: 2 });
  });
});

describe('procurement spend (D3)', () => {
  it('sums lines + shipping for SUBMITTED..CLOSED, excludes draft/cancelled', () => {
    const mk = (id: string, status: 'DRAFT' | 'SUBMITTED' | 'CLOSED' | 'CANCELLED', orderDate: string) =>
      po({ id, status, orderDate, lines: line(2, 100), shippingCost: 25 });
    const db = { purchaseOrders: [mk('1', 'SUBMITTED', '2026-11-05'), mk('2', 'CLOSED', '2026-09-15'), mk('3', 'DRAFT', '2026-11-06'), mk('4', 'CANCELLED', '2026-11-07'), mk('5', 'CLOSED', '2025-10-31')] };
    expect(procurementSpend(db)).toBe(675);
    const series = monthlySpend(db, TODAY);
    expect(series[0]?.month).toBe('2025-12');
    expect(series[11]).toEqual({ month: '2026-11', spend: 225 });
    expect(series.find((m) => m.month === '2026-09')?.spend).toBe(225);
    expect(series.find((m) => m.month === '2026-10')?.spend).toBe(0);
    expect(series.reduce((a, m) => a + m.spend, 0)).toBe(450); // 2025-10 is outside the 12-month window
  });
  it('year boundary window', () => {
    expect(monthlySpend(empty, '2026-02-10')[0]?.month).toBe('2025-03');
  });
});

describe('repair TAT (D6, D11)', () => {
  const r = (id: string, sent: string, back: string, extra = {}) => ro({ id, status: 'RETURNED', sentDate: sent, returnedDate: back, ...extra });
  it('averages RETURNED ROs sent->returned to 1 decimal, ignores others', () => {
    const db = { repairOrders: [r('1', '2026-03-01', '2026-03-11'), r('2', '2026-03-01', '2026-03-16', { itemType: 'ENGINE' }), r('3', '2026-03-01', '2026-03-12'), ro({ id: '4', status: 'COMPLETED', sentDate: '2026-03-01', returnedDate: '2026-04-01' }), ro({ id: '5', status: 'RETURNED', sentDate: '2026-03-01' })] };
    expect(averageRepairTat(db)).toEqual({ averageDays: 12, count: 3 });
    const by = averageRepairTatByItemType(db);
    expect(by.ENGINE).toEqual({ averageDays: 15, count: 1 });
    expect(by.COMPONENT).toEqual({ averageDays: 10.5, count: 2 });
  });
  it('rounds to 1 decimal and handles none', () => {
    const db = { repairOrders: [r('1', '2026-03-01', '2026-03-02'), r('2', '2026-03-01', '2026-03-02'), r('3', '2026-03-01', '2026-03-04')] };
    expect(averageRepairTat(db).averageDays).toBe(1.7);
    expect(averageRepairTat({ repairOrders: [] }).averageDays).toBeNull();
  });
});

describe('on-time delivery', () => {
  it('tolerance boundaries: routine +2 on time, +3 late; AOG +0 on time, +1 late', () => {
    const pos = [
      delivered('r2', '2026-10-12'),
      delivered('r3', '2026-10-13'),
      delivered('a0', '2026-10-10', { priority: 'AOG' }),
      delivered('a1', '2026-10-11', { priority: 'AOG' }),
      po({ id: 'open', status: 'SHIPPED' }),
      po({ id: 'canc', status: 'CANCELLED' }),
      po({ id: 'dr', status: 'DRAFT' }),
    ];
    const r = supplierOnTimeDelivery({ suppliers: [supplier()], purchaseOrders: pos });
    expect(r.overall).toEqual({ percent: 50, onTime: 2, delivered: 4 });
    expect(r.bySupplier[0]?.percent).toBe(50);
  });
  it('uses originalPromisedDate, not a revised promise', () => {
    const p = delivered('x', '2026-10-20', { promisedDeliveryDate: '2026-10-20' });
    expect(supplierOnTimeDelivery({ suppliers: [supplier()], purchaseOrders: [p] }).overall.percent).toBe(0);
  });
  it('supplier with no deliveries is null', () => {
    expect(supplierOnTimeDelivery({ suppliers: [supplier()], purchaseOrders: [] }).bySupplier[0]?.percent).toBeNull();
  });
});

describe('supplier performance (D5, F9)', () => {
  const s = supplier({ id: 'sup_1', contractedTatDays: 20, qualityRating: 5 });
  const goodPos = (n: number, onTime: number) =>
    Array.from({ length: n }, (_, i) => delivered(`p${i}`, i < onTime ? '2026-10-10' : '2026-10-20'));
  it('grade bands', () => {
    expect([gradeFor(90), gradeFor(89.9), gradeFor(75), gradeFor(60), gradeFor(59.9)]).toEqual(['A', 'B', 'B', 'C', 'D']);
  });
  it('re-normalises over available components (OTD 80 + quality 5 -> 88.6, B)', () => {
    const p = supplierPerformance({ ...empty, suppliers: [s], purchaseOrders: goodPos(5, 4) }, s);
    expect(p.otd.percent).toBe(80);
    expect(p.tatScore).toBeNull();
    expect(p.score).toBe(88.6);
    expect(p.grade).toBe('B');
  });
  it('all three components: OTD 100, TAT 20/25 = 80, quality 3 -> 50', () => {
    const s3 = supplier({ id: 'sup_1', contractedTatDays: 20, qualityRating: 3 });
    const ros = [ro({ id: 'r1', vendorId: 'sup_1', status: 'RETURNED', vendorReceivedDate: '2026-03-01', completedDate: '2026-03-26' })];
    const p = supplierPerformance({ ...empty, suppliers: [s3], purchaseOrders: goodPos(2, 2), repairOrders: ros }, s3);
    expect(p.avgShopTatDays).toBe(25);
    expect(p.tatVarianceDays).toBe(5);
    expect(p.tatScore).toBe(80);
    expect(p.score).toBe(79); // (100*40 + 80*30 + 50*30)/100
  });
  it('TAT score capped at 100 when faster than contract', () => {
    const ros = [ro({ id: 'r1', vendorId: 'sup_1', status: 'COMPLETED', vendorReceivedDate: '2026-03-01', completedDate: '2026-03-06' })];
    const p = supplierPerformance({ ...empty, suppliers: [s], purchaseOrders: goodPos(2, 2), repairOrders: ros }, s);
    expect(p.tatScore).toBe(100);
  });
  it('Insufficient data below 3 completed orders, components still shown', () => {
    const p = supplierPerformance({ ...empty, suppliers: [s], purchaseOrders: goodPos(2, 2) }, s);
    expect(p.insufficientData).toBe(true);
    expect(p.score).toBeNull();
    expect(p.grade).toBeNull();
    expect(p.otd.percent).toBe(100);
    expect(p.insufficientReason).toMatch(/3 completed orders/);
  });
  it('Insufficient data with only one component even if 3 orders', () => {
    const s1 = supplier({ id: 'sup_1' });
    const p = supplierPerformance({ ...empty, suppliers: [s1], purchaseOrders: goodPos(3, 3) }, s1);
    expect(p.insufficientData).toBe(true);
    expect(p.insufficientReason).toMatch(/2 score components/);
  });
  it('cancelled/draft POs do not count as completed', () => {
    const db = { ...empty, suppliers: [s], purchaseOrders: [...goodPos(2, 2), po({ id: 'c', status: 'CANCELLED' }), po({ id: 'd' })] };
    expect(supplierPerformance(db, s).completedOrders).toBe(2);
  });
});

describe('roStatusDistribution', () => {
  it('counts per status in lifecycle order, omits zeros', () => {
    const d = roStatusDistribution({ repairOrders: [ro({ id: '1', status: 'IN_REPAIR' }), ro({ id: '2', status: 'DRAFT' }), ro({ id: '3', status: 'IN_REPAIR' })] });
    expect(d).toEqual([{ status: 'DRAFT', count: 1 }, { status: 'IN_REPAIR', count: 2 }]);
  });
});

describe('docs/11 scenario on the seed (D11)', () => {
  const db = generateSeed(TODAY);
  const scn = db.repairOrders.find((r) => r.number === 'RO-26-0127')!;
  it('shop TAT 23 d, excl. customer delay 18 d, total 36 d, sent->returned 33 d', () => {
    expect(shopTatDays(scn)).toBe(23);
    expect(shopTatExclDelayDays(scn)).toBe(18);
    expect(totalTatDays(scn)).toEqual({ days: 36, from: 'removal' });
    expect(repairTatDays(scn)).toBe(33);
  });
  it('vendor SUP-0004 performance includes the scenario RO in its TAT', () => {
    const vendor = db.suppliers.find((x) => x.id === scn.vendorId)!;
    const perf = supplierPerformance(db, vendor);
    expect(perf.contractedTatDays).toBe(vendor.contractedTatDays ?? null);
    expect(perf.avgShopTatDays).not.toBeNull();
  });
  it('seed KPI values are self-consistent and stable', () => {
    const k = dashboardKpis(db, TODAY);
    expect(k.totalPos.total).toBe(db.purchaseOrders.length);
    expect(k.spend).toBe(procurementSpend(db));
    expect(allSupplierPerformance(db)).toHaveLength(db.suppliers.length);
    expect(k.tat.averageDays).not.toBeNull();
    expect(k.otd.percent).toBeGreaterThanOrEqual(0);
    expect(k.otd.percent).toBeLessThanOrEqual(100);
  });
});

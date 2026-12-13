/** Schema v2 KPI semantics (data-model s11.5, ADR-0011 D8): USD-normalised spend, excluded counts, RO USD figures. */
import { describe, expect, it } from 'vitest';
import { generateSeed } from '../data/seed';
import { po, ro, TODAY } from '../domain/fixtures.test-util';
import { poTotal } from '../domain/rules';
import type { FxSnapshot, PurchaseOrder } from '../domain/types';
import { SPEND_DEFINITION, dashboardKpis, monthlySpend, poTotalUsd, procurementSpend, procurementSpendSummary, roCommittedUsd, roCostUsd } from './kpi';

const snap = (currency: 'EUR' | 'GBP', amount: number, rate: number): FxSnapshot => ({
  baseCurrency: 'USD',
  quoteCurrency: currency,
  amountOriginal: amount,
  amountBase: Math.round(amount * rate * 100) / 100,
  fxRate: rate,
  fxRateDate: '2026-11-20',
  fxSource: 'MANUAL',
  fxRetrievedAt: '2026-11-20T09:00:00.000Z',
  manualReason: 'Test rate',
});
const eur = (over: Partial<PurchaseOrder> = {}) => po({ currency: 'EUR', status: 'SUBMITTED', ...over }); // total 251.00 EUR (2 x 100.50 + 50)

describe('poTotalUsd', () => {
  it('USD at face value, snapshot amountBase for other currencies, null without a stored rate', () => {
    expect(poTotalUsd(po())).toBe(251);
    expect(poTotalUsd(eur({ fx: snap('EUR', 251, 1.1) }))).toBe(276.1);
    expect(poTotalUsd(eur())).toBeNull();
    expect(poTotalUsd(eur({ currency: 'GBP' }))).toBeNull(); // never 1:1
  });

  it('uses the stored snapshot, not the current record amount (history is not re-converted)', () => {
    expect(poTotalUsd(eur({ fx: snap('EUR', 100, 2), lines: [{ id: 'l', partNumber: 'SYN-HP-30421-03', description: 'x', quantity: 9, unitPrice: 9, condition: 'OH' }] }))).toBe(200);
  });
});

describe('spend excludes and counts POs without a stored rate', () => {
  const db = {
    purchaseOrders: [
      po({ id: 'a', status: 'RECEIVED', orderDate: '2026-11-05' }), // 251
      eur({ id: 'b', orderDate: '2026-11-07', fx: snap('EUR', 251, 1.1) }), // 276.10
      eur({ id: 'c', orderDate: '2026-11-08' }), // no rate: excluded
      eur({ id: 'd', status: 'DRAFT' }), // draft: not a spend status, not counted as excluded
      eur({ id: 'e', status: 'CANCELLED', fx: snap('EUR', 251, 1.1) }), // cancelled keeps fx but is out of spend
    ],
  };
  it('sums only USD-known POs over the spend statuses and reports the excluded count', () => {
    expect(procurementSpendSummary(db)).toEqual({ spend: 527.1, excludedCount: 1 });
    expect(procurementSpend(db)).toBe(527.1);
  });
  it('monthly spend uses the same USD values and skips the excluded PO', () => {
    const series = monthlySpend(db, TODAY);
    expect(series[11]).toEqual({ month: '2026-11', spend: 527.1 });
    expect(series.reduce((a, m) => a + m.spend, 0)).toBe(527.1);
  });
  it('dashboardKpis exposes the excluded count', () => {
    const k = dashboardKpis({ suppliers: [], purchaseOrders: db.purchaseOrders, repairOrders: [], shipments: [] }, TODAY);
    expect(k.spend).toBe(527.1);
    expect(k.spendExcludedCount).toBe(1);
  });
  it('the definition states USD, the rate fixed at submit and the exclusion', () => {
    expect(SPEND_DEFINITION).toContain('USD');
    expect(SPEND_DEFINITION).toContain('rate fixed at submit');
    expect(SPEND_DEFINITION).toContain('excluded and counted');
    expect(SPEND_DEFINITION).toContain('sum(poTotalUsd)');
  });
});

describe('RO USD figures', () => {
  it('roCostUsd: face value for USD, 0 for a zero final cost, finalFx.amountBase, else null; never uses quoted', () => {
    expect(roCostUsd(ro({ finalCost: 1200 }))).toBe(1200);
    expect(roCostUsd(ro({ currency: 'GBP', finalCost: 0 }))).toBe(0);
    expect(roCostUsd(ro({ currency: 'GBP', finalCost: 1000, finalFx: snap('GBP', 1000, 1.25) }))).toBe(1250);
    expect(roCostUsd(ro({ currency: 'GBP', finalCost: 1000, quotedCost: 900, quotedFx: snap('GBP', 900, 1.25) }))).toBeNull();
    expect(roCostUsd(ro({ currency: 'GBP' }))).toBeNull();
  });
  it('roCommittedUsd: approved and not yet complete; quotedFx.amountBase; after complete use roCostUsd', () => {
    expect(roCommittedUsd(ro({ quotedCost: 800 }))).toBe(800);
    expect(roCommittedUsd(ro({ currency: 'GBP', quotedCost: 900, quotedFx: snap('GBP', 900, 1.25) }))).toBe(1125);
    expect(roCommittedUsd(ro({ currency: 'GBP', quotedCost: 900 }))).toBeNull();
    expect(roCommittedUsd(ro({ quotedCost: 800, finalCost: 700 }))).toBeNull();
    expect(roCommittedUsd(ro())).toBeNull();
  });
});

describe('docs/11 scenario spend is unchanged on the v2 seed', () => {
  const seed = generateSeed(TODAY);
  it('PO-26-0318 is 38,350.00 USD; USD seed POs keep their face value', () => {
    const scn = seed.purchaseOrders.find((p) => p.number === 'PO-26-0318')!;
    expect(poTotalUsd(scn)).toBe(38350);
    for (const p of seed.purchaseOrders.filter((x) => x.currency === 'USD')) expect(poTotalUsd(p)).toBe(poTotal(p));
  });
  it('the only difference from the USD-only spend is the EUR seed PO at its manual snapshot, and nothing is excluded', () => {
    const usdOnly = Math.round(
      seed.purchaseOrders
        .filter((p) => p.currency === 'USD' && ['SUBMITTED', 'ACKNOWLEDGED', 'SHIPPED', 'RECEIVED', 'CLOSED'].includes(p.status))
        .reduce((s, p) => s + poTotal(p), 0) * 100,
    ) / 100;
    const eurPo = seed.purchaseOrders.find((p) => p.currency === 'EUR')!;
    const summary = procurementSpendSummary(seed);
    expect(summary.excludedCount).toBe(0);
    expect(summary.spend).toBe(Math.round((usdOnly + eurPo.fx!.amountBase) * 100) / 100);
  });
});

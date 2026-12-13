/** Schema v2 (WP2.2): FX snapshot validation, commitment-point guards, locks and PO replacement (data-model s11.9 items 3, 5, 6, 7, 9). */
import { describe, expect, it } from 'vitest';
import { NOW, TODAY, po, ro, supplier } from './fixtures.test-util';
import { applyTransition, availableActions, editableFields, lockedUpdateFields } from './workflows';
import { quoteExceedsEstimate, canDeletePo, poTotal } from './rules';
import { convertToBase } from './money';
import { validatePurchaseOrder, validateRepairOrder, validateShipment, validateFxSnapshot, normalizeRecord, normalizeSettings, KNOWN_KEYS } from './validation';
import { shipment } from './fixtures.test-util';
import type { FxSnapshot, PurchaseOrder, RepairOrder } from './types';

const ctx = { today: TODAY, db: { suppliers: [supplier()] } };
const ECB = (over: Record<string, unknown> = {}) => ({ fxRate: 1.08, fxSource: 'FRANKFURTER_V2_ECB', fxRateDate: '2026-11-30', fxRetrievedAt: '2026-11-30T08:00:00.000Z', ...over });
const MANUAL = (over: Record<string, unknown> = {}) => ({ fxRate: 1.1, fxSource: 'MANUAL', manualReason: 'Rate agreed on the supplier quote', ...over });
const eurPo = (over: Partial<PurchaseOrder> = {}) => po({ currency: 'EUR', ...over });
const gbpRo = (over: Partial<RepairOrder> = {}) => ro({ currency: 'GBP', ...over });
const tx = <T extends PurchaseOrder | RepairOrder>(kind: 'PURCHASE_ORDER' | 'REPAIR_ORDER', e: T, event: string, payload = {}) =>
  applyTransition(kind, e, event, payload, TODAY, { now: NOW });
const ok = <T,>(r: { ok: boolean } & Record<string, unknown>): T => {
  expect(r.ok).toBe(true);
  return r.entity as T;
};

const DATES = { sentDate: '2026-11-10', vendorReceivedDate: '2026-11-15' };
const evalRo = (over: Partial<RepairOrder> = {}) => gbpRo({ status: 'UNDER_EVALUATION', ...DATES, ...over });
const quotedRo = (over: Partial<RepairOrder> = {}) => evalRo({ quoteReceivedDate: '2026-11-25', quotedCost: 9000, ...over });
const repairRo = (over: Partial<RepairOrder> = {}) => quotedRo({ status: 'IN_REPAIR', quoteApprovedDate: '2026-11-26', ...over });
// a valid submitted EUR PO and approved GBP RO, produced by the real transitions
const submitted = () => ok<PurchaseOrder>(tx('PURCHASE_ORDER', eurPo(), 'submit', { fx: ECB() }));
const approvedRo = () => ok<RepairOrder>(tx('REPAIR_ORDER', quotedRo(), 'approve_quote', { fx: ECB() }));

describe('FxSnapshot validation table (data-model s11.1, s11.2)', () => {
  const snap = (): FxSnapshot => submitted().fx!;
  const errors = (over: Record<string, unknown>) => validatePurchaseOrder({ ...submitted(), fx: { ...snap(), ...over } }, ctx);

  it('a snapshot written by the transition validates (base amount = round2(original x rate))', () => {
    const s = submitted();
    expect(validatePurchaseOrder(s, ctx)).toEqual({});
    expect(s.fx).toMatchObject({ baseCurrency: 'USD', quoteCurrency: 'EUR', amountOriginal: poTotal(s), amountBase: convertToBase(poTotal(s), 1.08), fxRate: 1.08, fxSource: 'FRANKFURTER_V2_ECB' });
  });

  it.each([
    ['bad quote currency', { quoteCurrency: 'JPY' }, 'fx.quoteCurrency'],
    ['USD quote currency', { quoteCurrency: 'USD' }, 'fx.quoteCurrency'],
    ['quote currency differs from the PO currency', { quoteCurrency: 'GBP' }, 'fx.quoteCurrency'],
    ['base currency not USD', { baseCurrency: 'EUR' }, 'fx.baseCurrency'],
    ['rate 0', { fxRate: 0 }, 'fx.fxRate'],
    ['rate NaN', { fxRate: Number.NaN }, 'fx.fxRate'],
    ['rate 1e7', { fxRate: 1e7 }, 'fx.fxRate'],
    ['rate as text', { fxRate: '1.08' }, 'fx.fxRate'],
    ['amountBase not round2(original x rate)', { amountBase: 1 }, 'fx.amountBase'],
    ['amountOriginal differs from the PO total', { amountOriginal: 1 }, 'fx.amountOriginal'],
    ['amountOriginal with 3 decimals', { amountOriginal: 1.234 }, 'fx.amountOriginal'],
    ['unknown source', { fxSource: 'BANK' }, 'fx.fxSource'],
    ['rate date not a real date', { fxRateDate: '2026-13-01' }, 'fx.fxRateDate'],
    ['rate date more than a day after retrieval', { fxRateDate: '2026-12-05' }, 'fx.fxRateDate'],
    ['retrieval time not ISO', { fxRetrievedAt: 'now' }, 'fx.fxRetrievedAt'],
    ['manual reason on an ECB snapshot', { manualReason: 'because' }, 'fx.manualReason'],
  ])('rejects: %s', (_n, over, field) => {
    expect(errors(over)).toHaveProperty([field]);
  });

  it('MANUAL needs a reason of 1-200 characters, dated on the entry day', () => {
    const base = { fxSource: 'MANUAL', fxRateDate: '2026-11-30', fxRetrievedAt: NOW };
    expect(errors({ ...base, manualReason: 'Synthetic rate' })).toEqual({});
    expect(errors({ ...base })).toHaveProperty(['fx.manualReason']);
    expect(errors({ ...base, manualReason: '' })).toHaveProperty(['fx.manualReason']);
    expect(errors({ ...base, manualReason: 'x'.repeat(200) })).toEqual({});
    expect(errors({ ...base, manualReason: 'x'.repeat(201) })).toHaveProperty(['fx.manualReason']);
    expect(errors({ ...base, manualReason: 'bidi\u202E' })).toHaveProperty(['fx.manualReason']);
    expect(errors({ ...base, manualReason: 'Synthetic rate', fxRateDate: '2026-11-29' })).toHaveProperty(['fx.fxRateDate']);
  });

  it('unknown or prototype keys inside a snapshot invalidate the record', () => {
    expect(errors({ extra: 1 })).toHaveProperty(['fx']);
    expect(errors({ constructor: { x: 1 } })).toHaveProperty(['fx']);
    const proto = JSON.parse(`{"__proto__":{"x":1},${JSON.stringify(snap()).slice(1)}`);
    expect(Object.keys(proto)).toContain('__proto__');
    expect(validatePurchaseOrder({ ...submitted(), fx: proto }, ctx)).toHaveProperty(['fx']);
  });

  it('non-object snapshots are rejected', () => {
    for (const bad of ['x', 5, [], [snap()]]) expect(validatePurchaseOrder({ ...submitted(), fx: bad }, ctx)).toHaveProperty(['fx']);
  });

  it('placement: not in DRAFT, not on a USD PO; rate age is never checked on load', () => {
    expect(validatePurchaseOrder({ ...eurPo(), fx: snap() }, ctx)).toHaveProperty(['fx']);
    expect(validatePurchaseOrder({ ...submitted(), currency: 'USD', fx: { ...snap(), quoteCurrency: 'USD' } }, ctx)).toHaveProperty(['fx']);
    const old = { ...snap(), fxRateDate: '2020-01-01', fxRetrievedAt: '2020-01-01T08:00:00.000Z' };
    expect(validatePurchaseOrder({ ...submitted(), fx: old }, ctx)).toEqual({});
  });

  it('load does not require fx on a committed non-USD PO (the record is kept, spend excludes it)', () => {
    const { fx: _fx, ...rest } = submitted();
    void _fx;
    expect(validatePurchaseOrder(rest, ctx)).toEqual({});
  });

  it('RO snapshots: quotedFx needs an approval date, finalFx needs a final cost, owner currency and source amount must match', () => {
    const r = approvedRo();
    expect(validateRepairOrder(r, { today: TODAY })).toEqual({});
    expect(r.quotedFx).toMatchObject({ quoteCurrency: 'GBP', amountOriginal: 9000 });
    const { quoteApprovedDate: _d, ...noApproval } = r;
    void _d;
    expect(validateRepairOrder(noApproval, { today: TODAY })).toHaveProperty(['quotedFx']);
    expect(validateRepairOrder({ ...r, finalFx: r.quotedFx }, { today: TODAY })).toHaveProperty(['finalFx']);
    expect(validateRepairOrder({ ...r, quotedFx: { ...r.quotedFx!, amountOriginal: 1 } }, { today: TODAY })).toHaveProperty(['quotedFx.amountOriginal']);
    expect(validateRepairOrder({ ...r, currency: 'EUR' }, { today: TODAY })).toHaveProperty(['quotedFx.quoteCurrency']);
    expect(validateRepairOrder({ ...r, currency: 'USD' }, { today: TODAY })).toHaveProperty(['quotedFx']);
    const withFinal = { ...r, status: 'COMPLETED' as const, finalCost: 9000, completedDate: '2026-11-29', outcome: 'REPAIRED' as const, finalFx: { ...r.quotedFx!, amountOriginal: 9000 } };
    expect(validateRepairOrder(withFinal, { today: TODAY })).toEqual({});
    const { finalCost: _f, ...noFinal } = withFinal;
    void _f;
    expect(validateRepairOrder(noFinal, { today: TODAY })).toHaveProperty(['finalFx']);
  });

  it('validateFxSnapshot is usable directly', () => {
    expect(validateFxSnapshot(submitted().fx, 'EUR', poTotal(submitted()), 'fx')).toEqual({});
    expect(validateFxSnapshot(null, 'EUR', 1, 'fx')).toHaveProperty(['fx']);
  });
});

describe('currency allowlist (no coercion) on PO, RO and shipment', () => {
  it('rejects codes outside the list and lower-case codes; accepts every listed code', () => {
    for (const c of ['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'SGD', 'TRY']) {
      expect(validatePurchaseOrder(po({ currency: c as never }), ctx)).not.toHaveProperty('currency');
      expect(validateRepairOrder(ro({ currency: c as never }), { today: TODAY })).not.toHaveProperty('currency');
    }
    for (const c of ['JPY', 'usd', 'US', '']) {
      expect(validatePurchaseOrder(po({ currency: c as never }), ctx)).toHaveProperty('currency');
      expect(validateRepairOrder(ro({ currency: c as never }), { today: TODAY })).toHaveProperty('currency');
    }
    expect(validateRepairOrder({ ...ro(), currency: undefined }, { today: TODAY })).toHaveProperty('currency');
  });

  it('shipment: declared value needs a currency; countries are ISO-2; currency alone is allowed', () => {
    const base = { today: TODAY };
    expect(validateShipment(shipment({ declaredValue: 100 }), base)).toHaveProperty('declaredValueCurrency');
    expect(validateShipment(shipment({ declaredValue: 100, declaredValueCurrency: 'EUR' }), base)).toEqual({});
    expect(validateShipment(shipment({ declaredValueCurrency: 'EUR' }), base)).toEqual({});
    expect(validateShipment(shipment({ declaredValue: 100, declaredValueCurrency: 'JPY' as never }), base)).toHaveProperty('declaredValueCurrency');
    expect(validateShipment(shipment({ originCountry: 'DE', destinationCountry: 'DE' }), base)).toEqual({}); // domestic is fine
    expect(validateShipment(shipment({ originCountry: 'de' }), base)).toHaveProperty('originCountry');
    expect(validateShipment(shipment({ destinationCountry: 'DEU' }), base)).toHaveProperty('destinationCountry');
  });
});

describe('KNOWN_KEYS and settings', () => {
  it('normalizeRecord keeps every new key', () => {
    const s = submitted();
    expect(normalizeRecord('purchaseOrders', { ...s, replacesPoId: 'po_0' })).toMatchObject({ currency: 'EUR', fx: s.fx, replacesPoId: 'po_0' });
    const r = approvedRo();
    expect(normalizeRecord('repairOrders', { ...r, finalFx: r.quotedFx })).toMatchObject({ currency: 'GBP', quotedFx: r.quotedFx, finalFx: r.quotedFx });
    expect(normalizeRecord('shipments', shipment({ declaredValue: 5, declaredValueCurrency: 'CHF', originCountry: 'DE', destinationCountry: 'TR' }))).toMatchObject({ declaredValueCurrency: 'CHF', originCountry: 'DE', destinationCountry: 'TR' });
    for (const k of ['fx', 'replacesPoId']) expect(KNOWN_KEYS.purchaseOrders).toContain(k);
    for (const k of ['currency', 'quotedFx', 'finalFx']) expect(KNOWN_KEYS.repairOrders).toContain(k);
    for (const k of ['declaredValueCurrency', 'originCountry', 'destinationCountry']) expect(KNOWN_KEYS.shipments).toContain(k);
  });

  it('does not round nested snapshot amounts or the rate', () => {
    const s = submitted();
    const n = normalizeRecord('purchaseOrders', { ...s, fx: { ...s.fx, fxRate: 1.0856123456789 } }) as { fx: FxSnapshot };
    expect(n.fx.fxRate).toBe(1.0856123456789);
  });

  it('settings: missing or non-object -> {}; unknown keys dropped; invalid homeCountry removed and counted', () => {
    expect(normalizeSettings(undefined)).toEqual({ settings: {}, dropped: 0 });
    expect(normalizeSettings(null)).toEqual({ settings: {}, dropped: 0 });
    expect(normalizeSettings([1])).toEqual({ settings: {}, dropped: 0 });
    expect(normalizeSettings('x')).toEqual({ settings: {}, dropped: 0 });
    expect(normalizeSettings({ homeCountry: 'TR', theme: 'dark' })).toEqual({ settings: { homeCountry: 'TR' }, dropped: 0 });
    expect(normalizeSettings({ homeCountry: 'tr' })).toEqual({ settings: {}, dropped: 1 });
    expect(normalizeSettings({ homeCountry: 5 })).toEqual({ settings: {}, dropped: 1 });
    expect(normalizeSettings(JSON.parse('{"__proto__":{"homeCountry":"DE"}}'))).toEqual({ settings: {}, dropped: 0 });
  });
});

describe('commitment guards (data-model s11.3)', () => {
  const code = (r: ReturnType<typeof tx>) => (r.ok ? 'ok' : `${r.error.code}/${r.error.reasonCode ?? '-'}`);

  it.each([
    ['PO submit', () => tx('PURCHASE_ORDER', eurPo(), 'submit', { fx: ECB({ fxRateDate: '2026-11-30' }) }), () => tx('PURCHASE_ORDER', eurPo(), 'submit', { fx: ECB({ fxRateDate: '2026-11-25' }) }), () => tx('PURCHASE_ORDER', eurPo(), 'submit', { fx: ECB({ fxRateDate: '2026-11-24' }) })],
    [
      'RO approve_quote',
      () => tx('REPAIR_ORDER', quotedRo({ quotedCost: 900 }), 'approve_quote', { fx: ECB({ fxRateDate: '2026-11-30' }) }),
      () => tx('REPAIR_ORDER', quotedRo({ quotedCost: 900 }), 'approve_quote', { fx: ECB({ fxRateDate: '2026-11-25' }) }),
      () => tx('REPAIR_ORDER', quotedRo({ quotedCost: 900 }), 'approve_quote', { fx: ECB({ fxRateDate: '2026-11-24' }) }),
    ],
    [
      'RO complete',
      () => tx('REPAIR_ORDER', repairRo({ quotedCost: 900 }), 'complete', { outcome: 'REPAIRED', finalCost: 900, fx: ECB({ fxRateDate: '2026-11-30' }) }),
      () => tx('REPAIR_ORDER', repairRo({ quotedCost: 900 }), 'complete', { outcome: 'REPAIRED', finalCost: 900, fx: ECB({ fxRateDate: '2026-11-25' }) }),
      () => tx('REPAIR_ORDER', repairRo({ quotedCost: 900 }), 'complete', { outcome: 'REPAIRED', finalCost: 900, fx: ECB({ fxRateDate: '2026-11-24' }) }),
    ],
  ])('%s: ECB rate age 0 and 5 allowed, 6 blocked', (_n, age0, age5, age6) => {
    expect(code(age0())).toBe('ok');
    expect(code(age5())).toBe('ok');
    expect(code(age6())).toBe('GUARD_FAILED/FX_RATE_STALE');
  });

  it('a stale cache past its 6 h TTL is usable while the rate date is within 5 days', () => {
    const r = tx('PURCHASE_ORDER', eurPo(), 'submit', { fx: ECB({ fxRateDate: '2026-11-27', fxRetrievedAt: '2026-11-27T06:00:00.000Z' }) });
    expect(code(r)).toBe('ok');
    expect(r.ok && r.warnings.some((w) => /stale|days old/.test(w))).toBe(false); // age 3
  });

  it('no rate at all: GUARD_FAILED with the stable code and the spec message; never 1:1', () => {
    const r = tx('PURCHASE_ORDER', eurPo(), 'submit');
    expect(r).toMatchObject({ ok: false, error: { code: 'GUARD_FAILED', reasonCode: 'FX_RATE_UNAVAILABLE', message: 'No reference rate available — enter a manual rate with a reason' } });
    expect(!r.ok && r.error.fieldErrors).toHaveProperty('fx');
    for (const kind of [
      ['REPAIR_ORDER', quotedRo({ quotedCost: 900 }), 'approve_quote', {}],
      ['REPAIR_ORDER', repairRo({ quotedCost: 900 }), 'complete', { outcome: 'REPAIRED', finalCost: 10 }],
    ] as const) {
      expect(code(tx(kind[0], kind[1], kind[2], kind[3]))).toBe('GUARD_FAILED/FX_RATE_UNAVAILABLE');
    }
  });

  it('manual rate with a reason is accepted, flagged and dated at entry; without a reason it is blocked', () => {
    const r = tx('PURCHASE_ORDER', eurPo(), 'submit', { fx: MANUAL() });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.entity.fx).toMatchObject({ fxSource: 'MANUAL', manualReason: 'Rate agreed on the supplier quote', fxRateDate: '2026-11-30', fxRetrievedAt: NOW });
    expect(r.warnings.some((w) => w.includes('Manual rate'))).toBe(true);
    expect(code(tx('PURCHASE_ORDER', eurPo(), 'submit', { fx: MANUAL({ manualReason: ' ' }) }))).toBe('GUARD_FAILED/FX_MANUAL_REASON_REQUIRED');
    expect(code(tx('PURCHASE_ORDER', eurPo(), 'submit', { fx: MANUAL({ fxRate: 0 }) }))).toBe('GUARD_FAILED/FX_RATE_INVALID');
  });

  it('USD needs no candidate; a candidate on a USD record is rejected', () => {
    const r = tx('PURCHASE_ORDER', po(), 'submit');
    expect(r.ok && r.entity.fx).toBeUndefined();
    expect(code(tx('PURCHASE_ORDER', po(), 'submit', { fx: ECB() }))).toBe('GUARD_FAILED/FX_CANDIDATE_NOT_ALLOWED');
    expect(code(tx('REPAIR_ORDER', ro({ status: 'UNDER_EVALUATION', ...DATES, quoteReceivedDate: '2026-11-25', quotedCost: 900 }), 'approve_quote', { fx: ECB() }))).toBe('GUARD_FAILED/FX_CANDIDATE_NOT_ALLOWED');
    const a = tx('REPAIR_ORDER', ro({ status: 'UNDER_EVALUATION', ...DATES, quoteReceivedDate: '2026-11-25', quotedCost: 900 }), 'approve_quote');
    expect(a.ok && a.entity.quotedFx).toBeUndefined();
  });

  it('a zero final cost needs no rate on a non-USD RO', () => {
    const r = tx('REPAIR_ORDER', evalRo(), 'complete', { outcome: 'NFF', finalCost: 0 });
    expect(r.ok).toBe(true);
    expect(r.ok && r.entity.finalFx).toBeUndefined();
    // and a positive one on the same record is blocked without a rate
    expect(code(tx('REPAIR_ORDER', evalRo(), 'complete', { outcome: 'NFF', finalCost: 10 }))).toBe('GUARD_FAILED/FX_RATE_UNAVAILABLE');
  });

  it('payload amounts are ignored: the domain computes them from the record', () => {
    const r = tx('PURCHASE_ORDER', eurPo(), 'submit', { fx: ECB({ amountOriginal: 1, amountBase: 1, quoteCurrency: 'GBP' }) });
    expect(r.ok && r.entity.fx).toMatchObject({ amountOriginal: poTotal(eurPo()), amountBase: convertToBase(poTotal(eurPo()), 1.08), quoteCurrency: 'EUR' });
  });

  it('the snapshot is written once and kept when the PO is cancelled', () => {
    const s = submitted();
    const c = tx('PURCHASE_ORDER', s, 'cancel', { reason: 'Price correction needed' });
    expect(c.ok && c.entity.fx).toEqual(s.fx);
    expect(validatePurchaseOrder(c.ok ? c.entity : {}, ctx)).toEqual({});
    const later = tx('PURCHASE_ORDER', s, 'ship');
    expect(later.ok && later.entity.fx).toEqual(s.fx);
  });

  it('activity summary of a committing transition carries rate, rate date and source (and "Manual rate")', () => {
    const e = tx('PURCHASE_ORDER', eurPo(), 'submit', { fx: ECB({ fxRate: 1.0856123456789 }) });
    expect(e.ok && e.summary).toContain('1.0856123456789');
    expect(e.ok && e.summary).toContain('2026-11-30');
    expect(e.ok && e.summary).toContain('ECB reference rate via Frankfurter');
    const m = tx('PURCHASE_ORDER', eurPo(), 'submit', { fx: MANUAL() });
    expect(m.ok && m.summary).toContain('Manual rate');
    expect(m.ok && m.summary).toContain('1.1');
    const ro1 = tx('REPAIR_ORDER', quotedRo({ quotedCost: 900 }), 'approve_quote', { fx: MANUAL() });
    expect(ro1.ok ? ro1.summary : '').toMatch(/Status .* → .*; FX 1\.1 USD per 1 GBP, rate date 2026-11-30, Manual rate/);
    expect((ro1.ok ? ro1.summary : '').length).toBeLessThan(290);
  });

  it('availableActions tells the UI when a rate candidate is needed', () => {
    const find = (a: ReturnType<typeof availableActions>, e: string) => a.find((x) => x.event === e);
    expect(find(availableActions('PURCHASE_ORDER', eurPo()), 'submit')).toMatchObject({ needsFx: true, fxCurrency: 'EUR' });
    expect(find(availableActions('PURCHASE_ORDER', po()), 'submit')?.needsFx).toBeUndefined();
    expect(find(availableActions('REPAIR_ORDER', evalRo()), 'approve_quote')).toMatchObject({ needsFx: true, fxCurrency: 'GBP' });
    expect(find(availableActions('REPAIR_ORDER', evalRo()), 'record_quote')?.needsFx).toBeUndefined();
  });
});

describe('locks after commitment and RO currency handling (data-model s11.2, s11.4)', () => {
  it('PO currency, lines and shippingCost are editable in DRAFT only', () => {
    expect(editableFields('purchaseOrders', 'DRAFT')).toBe('ALL');
    for (const st of ['SUBMITTED', 'ACKNOWLEDGED', 'SHIPPED', 'RECEIVED', 'CLOSED', 'CANCELLED']) {
      const f = editableFields('purchaseOrders', st);
      for (const k of ['currency', 'lines', 'shippingCost', 'fx']) expect(f === 'ALL' || f.includes(k)).toBe(false);
    }
  });

  it('record_quote with a new currency sets it, clears a different-currency estimate with a note, and skips the NTE check', () => {
    const r = tx('REPAIR_ORDER', evalRo({ currency: 'USD', estimatedCost: 1000 }), 'record_quote', { quotedCost: 5000, currency: 'EUR' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.entity).toMatchObject({ currency: 'EUR', quotedCost: 5000, estimatedCost: 0 });
    expect(r.summary).toContain('Estimate cleared: it was in USD and the quote is in EUR');
    expect(r.warnings.join(' ')).not.toContain('exceeds the estimate');
    expect(quoteExceedsEstimate(r.entity)).toBe(false);
  });

  it('same-currency quotes keep the estimate and the NTE warning; an unchanged currency is a no-op', () => {
    const r = tx('REPAIR_ORDER', evalRo({ estimatedCost: 1000 }), 'record_quote', { quotedCost: 5000, currency: 'GBP' });
    expect(r.ok && r.entity.estimatedCost).toBe(1000);
    expect(r.ok && r.warnings).toContain('Quote exceeds the estimate (NTE).');
    expect(quoteExceedsEstimate({ quotedCost: 5000, estimatedCost: 0 })).toBe(false); // cleared estimate skips the check
    expect(quoteExceedsEstimate({ quotedCost: 5000, estimatedCost: 1000 })).toBe(true);
  });

  it('currency is fixed once a quote is recorded: a second quote cannot change it, update is locked', () => {
    const quoted = evalRo({ quoteReceivedDate: '2026-11-20', quotedCost: 900 });
    const r = tx('REPAIR_ORDER', quoted, 'record_quote', { quotedCost: 950, currency: 'EUR' });
    expect(r).toMatchObject({ ok: false, error: { code: 'GUARD_FAILED', message: 'Currency is fixed once a quote is recorded' } });
    expect(tx('REPAIR_ORDER', quoted, 'record_quote', { quotedCost: 950 }).ok).toBe(true); // repeat before approval allowed
    expect(lockedUpdateFields('repairOrders', quoted)).toHaveProperty('currency');
    expect(lockedUpdateFields('repairOrders', evalRo())).toEqual({});
    expect(tx('REPAIR_ORDER', evalRo(), 'record_quote', { quotedCost: 1, currency: 'JPY' as never })).toMatchObject({ ok: false, error: { code: 'GUARD_FAILED' } });
  });

  it('record_quote and approve_quote after QUOTE_APPROVED fail with INVALID_TRANSITION', () => {
    const a = approvedRo();
    expect(a.status).toBe('QUOTE_APPROVED');
    for (const event of ['record_quote', 'approve_quote']) {
      expect(tx('REPAIR_ORDER', a, event, { quotedCost: 1, fx: ECB() })).toMatchObject({ ok: false, error: { code: 'INVALID_TRANSITION' } });
    }
  });

  it('the finalFx snapshot comes from complete(), uses the final cost and is independent of quotedFx', () => {
    const a = ok<RepairOrder>(tx('REPAIR_ORDER', approvedRo(), 'start_repair'));
    const done = ok<RepairOrder>(tx('REPAIR_ORDER', a, 'complete', { outcome: 'REPAIRED', finalCost: 9500, fx: ECB({ fxRate: 1.25 }) }));
    expect(done.finalFx).toMatchObject({ amountOriginal: 9500, amountBase: 11875, fxRate: 1.25 });
    expect(done.quotedFx).toMatchObject({ amountOriginal: 9000, fxRate: 1.08 });
    expect(validateRepairOrder(done, { today: TODAY })).toEqual({});
  });

  it('PO replacesPoId is locked on update', () => {
    expect(lockedUpdateFields('purchaseOrders', {})).toHaveProperty('replacesPoId');
    expect(lockedUpdateFields('suppliers', {})).toEqual({});
  });
});

describe('PO replacement link (data-model s11.4)', () => {
  const cancelledAfterSubmit = (over: Partial<PurchaseOrder> = {}): PurchaseOrder =>
    eurPo({ id: 'po_old', number: 'PO-26-0001', status: 'CANCELLED', submittedAt: '2026-11-21T09:00:00.000Z', originalPromisedDate: '2026-12-10', cancelledAt: NOW, cancelReason: 'Price correction', fx: submitted().fx, ...over });
  const mk = (over: Partial<PurchaseOrder>) => po({ id: 'po_new', number: 'PO-26-0002', currency: 'EUR', ...over });
  const db = (...pos: PurchaseOrder[]) => ({ today: TODAY, db: { suppliers: [supplier()], purchaseOrders: pos }, selfId: 'po_new' });

  it('accepts a PO that replaces a PO of the same supplier cancelled after submit', () => {
    expect(validatePurchaseOrder(mk({ replacesPoId: 'po_old' }), db(cancelledAfterSubmit()))).toEqual({});
  });

  it.each([
    ['target missing', { replacesPoId: 'po_zzz' }, () => cancelledAfterSubmit()],
    ['target not cancelled', { replacesPoId: 'po_old' }, () => cancelledAfterSubmit({ status: 'SUBMITTED' })],
    ['target cancelled from DRAFT (never submitted)', { replacesPoId: 'po_old' }, () => cancelledAfterSubmit({ submittedAt: undefined, fx: undefined })],
    ['another supplier', { replacesPoId: 'po_old' }, () => cancelledAfterSubmit({ supplierId: 'sup_9' })],
    ['already replaced', { replacesPoId: 'po_old' }, () => cancelledAfterSubmit()],
  ])('rejects: %s', (_n, over, target) => {
    const others = _n === 'already replaced' ? [target(), po({ id: 'po_other', number: 'PO-26-0003', currency: 'EUR', replacesPoId: 'po_old' })] : [target()];
    expect(validatePurchaseOrder(mk(over), db(...others))).toHaveProperty('replacesPoId');
  });

  it('a PO cannot replace itself; load resolves targets against the whole stored set', () => {
    expect(validatePurchaseOrder(mk({ replacesPoId: 'po_new' }), db(cancelledAfterSubmit()))).toHaveProperty('replacesPoId');
    const old = cancelledAfterSubmit();
    expect(validatePurchaseOrder(mk({ replacesPoId: 'po_old' }), { today: TODAY, db: { suppliers: [supplier()], purchaseOrders: [] }, selfId: 'po_new', allPurchaseOrders: [old] })).toEqual({});
  });

  it('the replaced PO cannot be deleted while a replacement points at it', () => {
    const old = cancelledAfterSubmit();
    const repl = mk({ replacesPoId: 'po_old' });
    expect(canDeletePo(old, { suppliers: [], purchaseOrders: [old, repl], spareParts: [], repairOrders: [], shipments: [] })).toMatchObject({ allowed: false, blockers: ['PO-26-0002'] });
    expect(canDeletePo(old, { suppliers: [], purchaseOrders: [old], spareParts: [], repairOrders: [], shipments: [] }).allowed).toBe(true);
  });
});

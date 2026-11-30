import { describe, expect, it } from 'vitest';
import {
  PO_TRANSITIONS,
  RO_TRANSITIONS,
  SHIPMENT_TRANSITIONS,
  applyTransition,
  availableActions,
  editableFields,
  type TransitionPayload,
} from './workflows';
import { PO_STATUSES, RO_STATUSES, SHIPMENT_STATUSES } from './types';
import type { PurchaseOrder, RepairOrder, Shipment } from './types';
import { po, ro, shipment, supplier, NOW, TODAY } from './fixtures.test-util';

const ctx = { supplier: supplier(), now: NOW };
const poGo = (e: PurchaseOrder, ev: string, p: TransitionPayload = {}, c = ctx) => applyTransition('PURCHASE_ORDER', e, ev, p, TODAY, c);
const roGo = (e: RepairOrder, ev: string, p: TransitionPayload = {}, c = ctx) => applyTransition('REPAIR_ORDER', e, ev, p, TODAY, c);
const shGo = (e: Shipment, ev: string, p: TransitionPayload = {}) => applyTransition('SHIPMENT', e, ev, p, TODAY, ctx);
function must<T>(r: { ok: boolean } & Record<string, unknown>): T {
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.entity as T;
}

describe('transition tables are exhaustive and consistent', () => {
  it('PO: every (status, event) pair outside the table is INVALID_TRANSITION', () => {
    for (const status of PO_STATUSES) {
      for (const t of PO_TRANSITIONS) {
        const r = poGo(po({ status }), t.event, { reason: 'x' });
        if (!t.from.includes(status)) {
          expect(r.ok).toBe(false);
          if (!r.ok) expect(r.error.code).toBe('INVALID_TRANSITION');
        }
      }
    }
  });
  it('RO: every disallowed pair is rejected', () => {
    for (const status of RO_STATUSES) {
      for (const t of RO_TRANSITIONS) {
        if (t.from.includes(status)) continue;
        const r = roGo(ro({ status }), t.event, { reason: 'x' });
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.code).toBe('INVALID_TRANSITION');
      }
    }
  });
  it('Shipment: every disallowed pair is rejected', () => {
    for (const status of SHIPMENT_STATUSES) {
      for (const t of SHIPMENT_TRANSITIONS) {
        if (t.from.includes(status)) continue;
        const r = shGo(shipment({ status }), t.event, { reason: 'x', note: 'x' });
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error.code).toBe('INVALID_TRANSITION');
      }
    }
  });
  it('terminal statuses have no actions; unknown events are rejected', () => {
    for (const s of ['CLOSED', 'CANCELLED'] as const) expect(availableActions('PURCHASE_ORDER', po({ status: s }))).toEqual([]);
    for (const s of ['RETURNED', 'RETURNED_AS_IS', 'BER', 'SCRAPPED', 'CANCELLED'] as const) expect(availableActions('REPAIR_ORDER', ro({ status: s }))).toEqual([]);
    for (const s of ['DELIVERED', 'CANCELLED'] as const) expect(availableActions('SHIPMENT', shipment({ status: s }))).toEqual([]);
    const r = poGo(po(), 'teleport');
    expect(r.ok).toBe(false);
  });
  it('rejected transitions do not mutate the input', () => {
    const e = po();
    const before = JSON.stringify(e);
    poGo(e, 'receive');
    expect(JSON.stringify(e)).toBe(before);
  });
});

describe('purchase order flow', () => {
  it('runs DRAFT to CLOSED setting timestamps', () => {
    let e = po();
    e = must<PurchaseOrder>(poGo(e, 'submit'));
    expect(e).toMatchObject({ status: 'SUBMITTED', submittedAt: NOW, originalPromisedDate: '2026-12-10' });
    e = must(poGo(e, 'acknowledge', { promisedDeliveryDate: '2026-12-15' }));
    expect(e).toMatchObject({ status: 'ACKNOWLEDGED', acknowledgedAt: NOW, promisedDeliveryDate: '2026-12-15', originalPromisedDate: '2026-12-10' });
    e = must(poGo(e, 'ship'));
    expect(e.shippedAt).toBe(NOW);
    e = must(poGo(e, 'receive', { date: '2026-11-30' }));
    expect(e).toMatchObject({ status: 'RECEIVED', actualDeliveryDate: '2026-11-30', receivedAt: NOW });
    e = must(poGo(e, 'close'));
    expect(e).toMatchObject({ status: 'CLOSED', closedAt: NOW });
  });
  it('allows SUBMITTED to SHIPPED (skip acknowledge)', () => {
    const e = must<PurchaseOrder>(poGo(must(poGo(po(), 'submit')), 'ship'));
    expect(e.status).toBe('SHIPPED');
  });
  it('submit guards: lines, total, suspended supplier (V1-BR-20)', () => {
    expect(poGo(po({ lines: [] }), 'submit').ok).toBe(false);
    const zero = poGo(po({ lines: [{ id: 'a', partNumber: 'SYN-ABC', description: 'x', quantity: 1, unitPrice: 0, condition: 'NE' }], shippingCost: undefined }), 'submit');
    expect(zero.ok).toBe(false);
    for (const approvalStatus of ['SUSPENDED', 'DISQUALIFIED'] as const) {
      const r = poGo(po(), 'submit', {}, { ...ctx, supplier: supplier({ approvalStatus }) });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe('SUPPLIER_BLOCKED');
      expect(availableActions('PURCHASE_ORDER', po(), { supplier: supplier({ approvalStatus }) })[0]?.blockedReason).toBeTruthy();
    }
  });
  it('pending and conditional suppliers only warn', () => {
    const r = poGo(po(), 'submit', {}, { ...ctx, supplier: supplier({ approvalStatus: 'CONDITIONAL', approvalNotes: 'Consumables only' }) });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.warnings.join(' ')).toContain('Consumables only');
  });
  it('cancel needs a reason and is limited to pre-shipment states', () => {
    const noReason = poGo(po(), 'cancel');
    expect(noReason.ok).toBe(false);
    if (!noReason.ok) expect(noReason.error.fieldErrors).toHaveProperty('reason');
    const ok = poGo(po(), 'cancel', { reason: 'Requirement withdrawn' });
    expect(ok.ok && ok.entity.cancelReason).toBe('Requirement withdrawn');
    expect(poGo(po({ status: 'SHIPPED', originalPromisedDate: '2026-12-10' }), 'cancel', { reason: 'x' }).ok).toBe(false);
  });
  it('receive date cannot precede submission; bad dates rejected', () => {
    const shipped = po({ status: 'SHIPPED', originalPromisedDate: '2026-12-10', submittedAt: '2026-11-21T09:00:00.000Z' });
    expect(poGo(shipped, 'receive', { date: '2026-11-10' }).ok).toBe(false);
    expect(poGo(shipped, 'receive', { date: 'nope' }).ok).toBe(false);
  });
});

describe('repair order flow', () => {
  const flow = (): RepairOrder => {
    let e = ro();
    e = must(roGo(e, 'send', { date: '2026-11-05' }));
    e = must(roGo(e, 'vendor_receive', { date: '2026-11-09' }));
    e = must(roGo(e, 'begin_evaluation'));
    return e;
  };
  it('records dates through the happy path', () => {
    let e = flow();
    expect(e).toMatchObject({ status: 'UNDER_EVALUATION', sentDate: '2026-11-05', vendorReceivedDate: '2026-11-09' });
    const quote = roGo(e, 'record_quote', { quotedCost: 11000, date: '2026-11-13' });
    expect(quote.ok && quote.warnings).toEqual(['Quote exceeds the estimate (NTE).']);
    expect(quote.ok && quote.from === quote.to).toBe(true);
    e = must(quote);
    e = must(roGo(e, 'approve_quote', { date: '2026-11-18' }));
    expect(e).toMatchObject({ status: 'QUOTE_APPROVED', quoteApprovedDate: '2026-11-18' });
    e = must(roGo(e, 'start_repair'));
    e = must(roGo(e, 'hold_for_parts'));
    expect(e.status).toBe('AWAITING_PARTS');
    e = must(roGo(e, 'resume'));
    e = must(roGo(e, 'complete', { outcome: 'OVERHAULED', finalCost: 10800, date: '2026-11-25' }));
    expect(e).toMatchObject({ status: 'COMPLETED', completedDate: '2026-11-25', outcome: 'OVERHAULED', finalCost: 10800 });
    e = must(roGo(e, 'receive_back', { date: '2026-11-29' }));
    expect(e).toMatchObject({ status: 'RETURNED', returnedDate: '2026-11-29' });
  });
  it('send guards: estimate, suspended vendor', () => {
    expect(roGo(ro({ estimatedCost: 0 }), 'send').ok).toBe(false);
    const r = roGo(ro(), 'send', {}, { ...ctx, supplier: supplier({ approvalStatus: 'SUSPENDED' }) });
    expect(!r.ok && r.error.code).toBe('SUPPLIER_BLOCKED');
  });
  it('approve needs a recorded quote; quote must be positive', () => {
    expect(roGo(flow(), 'approve_quote').ok).toBe(false);
    expect(roGo(flow(), 'record_quote', { quotedCost: 0 }).ok).toBe(false);
  });
  it('date order is enforced (vendor receipt before sent date)', () => {
    const sent = must<RepairOrder>(roGo(ro(), 'send', { date: '2026-11-10' }));
    const r = roGo(sent, 'vendor_receive', { date: '2026-11-01' });
    expect(!r.ok && r.error.code).toBe('VALIDATION');
  });
  it('decline_quote returns as-is with reason (D-12)', () => {
    expect(roGo(flow(), 'decline_quote').ok).toBe(false);
    const e = must<RepairOrder>(roGo(flow(), 'decline_quote', { reason: 'Quote declined' }));
    expect(e).toMatchObject({ status: 'RETURNED_AS_IS', outcome: 'RETURNED_AS_IS', closeReason: 'Quote declined', closedDate: TODAY });
  });
  it('complete from evaluation only with NFF / inspected-tested (D-12)', () => {
    expect(roGo(flow(), 'complete', { outcome: 'OVERHAULED', finalCost: 100 }).ok).toBe(false);
    const e = must<RepairOrder>(roGo(flow(), 'complete', { outcome: 'NFF', finalCost: 0, date: '2026-11-20' }));
    expect(e.status).toBe('COMPLETED');
    expect(roGo(flow(), 'complete', { outcome: 'BER', finalCost: 1 }).ok).toBe(false);
    expect(roGo(flow(), 'complete', { outcome: 'NFF' }).ok).toBe(false);
  });
  it('BER, scrap and cancel need reasons and set outcome / closed date', () => {
    const e = flow();
    expect(roGo(e, 'declare_ber').ok).toBe(false);
    expect(must<RepairOrder>(roGo(e, 'declare_ber', { reason: 'Quote >= 70%' }))).toMatchObject({ status: 'BER', outcome: 'BER', closedDate: TODAY });
    expect(must<RepairOrder>(roGo(e, 'scrap', { reason: 'Crack' }))).toMatchObject({ status: 'SCRAPPED', outcome: 'SCRAPPED' });
    expect(roGo(e, 'cancel').ok).toBe(false);
  });
  it('cancel is allowed from every state before COMPLETED, not after', () => {
    for (const s of ['DRAFT', 'SENT_TO_VENDOR', 'RECEIVED_BY_VENDOR', 'UNDER_EVALUATION', 'QUOTE_APPROVED', 'IN_REPAIR', 'AWAITING_PARTS'] as const) {
      expect(availableActions('REPAIR_ORDER', ro({ status: s })).some((a) => a.event === 'cancel')).toBe(true);
    }
    expect(availableActions('REPAIR_ORDER', ro({ status: 'COMPLETED' })).some((a) => a.event === 'cancel')).toBe(false);
    expect(must<RepairOrder>(roGo(ro(), 'cancel', { reason: 'Removal reversed' })).status).toBe('CANCELLED');
  });
});

describe('shipment flow and customs', () => {
  const outbound = (over: Partial<Shipment> = {}) => shipment({ direction: 'OUTBOUND', exportClassification: 'ECCN 9A991 (user-entered)', screeningRef: 'SCR-26-1', invoiceRef: 'INV-1', ...over });
  it('depart is blocked for incomplete outbound international checklist (no override)', () => {
    const r = shGo(shipment({ direction: 'OUTBOUND' }), 'depart');
    expect(!r.ok && r.error.code).toBe('CHECKLIST_INCOMPLETE');
    expect(!r.ok && Object.keys(r.error.fieldErrors ?? {})).toEqual(['exportClassification', 'screeningRef', 'invoiceRef']);
    expect(!r.ok && r.error.message).toContain('N/A - reason');
  });
  it('inbound international and domestic shipments depart without the checklist', () => {
    const e = must<Shipment>(shGo(shipment(), 'depart'));
    expect(e).toMatchObject({ status: 'IN_TRANSIT', customsStatus: 'PENDING', shippedAt: NOW });
    const dom = must<Shipment>(shGo(shipment({ isInternational: false, customsStatus: 'NOT_REQUIRED' }), 'depart'));
    expect(dom.customsStatus).toBe('NOT_REQUIRED');
  });
  it('tracking number is normalised and required', () => {
    expect(shGo(shipment({ trackingNumber: undefined }), 'depart').ok).toBe(false);
    expect(must<Shipment>(shGo(shipment({ trackingNumber: undefined }), 'depart', { trackingNumber: ' 000-syn00101 ' })).trackingNumber).toBe('000-SYN00101');
    expect(shGo(shipment({ trackingNumber: undefined }), 'depart', { trackingNumber: 'a b' }).ok).toBe(false);
  });
  it('customs hold blocks delivery until released; status and customsStatus stay in sync', () => {
    let e = must<Shipment>(shGo(outbound(), 'depart'));
    e = must(shGo(e, 'arrive_customs'));
    expect(e).toMatchObject({ status: 'AT_CUSTOMS', customsStatus: 'PENDING' });
    expect(shGo(e, 'hold').ok).toBe(false);
    e = must(shGo(e, 'hold', { customsHoldReason: 'Invoice query' }));
    expect(e).toMatchObject({ status: 'CUSTOMS_HOLD', customsStatus: 'HELD', customsHeldAt: NOW });
    expect(shGo(e, 'deliver').ok).toBe(false);
    e = must(shGo(e, 'release'));
    expect(e).toMatchObject({ status: 'AT_CUSTOMS', customsStatus: 'RELEASED', customsReleasedAt: NOW });
    e = must(shGo(e, 'release'));
    expect(e.status).toBe('IN_TRANSIT');
    e = must(shGo(e, 'deliver', { date: '2026-11-30' }));
    expect(e).toMatchObject({ status: 'DELIVERED', actualDeliveryDate: '2026-11-30' });
  });
  it('international delivery needs customs RELEASED; domestic does not', () => {
    const transit = outbound({ status: 'IN_TRANSIT', customsStatus: 'PENDING' });
    expect(shGo(transit, 'deliver').ok).toBe(false);
    expect(availableActions('SHIPMENT', transit).find((a) => a.event === 'deliver')?.blockedReason).toBeTruthy();
    expect(shGo(shipment({ status: 'IN_TRANSIT', isInternational: false, customsStatus: 'NOT_REQUIRED' }), 'deliver').ok).toBe(true);
    expect(shGo(shipment({ status: 'IN_TRANSIT', isInternational: false, customsStatus: 'NOT_REQUIRED' }), 'arrive_customs').ok).toBe(false);
  });
  it('delivery date cannot precede ship date', () => {
    expect(shGo(shipment({ status: 'IN_TRANSIT', isInternational: false, customsStatus: 'NOT_REQUIRED' }), 'deliver', { date: '2026-11-01' }).ok).toBe(false);
  });
  it('exception needs a note; resume returns to a chosen state; held exception resumes to hold', () => {
    const transit = shipment({ status: 'IN_TRANSIT' });
    expect(shGo(transit, 'flag_exception').ok).toBe(false);
    const ex = must<Shipment>(shGo(transit, 'flag_exception', { note: 'Packaging damage reported' }));
    expect(ex).toMatchObject({ status: 'EXCEPTION', exceptionNote: 'Packaging damage reported' });
    expect(must<Shipment>(shGo(ex, 'resume', { target: 'AT_CUSTOMS' })).status).toBe('AT_CUSTOMS');
    expect(must<Shipment>(shGo(ex, 'resume')).status).toBe('IN_TRANSIT');
    expect(shGo(ex, 'resume', { target: 'DELIVERED' }).ok).toBe(false);
    const held = shipment({ status: 'CUSTOMS_HOLD', customsStatus: 'HELD', customsHoldReason: 'Query', customsHeldAt: NOW });
    const heldEx = must<Shipment>(shGo(held, 'flag_exception', { note: 'Delay' }));
    expect(heldEx.customsStatus).toBe('HELD');
    expect(must<Shipment>(shGo(heldEx, 'resume')).status).toBe('CUSTOMS_HOLD');
  });
  it('cancel needs a reason and resets customs; not allowed from customs states', () => {
    expect(shGo(shipment(), 'cancel').ok).toBe(false);
    expect(must<Shipment>(shGo(shipment(), 'cancel', { reason: 'Booking withdrawn' }))).toMatchObject({ status: 'CANCELLED', customsStatus: 'NOT_REQUIRED' });
    expect(shGo(shipment({ status: 'AT_CUSTOMS' }), 'cancel', { reason: 'x' }).ok).toBe(false);
  });
});

describe('edit locks (V1-BR-04)', () => {
  it('PO fields lock progressively; terminal RO and shipments allow notes only', () => {
    expect(editableFields('purchaseOrders', 'DRAFT')).toBe('ALL');
    expect(editableFields('purchaseOrders', 'ACKNOWLEDGED')).toEqual(['promisedDeliveryDate', 'priority', 'notes']);
    expect(editableFields('purchaseOrders', 'SHIPPED')).toEqual(['notes']);
    expect(editableFields('repairOrders', 'RETURNED')).toEqual(['notes']);
    expect(editableFields('repairOrders', 'IN_REPAIR')).toBe('ALL');
    expect(editableFields('shipments', 'DELIVERED')).toEqual(['notes']);
    expect(editableFields('suppliers', 'x')).toBe('ALL');
  });
});

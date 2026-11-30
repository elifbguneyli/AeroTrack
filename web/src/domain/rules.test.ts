import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, isIsoDate, localToday } from './dates';
import {
  canDeletePo,
  canDeleteRo,
  canDeleteSparePart,
  canDeleteSupplier,
  completedOrderCount,
  customerDelayDays,
  isBerSuggested,
  isPoOnTime,
  isPoOverdue,
  isPoUpcoming,
  isQuotePending,
  isRoDelayed,
  isShipmentOverdue,
  isSupplierBlocked,
  partDocumentStatus,
  pnKey,
  poTotal,
  repairTatDays,
  shipmentChecklist,
  shopTatDays,
  shopTatExclDelayDays,
  supplierWarning,
  totalTatDays,
} from './rules';
import { OTD_TOLERANCE_DAYS, CUSTOMS_HOLD_CRITICAL_DAYS } from './constants';
import { safeHref } from './safeHref';
import { nextBusinessNumber, nextSupplierNumber, newId } from './ids';
import { part, po, ro, shipment, supplier, TODAY } from './fixtures.test-util';
import { DOCUMENT_STATUS_LABELS, DISCLAIMER_TEXT, CONDITION_LABELS, RO_STATUS_LABELS } from './labels';

describe('dates', () => {
  it('daysBetween is calendar based and DST safe', () => {
    expect(daysBetween('2026-03-09', '2026-04-01')).toBe(23);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2); // EU DST switch
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
    expect(daysBetween('2026-11-30T23:59:59.000Z', '2026-12-01')).toBe(1);
    expect(daysBetween('2026-12-01', '2026-11-30')).toBe(-1);
  });
  it('addDays crosses month and year', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('validates dates', () => {
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2024-02-29')).toBe(true);
    expect(isIsoDate('2026-1-1')).toBe(false);
    expect(localToday(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('purchase order rules', () => {
  it('poTotal = lines + shipping, 2 dp', () => {
    expect(poTotal(po())).toBe(251);
    expect(poTotal(po({ shippingCost: undefined, lines: [{ id: 'a', partNumber: 'SYN-AAA', description: 'x', quantity: 3, unitPrice: 0.1, condition: 'NE' }] }))).toBe(0.3);
  });
  it('overdue only while awaiting delivery (V1-BR-02)', () => {
    const late = { promisedDeliveryDate: '2026-11-27' };
    expect(isPoOverdue(po({ ...late, status: 'ACKNOWLEDGED' }), TODAY)).toBe(true);
    expect(isPoOverdue(po({ ...late, status: 'SUBMITTED' }), TODAY)).toBe(true);
    expect(isPoOverdue(po({ ...late, status: 'SHIPPED' }), TODAY)).toBe(true);
    for (const s of ['DRAFT', 'RECEIVED', 'CLOSED', 'CANCELLED'] as const) expect(isPoOverdue(po({ ...late, status: s }), TODAY)).toBe(false);
    expect(isPoOverdue(po({ promisedDeliveryDate: TODAY, status: 'SUBMITTED' }), TODAY)).toBe(false);
  });
  it('upcoming window is 7 days inclusive (D4)', () => {
    expect(isPoUpcoming(po({ promisedDeliveryDate: '2026-12-07', status: 'SUBMITTED' }), TODAY)).toBe(true);
    expect(isPoUpcoming(po({ promisedDeliveryDate: '2026-12-08', status: 'SUBMITTED' }), TODAY)).toBe(false);
    expect(isPoUpcoming(po({ promisedDeliveryDate: TODAY, status: 'SUBMITTED' }), TODAY)).toBe(true);
  });
  it('on-time uses originalPromisedDate and priority tolerance', () => {
    const base = { status: 'RECEIVED' as const, originalPromisedDate: '2026-11-10', promisedDeliveryDate: '2026-11-20' };
    expect(OTD_TOLERANCE_DAYS).toEqual({ AOG: 0, CRITICAL: 0, ROUTINE: 2 });
    expect(isPoOnTime(po({ ...base, priority: 'ROUTINE', actualDeliveryDate: '2026-11-12' }))).toBe(true);
    expect(isPoOnTime(po({ ...base, priority: 'ROUTINE', actualDeliveryDate: '2026-11-13' }))).toBe(false);
    expect(isPoOnTime(po({ ...base, priority: 'AOG', actualDeliveryDate: '2026-11-11' }))).toBe(false);
    expect(isPoOnTime(po({ ...base, status: 'SHIPPED' }))).toBeUndefined();
  });
});

describe('repair order rules and TAT', () => {
  it('delayed excludes draft and concluded statuses (V1-BR-12)', () => {
    expect(isRoDelayed(ro({ status: 'IN_REPAIR', expectedCompletionDate: '2026-11-20' }), TODAY)).toBe(true);
    for (const s of ['DRAFT', 'COMPLETED', 'RETURNED', 'BER', 'SCRAPPED', 'CANCELLED', 'RETURNED_AS_IS'] as const) {
      expect(isRoDelayed(ro({ status: s, expectedCompletionDate: '2026-11-20' }), TODAY)).toBe(false);
    }
  });
  it('quote pending flag after 2 days in UNDER_EVALUATION', () => {
    expect(isQuotePending(ro({ status: 'UNDER_EVALUATION', quoteReceivedDate: '2026-11-28' }), TODAY)).toBe(true);
    expect(isQuotePending(ro({ status: 'UNDER_EVALUATION', quoteReceivedDate: '2026-11-29' }), TODAY)).toBe(false);
    expect(isQuotePending(ro({ status: 'UNDER_EVALUATION' }), TODAY)).toBe(false);
    expect(isQuotePending(ro({ status: 'QUOTE_APPROVED', quoteReceivedDate: '2026-11-01' }), TODAY)).toBe(false);
  });
  it('TAT matches docs/11 with calendar dates (D11)', () => {
    const r = ro({ removalDate: '2026-03-02', sentDate: '2026-03-05', vendorReceivedDate: '2026-03-09', quoteReceivedDate: '2026-03-13', quoteApprovedDate: '2026-03-18', completedDate: '2026-04-01', returnedDate: '2026-04-07' });
    expect(shopTatDays(r)).toBe(23);
    expect(customerDelayDays(r)).toBe(5);
    expect(shopTatExclDelayDays(r)).toBe(18);
    expect(totalTatDays(r)).toEqual({ days: 36, from: 'removal' });
    expect(totalTatDays({ ...r, removalDate: undefined })).toEqual({ days: 33, from: 'sent' });
    expect(repairTatDays(r)).toBe(33);
    expect(shopTatDays(ro())).toBeUndefined();
  });
  it('BER suggestion is a threshold check only', () => {
    expect(isBerSuggested(7000, 10000)).toBe(true);
    expect(isBerSuggested(6999, 10000)).toBe(false);
    expect(isBerSuggested(undefined, 10000)).toBe(false);
  });
});

describe('shipment rules', () => {
  it('overdue excludes delivered and cancelled', () => {
    expect(isShipmentOverdue(shipment({ status: 'IN_TRANSIT', expectedDeliveryDate: '2026-11-28' }), TODAY)).toBe(true);
    expect(isShipmentOverdue(shipment({ status: 'DELIVERED', expectedDeliveryDate: '2026-11-28' }), TODAY)).toBe(false);
    expect(isShipmentOverdue(shipment({ status: 'CANCELLED', expectedDeliveryDate: '2026-11-28' }), TODAY)).toBe(false);
    expect(CUSTOMS_HOLD_CRITICAL_DAYS).toBe(3);
  });
  it('checklist: required only for outbound international; wording is neutral', () => {
    const empty = shipmentChecklist(shipment({ direction: 'OUTBOUND' }));
    expect(empty.required).toBe(true);
    expect(empty.complete).toBe(false);
    expect(empty.summary).toBe('Compliance references missing');
    expect(shipmentChecklist(shipment({ direction: 'INBOUND' })).required).toBe(false);
    const full = shipmentChecklist(shipment({ direction: 'OUTBOUND', exportClassification: 'N/A - domestic part', screeningRef: 'SCR-1', invoiceRef: 'INV-1' }));
    expect(full.complete).toBe(true);
    expect(full.summary).toBe('Compliance references recorded');
    const dg = shipmentChecklist(shipment({ direction: 'OUTBOUND', isDangerousGoods: true, exportClassification: 'a', screeningRef: 'b', invoiceRef: 'c' }));
    expect(dg.complete).toBe(false);
    expect(dg.doneCount).toBe(3);
  });
});

describe('parts', () => {
  it('document status follows FD-3', () => {
    expect(partDocumentStatus(part())).toBe('DOCUMENTS_COMPLETE');
    expect(partDocumentStatus(part({ documents: [{ id: 'd', type: 'WORK_ORDER', reference: 'SYN-WO-1' }] }))).toBe('DOCUMENTS_MISSING');
    expect(partDocumentStatus(part({ documents: [{ id: 'd', type: 'COC', reference: 'SYN-COC-1' }] }))).toBe('DOCUMENTS_MISSING'); // serialized
    expect(partDocumentStatus(part({ isSerialized: false, documents: [{ id: 'd', type: 'COC', reference: 'SYN-COC-1' }] }))).toBe('DOCUMENTS_COMPLETE');
    expect(partDocumentStatus(part({ documents: [{ id: 'd', type: 'OTHER_CAA_RELEASE', reference: 'SYN-X-1' }] }))).toBe('DOCUMENTS_COMPLETE');
    expect(partDocumentStatus(part({ documents: [] }))).toBe('DOCUMENTS_MISSING');
  });
  it('pnKey normalises', () => expect(pnKey('syn hp-30421 03')).toBe('SYNHP3042103'));
});

describe('suppliers and delete guards', () => {
  it('blocks suspended and disqualified, warns for pending and conditional', () => {
    expect(isSupplierBlocked(supplier({ approvalStatus: 'SUSPENDED' }))).toBe(true);
    expect(isSupplierBlocked(supplier({ approvalStatus: 'DISQUALIFIED' }))).toBe(true);
    expect(isSupplierBlocked(supplier({ approvalStatus: 'PENDING' }))).toBe(false);
    expect(supplierWarning(supplier({ approvalStatus: 'PENDING' }))).toBeTruthy();
    expect(supplierWarning(supplier({ approvalStatus: 'CONDITIONAL', approvalNotes: 'Consumables only' }))).toContain('Consumables only');
    expect(supplierWarning(supplier())).toBeUndefined();
  });
  it('supplier delete blocked by PO, RO or shipment carrier', () => {
    const s = supplier();
    const db = { suppliers: [s], purchaseOrders: [], spareParts: [], repairOrders: [], shipments: [] };
    expect(canDeleteSupplier(s, db).allowed).toBe(true);
    expect(canDeleteSupplier(s, { ...db, purchaseOrders: [po()] }).blockers).toEqual(['PO-26-0001']);
    expect(canDeleteSupplier(s, { ...db, repairOrders: [ro({ vendorId: 'sup_1', status: 'CANCELLED' })] }).allowed).toBe(false);
    expect(canDeleteSupplier(s, { ...db, shipments: [shipment({ carrier: s.name.toUpperCase() })] }).allowed).toBe(false);
  });
  it('PO / RO delete guards follow V1-BR-62', () => {
    const db = { suppliers: [], purchaseOrders: [], spareParts: [], repairOrders: [], shipments: [] };
    expect(canDeletePo(po({ status: 'DRAFT' }), db).allowed).toBe(true);
    expect(canDeletePo(po({ status: 'CANCELLED' }), db).allowed).toBe(true);
    for (const s of ['SUBMITTED', 'ACKNOWLEDGED', 'SHIPPED', 'RECEIVED', 'CLOSED'] as const) expect(canDeletePo(po({ status: s }), db).allowed).toBe(false);
    expect(canDeletePo(po(), { ...db, shipments: [shipment({ purchaseOrderId: 'po_1' })] }).blockers).toEqual(['SH-26-0001']);
    expect(canDeleteRo(ro({ status: 'DRAFT' }), db).allowed).toBe(true);
    expect(canDeleteRo(ro({ status: 'CANCELLED' }), db).allowed).toBe(true);
    for (const s of ['SENT_TO_VENDOR', 'IN_REPAIR', 'COMPLETED', 'RETURNED', 'BER'] as const) expect(canDeleteRo(ro({ status: s }), db).allowed).toBe(false);
    expect(canDeleteRo(ro(), { ...db, shipments: [shipment({ repairOrderId: 'ro_1' })] }).allowed).toBe(false);
    expect(canDeleteSparePart(part()).warning).toBeTruthy();
  });
  it('completed order count mixes POs and ROs', () => {
    const db = { purchaseOrders: [po({ status: 'RECEIVED' }), po({ id: 'p2', status: 'CLOSED' }), po({ id: 'p3', status: 'SHIPPED' })], repairOrders: [ro({ vendorId: 'sup_1', status: 'RETURNED' }), ro({ id: 'r2', vendorId: 'sup_1', status: 'BER' })] };
    expect(completedOrderCount(db, 'sup_1')).toBe(3);
  });
});

describe('ids, hrefs and labels', () => {
  it('generates business numbers per prefix and year', () => {
    expect(nextBusinessNumber('PO', '2026-11-30', ['PO-26-0318', 'PO-25-0900'])).toBe('PO-26-0319');
    expect(nextBusinessNumber('RO', '2027-01-02', ['RO-26-0127'])).toBe('RO-27-0001');
    expect(nextSupplierNumber(['SUP-0010', 'SUP-0003'])).toBe('SUP-0011');
    expect(newId('po')).toMatch(/^po_[a-z0-9]{12}$/);
  });
  it('safeHref allows only http, https and mailto', () => {
    expect(safeHref('https://example.com/a')).toBe('https://example.com/a');
    expect(safeHref('http://example.org')).toBe('http://example.org/');
    expect(safeHref('mailto:lena.v@example.com')).toBe('mailto:lena.v@example.com');
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'vbscript:x', '//evil.example', 'example.com', '', '  ', 'https://a b', 'https://', 'java\nscript:alert(1)', 42, null, undefined]) {
      expect(safeHref(bad)).toBeUndefined();
    }
  });
  it('exports verbatim guardrail wording', () => {
    expect(DISCLAIMER_TEXT).toBe('Educational prototype — synthetic data only — not a certified aviation maintenance or airworthiness system. Not for operational use.');
    expect(DOCUMENT_STATUS_LABELS.DOCUMENTS_COMPLETE).toBe('Documents complete');
    expect(CONDITION_LABELS.SV).toBe('SV — Serviceable');
    expect(RO_STATUS_LABELS.COMPLETED).toBe('Repair completed (vendor-reported)');
    expect(Object.values(RO_STATUS_LABELS).join(' ').toLowerCase()).not.toContain('released by vendor');
  });
});

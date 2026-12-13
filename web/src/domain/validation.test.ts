import { describe, expect, it } from 'vitest';
import {
  normalizeRecord,
  validatePurchaseOrder,
  validateRepairOrder,
  validateShipment,
  validateSparePart,
  validateSupplier,
} from './validation';
import { SYN_EMAIL_MESSAGE, SYN_PART_NUMBER_MESSAGE, DOCUMENTS_MISSING_KEEP_QUARANTINE } from './labels';
import { part, po, ro, shipment, supplier, TODAY } from './fixtures.test-util';

const ctx = { today: TODAY };

describe('supplier validation', () => {
  it('accepts a valid supplier', () => expect(validateSupplier(supplier(), ctx)).toEqual({}));
  it('reports required fields, formats and ranges', () => {
    const e = validateSupplier({ number: 'S1', name: 'A', type: 'X', approvalStatus: 'Y', country: 'Germany', contactName: '', contactEmail: 'nope', qualityRating: 6, contractedTatDays: 0 } as never, ctx);
    expect(Object.keys(e).sort()).toEqual(['approvalStatus', 'contactEmail', 'contactName', 'contractedTatDays', 'country', 'name', 'number', 'qualityRating', 'type']);
  });
  it('requires the (fictional) suffix and synthetic email domains (FD-8)', () => {
    expect(validateSupplier(supplier({ name: 'Real Looking Aero GmbH' }), ctx)).toHaveProperty('name');
    expect(validateSupplier(supplier({ contactEmail: 'a@other.test' }), ctx).contactEmail).toBe(SYN_EMAIL_MESSAGE);
    expect(validateSupplier(supplier({ contactEmail: 'a@example.com.evil.test' }), ctx).contactEmail).toBe(SYN_EMAIL_MESSAGE);
    expect(validateSupplier(supplier({ contactEmail: 'A@EXAMPLE.ORG' }), ctx)).toEqual({});
  });
  it('quality rating is optional; names and numbers are unique', () => {
    expect(validateSupplier(supplier({ qualityRating: undefined }), ctx)).toEqual({});
    const other = supplier({ id: 'sup_2' });
    const e = validateSupplier(supplier({ name: other.name.toUpperCase() }), { ...ctx, db: { suppliers: [other] } });
    expect(e).toHaveProperty('name');
    expect(e).toHaveProperty('number');
    expect(validateSupplier(other, { ...ctx, db: { suppliers: [other] }, selfId: other.id })).toEqual({});
  });
});

describe('purchase order validation', () => {
  it('accepts a valid PO', () => expect(validatePurchaseOrder(po(), ctx)).toEqual({}));
  it('checks lines, SYN prefix, money, quantity', () => {
    const e = validatePurchaseOrder(po({ lines: [{ id: 'a', partNumber: 'ABC-123', description: 'x', quantity: 0, unitPrice: -1, condition: 'ZZ' as never }] }), ctx);
    expect(e['lines.0.partNumber']).toBe(SYN_PART_NUMBER_MESSAGE);
    expect(e['lines.0.description']).toBeTruthy();
    expect(e['lines.0.quantity']).toBeTruthy();
    expect(e['lines.0.unitPrice']).toBeTruthy();
    expect(e['lines.0.condition']).toBeTruthy();
    expect(validatePurchaseOrder(po({ lines: [] }), ctx)).toHaveProperty('lines');
    expect(validatePurchaseOrder(po({ shippingCost: 1.234 }), ctx)).toHaveProperty('shippingCost');
  });
  it('date order and status/date consistency', () => {
    expect(validatePurchaseOrder(po({ promisedDeliveryDate: '2026-11-01' }), ctx)).toHaveProperty('promisedDeliveryDate');
    expect(validatePurchaseOrder(po({ orderDate: '2026-02-30' }), ctx)).toHaveProperty('orderDate');
    expect(validatePurchaseOrder(po({ status: 'DRAFT', actualDeliveryDate: '2026-11-25' }), ctx)).toHaveProperty('actualDeliveryDate');
    expect(validatePurchaseOrder(po({ status: 'RECEIVED', originalPromisedDate: '2026-12-10' }), ctx)).toHaveProperty('actualDeliveryDate');
    expect(validatePurchaseOrder(po({ status: 'SUBMITTED' }), ctx)).toHaveProperty('originalPromisedDate');
    expect(validatePurchaseOrder(po({ status: 'CANCELLED' }), ctx)).toHaveProperty('cancelReason');
  });
  it('checks supplier reference, priority, aircraft ref and currency', () => {
    expect(validatePurchaseOrder(po(), { ...ctx, db: { suppliers: [] } })).toHaveProperty('supplierId');
    expect(validatePurchaseOrder(po({ priority: undefined as never }), ctx)).toHaveProperty('priority');
    expect(validatePurchaseOrder(po({ aircraftRef: 'N12345' }), ctx)).toHaveProperty('aircraftRef');
    expect(validatePurchaseOrder(po({ aircraftRef: 'XX-SYN07' }), ctx)).toEqual({});
    expect(validatePurchaseOrder(po({ currency: 'JPY' as never }), ctx)).toHaveProperty('currency');
    expect(validatePurchaseOrder(po({ currency: 'usd' as never }), ctx)).toHaveProperty('currency'); // no upper-casing coercion
  });
});

describe('spare part validation', () => {
  it('accepts a valid part', () => expect(validateSparePart(part(), ctx)).toEqual({}));
  it('serialized parts need S/N and quantity 1', () => {
    const e = validateSparePart(part({ serialNumber: undefined, quantity: 2 }), ctx);
    expect(e.serialNumber).toBe('Serial number required');
    expect(e.quantity).toBe('Quantity must be 1 for serialized items');
    expect(validateSparePart(part({ batchNumber: 'LOT-SYN-202603-07' }), ctx)).toHaveProperty('batchNumber');
  });
  it('S/N is unique per P/N (normalised); same S/N under another P/N is fine', () => {
    const existing = part({ id: 'sp_9' });
    expect(validateSparePart(part({ id: 'new', partNumber: 'syn hp 30421 03'.replace(/ /g, '-'), serialNumber: 'syn-hp-1187' }), { ...ctx, db: { spareParts: [existing] } })).toHaveProperty('serialNumber');
    expect(validateSparePart(part({ id: 'new', partNumber: 'SYN-HP-99999-01' }), { ...ctx, db: { spareParts: [existing] } })).toEqual({});
  });
  it('non-serialized duplicates by P/N + condition + location are rejected', () => {
    const lot = part({ id: 'sp_9', isSerialized: false, serialNumber: undefined, quantity: 10, condition: 'NE', documents: [{ id: 'd', type: 'COC', reference: 'SYN-COC-1' }] });
    expect(validateSparePart({ ...lot, id: 'sp_10' }, { ...ctx, db: { spareParts: [lot] } })).toHaveProperty('partNumber');
  });
  it('enforces SYN- prefix, ATA chapter and dates in documents', () => {
    expect(validateSparePart(part({ partNumber: 'XYZ-12345' }), ctx).partNumber).toBe(SYN_PART_NUMBER_MESSAGE);
    expect(validateSparePart(part({ ataChapter: '2' }), ctx)).toHaveProperty('ataChapter');
    expect(validateSparePart(part({ documents: [{ id: 'd', type: 'FAA_8130_3', reference: 'SYN-8130-1', issueDate: '2026-12-31' }] }), ctx)).toHaveProperty('documents.0.issueDate');
  });
  it('IN_STOCK / RESERVED need a release reference and a stockable condition (FD-6)', () => {
    expect(validateSparePart(part({ documents: [] }), ctx).status).toBe(DOCUMENTS_MISSING_KEEP_QUARANTINE);
    expect(validateSparePart(part({ status: 'RESERVED', documents: [{ id: 'd', type: 'WORK_ORDER', reference: 'SYN-WO-1' }] }), ctx)).toHaveProperty('status');
    expect(validateSparePart(part({ condition: 'AR' }), ctx)).toHaveProperty('condition');
    expect(validateSparePart(part({ status: 'UNSERVICEABLE', condition: 'AR', documents: [] }), ctx)).toEqual({});
  });
  it('quarantine needs a reason; installed needs an aircraft', () => {
    expect(validateSparePart(part({ status: 'QUARANTINE' }), ctx)).toHaveProperty('notes');
    expect(validateSparePart(part({ status: 'QUARANTINE_SUSPECT', notes: 'Suspect paperwork' }), ctx)).toEqual({});
    expect(validateSparePart(part({ status: 'INSTALLED' }), ctx)).toHaveProperty('aircraftRef');
    expect(validateSparePart(part({ status: 'INSTALLED', aircraftRef: 'XX-SYN03' }), ctx)).toEqual({});
  });
});

describe('repair order validation', () => {
  it('accepts a valid draft', () => expect(validateRepairOrder(ro(), ctx)).toEqual({}));
  it('checks SYN prefix, required fields and money', () => {
    const e = validateRepairOrder(ro({ partNumber: 'PQ-12345', serialNumber: '', workscope: '', estimatedCost: -5 }), ctx);
    expect(Object.keys(e).sort()).toEqual(['estimatedCost', 'partNumber', 'serialNumber', 'workscope']);
  });
  it('date chain is ordered', () => {
    const e = validateRepairOrder(ro({ status: 'RETURNED', sentDate: '2026-11-10', vendorReceivedDate: '2026-11-05', completedDate: '2026-11-04', returnedDate: '2026-11-03', finalCost: 1, outcome: 'REPAIRED' }), ctx);
    expect(e).toHaveProperty('vendorReceivedDate');
    expect(e).toHaveProperty('completedDate');
    expect(e).toHaveProperty('returnedDate');
  });
  it('status-dependent required fields', () => {
    expect(validateRepairOrder(ro({ status: 'SENT_TO_VENDOR' }), ctx)).toHaveProperty('sentDate');
    expect(validateRepairOrder(ro({ status: 'QUOTE_APPROVED', sentDate: '2026-11-01', vendorReceivedDate: '2026-11-02' }), ctx)).toHaveProperty('quotedCost');
    expect(validateRepairOrder(ro({ status: 'BER' }), ctx)).toHaveProperty('closeReason');
    expect(validateRepairOrder(ro({ status: 'COMPLETED', sentDate: '2026-11-01', vendorReceivedDate: '2026-11-02' }), ctx)).toHaveProperty('completedDate');
  });
  it('warranty is a boolean flag, not an outcome', () => {
    expect(validateRepairOrder(ro({ isWarrantyClaim: true }), ctx)).toEqual({});
    expect(validateRepairOrder(ro({ outcome: 'WARRANTY' as never }), ctx)).toHaveProperty('outcome');
  });
  it('vendor reference checked against suppliers', () => {
    expect(validateRepairOrder(ro(), { ...ctx, db: { suppliers: [supplier()] } })).toHaveProperty('vendorId');
  });
});

describe('shipment validation', () => {
  it('accepts a valid shipment; tracking number rule', () => {
    expect(validateShipment(shipment(), ctx)).toEqual({});
    expect(validateShipment(shipment({ trackingNumber: 'ab' }), ctx)).toHaveProperty('trackingNumber');
    expect(validateShipment(shipment({ trackingNumber: 'abc def' }), ctx)).toHaveProperty('trackingNumber');
    expect(validateShipment(shipment({ trackingNumber: '000-SYN00101' }), ctx)).toEqual({});
    expect(validateShipment(shipment({ trackingNumber: undefined, status: 'BOOKED' }), ctx)).toEqual({});
    expect(validateShipment(shipment({ trackingNumber: undefined, status: 'IN_TRANSIT' }), ctx)).toHaveProperty('trackingNumber');
  });
  it('origin must differ, dates ordered, link rules', () => {
    expect(validateShipment(shipment({ destination: 'frankfurt (fra)' }), ctx)).toHaveProperty('destination');
    expect(validateShipment(shipment({ expectedDeliveryDate: '2026-11-01' }), ctx)).toHaveProperty('expectedDeliveryDate');
    expect(validateShipment(shipment({ purchaseOrderId: 'p', repairOrderId: 'r' }), ctx)).toHaveProperty('repairOrderId');
    expect(validateShipment(shipment({ direction: 'OUTBOUND', purchaseOrderId: 'p' }), ctx)).toHaveProperty('purchaseOrderId');
    expect(validateShipment(shipment({ direction: 'OUTBOUND', repairOrderId: 'r' }), ctx)).toEqual({});
    expect(validateShipment(shipment({ direction: 'INBOUND', repairOrderId: 'r' }), ctx)).toEqual({});
  });
  it('customs invariants: HELD iff CUSTOMS_HOLD, reason required, delivered needs RELEASED', () => {
    expect(validateShipment(shipment({ status: 'CUSTOMS_HOLD', customsStatus: 'PENDING' }), ctx)).toHaveProperty('customsStatus');
    expect(validateShipment(shipment({ status: 'AT_CUSTOMS', customsStatus: 'HELD', customsHoldReason: 'x' }), ctx)).toHaveProperty('customsStatus');
    expect(validateShipment(shipment({ status: 'CUSTOMS_HOLD', customsStatus: 'HELD' }), ctx)).toHaveProperty('customsHoldReason');
    expect(validateShipment(shipment({ status: 'CUSTOMS_HOLD', customsStatus: 'HELD', customsHoldReason: 'Invoice query', customsHeldAt: '2026-11-28T10:00:00.000Z' }), ctx)).toEqual({});
    expect(validateShipment(shipment({ status: 'DELIVERED', actualDeliveryDate: '2026-12-01', customsStatus: 'PENDING' }), ctx)).toHaveProperty('customsStatus');
    expect(validateShipment(shipment({ customsStatus: 'NOT_REQUIRED' }), ctx)).toHaveProperty('customsStatus');
    expect(validateShipment(shipment({ status: 'DELIVERED', customsStatus: 'RELEASED' }), ctx)).toHaveProperty('actualDeliveryDate');
  });
});

describe('normalisation', () => {
  it('trims, drops empties and unknown keys, upper-cases P/N and tracking, rounds money', () => {
    const polluted = JSON.parse('{"__proto__":{"admin":true},"constructor":"x","evil":1,"id":"s","number":" SH-26-0001 ","trackingNumber":" abc-123 ","notes":"  ","declaredValue":10.456,"carrier":null}');
    const n = normalizeRecord('shipments', polluted);
    expect(n).toEqual({ id: 's', number: 'SH-26-0001', trackingNumber: 'ABC-123', declaredValue: 10.46 });
    expect(({} as Record<string, unknown>).admin).toBeUndefined();
    const lines = normalizeRecord('purchaseOrders', { lines: [{ id: 'a', partNumber: ' syn-abc ', description: ' d ', quantity: 1, unitPrice: 2, condition: 'NE', extra: 1 }] });
    expect(lines.lines).toEqual([{ id: 'a', partNumber: 'SYN-ABC', description: 'd', quantity: 1, unitPrice: 2, condition: 'NE' }]);
  });
});

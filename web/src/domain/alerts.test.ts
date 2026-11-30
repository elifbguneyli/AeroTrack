import { describe, expect, it } from 'vitest';
import { computeAlerts } from './alerts';
import { po, ro, shipment, TODAY } from './fixtures.test-util';
import type { Alert } from './types';

const db = (o: Partial<Parameters<typeof computeAlerts>[0]> = {}) => ({ purchaseOrders: [], repairOrders: [], shipments: [], ...o });
const one = (a: Alert[], type: string) => a.find((x) => x.type === type);

describe('computeAlerts', () => {
  it('V1-AL-01/02: overdue PO severity by priority', () => {
    const a = computeAlerts(
      db({
        purchaseOrders: [
          po({ id: 'a', number: 'PO-26-0001', status: 'ACKNOWLEDGED', priority: 'AOG', promisedDeliveryDate: '2026-11-27' }),
          po({ id: 'b', number: 'PO-26-0002', status: 'SUBMITTED', priority: 'ROUTINE', promisedDeliveryDate: '2026-11-27' }),
          po({ id: 'c', number: 'PO-26-0003', status: 'SHIPPED', priority: 'CRITICAL', promisedDeliveryDate: '2026-11-27' }),
        ],
      }),
      TODAY,
    );
    const by = Object.fromEntries(a.map((x) => [x.entityLabel, x]));
    expect(by['PO-26-0001']).toMatchObject({ rule: 'V1-AL-01', severity: 'CRITICAL', daysOverdue: 3, title: 'PO-26-0001 is 3 days past the promised date' });
    expect(by['PO-26-0002']).toMatchObject({ rule: 'V1-AL-02', severity: 'WARNING' });
    expect(by['PO-26-0003']?.severity).toBe('CRITICAL');
  });
  it('V1-AL-04: upcoming PO within 7 days; AOG/CRITICAL escalate to warning', () => {
    const a = computeAlerts(
      db({
        purchaseOrders: [
          po({ id: 'a', status: 'SUBMITTED', promisedDeliveryDate: '2026-12-04' }),
          po({ id: 'b', number: 'PO-26-0002', status: 'SUBMITTED', priority: 'AOG', promisedDeliveryDate: '2026-11-30' }),
          po({ id: 'c', number: 'PO-26-0003', status: 'SUBMITTED', promisedDeliveryDate: '2026-12-08' }),
        ],
      }),
      TODAY,
    );
    expect(a).toHaveLength(2);
    expect(a.find((x) => x.id === 'PO_DUE_SOON:a')).toMatchObject({ rule: 'V1-AL-04', severity: 'INFO', daysUntil: 4 });
    expect(a.find((x) => x.id === 'PO_DUE_SOON:b')).toMatchObject({ severity: 'WARNING', daysUntil: 0 });
  });
  it('no alerts for draft, received, closed or cancelled POs', () => {
    const late = { promisedDeliveryDate: '2026-11-01' };
    const a = computeAlerts(db({ purchaseOrders: (['DRAFT', 'RECEIVED', 'CLOSED', 'CANCELLED'] as const).map((s, i) => po({ id: `p${i}`, status: s, ...late })) }), TODAY);
    expect(a).toEqual([]);
  });
  it('V1-AL-03/05: RO delayed is critical beyond 7 days; due soon is info', () => {
    const a = computeAlerts(
      db({
        repairOrders: [
          ro({ id: 'a', status: 'IN_REPAIR', expectedCompletionDate: '2026-11-20' }),
          ro({ id: 'b', number: 'RO-26-0002', status: 'AWAITING_PARTS', expectedCompletionDate: '2026-11-23' }),
          ro({ id: 'c', number: 'RO-26-0003', status: 'IN_REPAIR', expectedCompletionDate: '2026-12-05' }),
          ro({ id: 'd', number: 'RO-26-0004', status: 'COMPLETED', expectedCompletionDate: '2026-11-01' }),
        ],
      }),
      TODAY,
    );
    expect(a.find((x) => x.id === 'RO_OVERDUE:a')).toMatchObject({ rule: 'V1-AL-03', severity: 'CRITICAL', daysOverdue: 10 });
    expect(a.find((x) => x.id === 'RO_OVERDUE:b')).toMatchObject({ severity: 'WARNING', daysOverdue: 7 });
    expect(a.find((x) => x.id === 'RO_DUE_SOON:c')).toMatchObject({ rule: 'V1-AL-05', severity: 'INFO', daysUntil: 5 });
    expect(a.some((x) => x.entityId === 'd')).toBe(false);
  });
  it('V1-AL-09: quote waiting 2+ days', () => {
    const a = computeAlerts(db({ repairOrders: [ro({ status: 'UNDER_EVALUATION', quoteReceivedDate: '2026-11-26', expectedCompletionDate: '2026-12-20' })] }), TODAY);
    expect(one(a, 'RO_QUOTE_PENDING')).toMatchObject({ rule: 'V1-AL-09', severity: 'WARNING', dueDate: '2026-11-28', daysOverdue: 2 });
    const fresh = computeAlerts(db({ repairOrders: [ro({ status: 'UNDER_EVALUATION', quoteReceivedDate: '2026-11-29', expectedCompletionDate: '2026-12-20' })] }), TODAY);
    expect(one(fresh, 'RO_QUOTE_PENDING')).toBeUndefined();
  });
  it('V1-AL-06/07: shipment overdue (critical on hold/exception) and upcoming', () => {
    const a = computeAlerts(
      db({
        shipments: [
          shipment({ id: 'a', number: 'SH-26-0001', status: 'IN_TRANSIT', expectedDeliveryDate: '2026-11-28' }),
          shipment({ id: 'b', number: 'SH-26-0002', status: 'EXCEPTION', exceptionNote: 'x', expectedDeliveryDate: '2026-11-29' }),
          shipment({ id: 'c', number: 'SH-26-0003', status: 'BOOKED', expectedDeliveryDate: '2026-12-03' }),
          shipment({ id: 'd', number: 'SH-26-0004', status: 'DELIVERED', actualDeliveryDate: '2026-11-25', expectedDeliveryDate: '2026-11-20', customsStatus: 'RELEASED' }),
        ],
      }),
      TODAY,
    );
    expect(a.find((x) => x.id === 'SHIPMENT_OVERDUE:a')).toMatchObject({ rule: 'V1-AL-06', severity: 'WARNING', daysOverdue: 2 });
    expect(a.find((x) => x.id === 'SHIPMENT_OVERDUE:b')?.severity).toBe('CRITICAL');
    expect(a.find((x) => x.id === 'SHIPMENT_DUE_SOON:c')).toMatchObject({ rule: 'V1-AL-07', severity: 'INFO', daysUntil: 3 });
    expect(a.some((x) => x.entityId === 'd')).toBe(false);
  });
  it('V1-AL-08: customs hold warning, critical after 3 days', () => {
    const hold = (heldAt: string) => shipment({ status: 'CUSTOMS_HOLD', customsStatus: 'HELD', customsHoldReason: 'Query', customsHeldAt: heldAt, expectedDeliveryDate: '2026-12-10' });
    expect(one(computeAlerts(db({ shipments: [hold('2026-11-27T10:00:00.000Z')] }), TODAY), 'CUSTOMS_HOLD')?.severity).toBe('WARNING'); // exactly 3 d
    expect(one(computeAlerts(db({ shipments: [hold('2026-11-26T10:00:00.000Z')] }), TODAY), 'CUSTOMS_HOLD')).toMatchObject({ severity: 'CRITICAL', rule: 'V1-AL-08' });
  });
  it('sorts by severity, then days overdue desc, then due date', () => {
    const a = computeAlerts(
      db({
        purchaseOrders: [
          po({ id: 'i', number: 'PO-26-0009', status: 'SUBMITTED', promisedDeliveryDate: '2026-12-02' }),
          po({ id: 'w', number: 'PO-26-0008', status: 'SUBMITTED', promisedDeliveryDate: '2026-11-25' }),
          po({ id: 'c1', number: 'PO-26-0007', status: 'SUBMITTED', priority: 'AOG', promisedDeliveryDate: '2026-11-29' }),
          po({ id: 'c2', number: 'PO-26-0006', status: 'SUBMITTED', priority: 'AOG', promisedDeliveryDate: '2026-11-20' }),
        ],
      }),
      TODAY,
    );
    expect(a.map((x) => x.entityId)).toEqual(['c2', 'c1', 'w', 'i']);
  });
  it('one alert per rule and record; ids are stable', () => {
    const input = db({ purchaseOrders: [po({ status: 'SUBMITTED', promisedDeliveryDate: '2026-11-20' })] });
    expect(computeAlerts(input, TODAY).map((x) => x.id)).toEqual(['PO_OVERDUE:po_1']);
    expect(computeAlerts(input, TODAY)).toEqual(computeAlerts(input, TODAY));
  });
});

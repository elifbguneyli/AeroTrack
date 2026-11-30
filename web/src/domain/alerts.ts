/**
 * Alerts (V1-AL-01..09) are derived on read, never stored. Window: ADR-0004 D4 (7 days).
 * Sorted by severity (critical, warning, info), then days overdue (desc), then due date (asc).
 */
import { daysBetween, addDays } from './dates';
import { QUOTE_PENDING_DAYS, RO_CRITICAL_DAYS_LATE } from './constants';
import {
  customsHoldDays,
  isCustomsHoldCritical,
  isPoOverdue,
  isPoUpcoming,
  isQuotePending,
  isRoDelayed,
  isRoUpcoming,
  isShipmentOverdue,
  isShipmentUpcoming,
  poDaysOverdue,
  roDaysLate,
  shipmentDaysOverdue,
} from './rules';
import type { Alert, AlertSeverity, DbData, IsoDate } from './types';

const SEVERITY_ORDER: Record<AlertSeverity, number> = { CRITICAL: 0, WARNING: 1, INFO: 2 };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function computeAlerts(db: Pick<DbData, 'purchaseOrders' | 'repairOrders' | 'shipments'>, today: IsoDate): Alert[] {
  const out: Alert[] = [];

  for (const po of db.purchaseOrders) {
    const base = { entity: 'PURCHASE_ORDER' as const, entityId: po.id, entityLabel: po.number, dueDate: po.promisedDeliveryDate };
    if (isPoOverdue(po, today)) {
      const n = poDaysOverdue(po, today);
      const urgent = po.priority === 'AOG' || po.priority === 'CRITICAL';
      out.push({
        ...base,
        id: `PO_OVERDUE:${po.id}`,
        rule: urgent ? 'V1-AL-01' : 'V1-AL-02',
        type: 'PO_OVERDUE',
        severity: urgent ? 'CRITICAL' : 'WARNING',
        title: `${po.number} is ${plural(n, 'day')} past the promised date`,
        daysOverdue: n,
      });
    } else if (isPoUpcoming(po, today)) {
      const n = daysBetween(today, po.promisedDeliveryDate);
      const urgent = po.priority === 'AOG' || po.priority === 'CRITICAL';
      out.push({
        ...base,
        id: `PO_DUE_SOON:${po.id}`,
        rule: 'V1-AL-04',
        type: 'PO_DUE_SOON',
        severity: urgent ? 'WARNING' : 'INFO',
        title: n === 0 ? `${po.number} is due today` : `${po.number} is due in ${plural(n, 'day')}`,
        daysUntil: n,
      });
    }
  }

  for (const ro of db.repairOrders) {
    const base = { entity: 'REPAIR_ORDER' as const, entityId: ro.id, entityLabel: ro.number, dueDate: ro.expectedCompletionDate };
    if (isRoDelayed(ro, today)) {
      const n = roDaysLate(ro, today);
      out.push({
        ...base,
        id: `RO_OVERDUE:${ro.id}`,
        rule: 'V1-AL-03',
        type: 'RO_OVERDUE',
        severity: n > RO_CRITICAL_DAYS_LATE ? 'CRITICAL' : 'WARNING',
        title: `${ro.number} is ${plural(n, 'day')} past the expected completion`,
        daysOverdue: n,
      });
    } else if (isRoUpcoming(ro, today)) {
      const n = daysBetween(today, ro.expectedCompletionDate);
      out.push({
        ...base,
        id: `RO_DUE_SOON:${ro.id}`,
        rule: 'V1-AL-05',
        type: 'RO_DUE_SOON',
        severity: 'INFO',
        title: n === 0 ? `${ro.number} is expected today` : `${ro.number} is expected in ${plural(n, 'day')}`,
        daysUntil: n,
      });
    }
    if (isQuotePending(ro, today)) {
      const due = addDays(ro.quoteReceivedDate as string, QUOTE_PENDING_DAYS);
      const waited = daysBetween(ro.quoteReceivedDate as string, today);
      out.push({
        id: `RO_QUOTE_PENDING:${ro.id}`,
        rule: 'V1-AL-09',
        type: 'RO_QUOTE_PENDING',
        severity: 'WARNING',
        entity: 'REPAIR_ORDER',
        entityId: ro.id,
        entityLabel: ro.number,
        title: `${ro.number} quote has been waiting for a decision for ${plural(waited, 'day')}`,
        dueDate: due,
        ...(today > due ? { daysOverdue: daysBetween(due, today) } : { daysUntil: 0 }),
      });
    }
  }

  for (const s of db.shipments) {
    const base = { entity: 'SHIPMENT' as const, entityId: s.id, entityLabel: s.number, dueDate: s.expectedDeliveryDate };
    if (isShipmentOverdue(s, today)) {
      const n = shipmentDaysOverdue(s, today);
      out.push({
        ...base,
        id: `SHIPMENT_OVERDUE:${s.id}`,
        rule: 'V1-AL-06',
        type: 'SHIPMENT_OVERDUE',
        severity: s.status === 'CUSTOMS_HOLD' || s.status === 'EXCEPTION' ? 'CRITICAL' : 'WARNING',
        title: `${s.number} is ${plural(n, 'day')} past the expected delivery`,
        daysOverdue: n,
      });
    } else if (isShipmentUpcoming(s, today)) {
      const n = daysBetween(today, s.expectedDeliveryDate);
      out.push({
        ...base,
        id: `SHIPMENT_DUE_SOON:${s.id}`,
        rule: 'V1-AL-07',
        type: 'SHIPMENT_DUE_SOON',
        severity: 'INFO',
        title: n === 0 ? `${s.number} is expected today` : `${s.number} is expected in ${plural(n, 'day')}`,
        daysUntil: n,
      });
    }
    if (s.status === 'CUSTOMS_HOLD') {
      const held = customsHoldDays(s, today);
      out.push({
        ...base,
        id: `CUSTOMS_HOLD:${s.id}`,
        rule: 'V1-AL-08',
        type: 'CUSTOMS_HOLD',
        severity: isCustomsHoldCritical(s, today) ? 'CRITICAL' : 'WARNING',
        title: `${s.number} has been on customs hold for ${plural(held, 'day')}`,
        ...(today > s.expectedDeliveryDate
          ? { daysOverdue: daysBetween(s.expectedDeliveryDate, today) }
          : { daysUntil: daysBetween(today, s.expectedDeliveryDate) }),
      });
    }
  }

  return out.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      (b.daysOverdue ?? 0) - (a.daysOverdue ?? 0) ||
      a.dueDate.localeCompare(b.dueDate) ||
      a.id.localeCompare(b.id),
  );
}

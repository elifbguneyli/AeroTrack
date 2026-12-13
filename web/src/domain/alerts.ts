/**
 * Alerts (V1-AL-01..09) are derived on read, never stored. Window: ADR-0004 D4 (7 days).
 * Sorted by severity (critical, warning, info), then days overdue (desc), then due date (asc).
 */
import { daysBetween, addDays } from './dates';
import { QUOTE_PENDING_DAYS, RO_CRITICAL_DAYS_LATE } from './constants';
import { holidayWarnings, type HolidayAdvisories, type HolidayCheck, type HolidayData } from './holidays';
import {
  customsHoldDays,
  isCustomsHoldCritical,
  isPoOverdue,
  isPoUpcoming,
  isQuotePending,
  isRoDelayed,
  isRoOpen,
  isRoUpcoming,
  isShipmentOverdue,
  isShipmentUpcoming,
  poDaysOverdue,
  roDaysLate,
  shipmentDaysOverdue,
} from './rules';
import type { Alert, AlertSeverity, CountryCode, DbData, DbSettings, IsoDate } from './types';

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

/**
 * Holiday advisories (ADR-0011 D6, OD-6), derived on read from stored inputs plus the holiday cache; never stored and
 * kept apart from `computeAlerts` and from recorded delay reasons. Pure: `data` is whatever the integration layer holds.
 * Countries: PO promised date -> supplier country and `settings.homeCountry` (receiving side); RO expected completion ->
 * vendor country; shipment ship date -> origin country, expected delivery -> destination country, each falling back to
 * `homeCountry` on the home side of the movement (INBOUND destination, OUTBOUND origin). Closed records are skipped.
 */
export function computeHolidayAdvisories(
  db: Pick<DbData, 'suppliers' | 'purchaseOrders' | 'repairOrders' | 'shipments'>,
  settings: DbSettings | undefined,
  data: HolidayData,
  today: IsoDate,
): HolidayAdvisories {
  const home = settings?.homeCountry;
  const countryOf = (supplierId: string): CountryCode | undefined => db.suppliers.find((s) => s.id === supplierId)?.country;
  const checks: HolidayCheck[] = [];
  for (const po of db.purchaseOrders) {
    if (po.status === 'RECEIVED' || po.status === 'CLOSED' || po.status === 'CANCELLED') continue;
    const base = { entity: 'PURCHASE_ORDER' as const, entityId: po.id, entityLabel: po.number, field: 'promisedDeliveryDate' as const, date: po.promisedDeliveryDate, priority: po.priority };
    const sup = countryOf(po.supplierId);
    if (sup) checks.push({ ...base, country: sup });
    if (home && home !== sup) checks.push({ ...base, country: home });
  }
  for (const ro of db.repairOrders) {
    if (!isRoOpen(ro) || ro.status === 'COMPLETED') continue;
    const country = countryOf(ro.vendorId);
    if (country) {
      checks.push({
        entity: 'REPAIR_ORDER',
        entityId: ro.id,
        entityLabel: ro.number,
        field: 'expectedCompletionDate',
        date: ro.expectedCompletionDate,
        country,
        priority: ro.priority,
        ...(ro.sentDate ? { windowStart: ro.sentDate } : {}),
      });
    }
  }
  for (const s of db.shipments) {
    if (s.status === 'DELIVERED' || s.status === 'CANCELLED') continue;
    const origin = s.originCountry ?? (s.direction === 'OUTBOUND' ? home : undefined);
    const destination = s.destinationCountry ?? (s.direction === 'INBOUND' ? home : undefined);
    const base = { entity: 'SHIPMENT' as const, entityId: s.id, entityLabel: s.number };
    if (origin) checks.push({ ...base, field: 'shipDate', date: s.shipDate, country: origin });
    if (destination) checks.push({ ...base, field: 'expectedDeliveryDate', date: s.expectedDeliveryDate, country: destination, windowStart: s.shipDate });
  }
  return holidayWarnings(checks, data, today);
}

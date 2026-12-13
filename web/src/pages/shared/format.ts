import type { StatusTone } from '../../components/StatusBadge';
import type {
  AlertSeverity,
  CustomsStatus,
  EntityType,
  PartStatus,
  PoStatus,
  Priority,
  RoStatus,
  ShipmentStatus,
  SupplierApprovalStatus,
} from '../../domain/types';

/** Money is always shown with its currency code (UI conventions). */
export function fmtMoney(n: number | undefined, currency = 'USD'): string {
  return n === undefined ? '—' : `${currency} ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
export const fmtDate = (d: string | undefined): string => d ?? '—';

export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong';
}

/** Blank string -> undefined (so the store clears or omits the field). */
export function str(s: string): string | undefined {
  const t = s.trim();
  return t === '' ? undefined : t;
}
/** Blank -> undefined; otherwise a number (NaN stays NaN so the validator reports it). */
export function num(s: string): number | undefined {
  const t = s.trim();
  return t === '' ? undefined : Number(t);
}

export const PO_TONE: Record<PoStatus, StatusTone> = {
  DRAFT: 'neutral', SUBMITTED: 'info', ACKNOWLEDGED: 'info', SHIPPED: 'info', RECEIVED: 'success', CLOSED: 'success', CANCELLED: 'neutral',
};
export const RO_TONE: Record<RoStatus, StatusTone> = {
  DRAFT: 'neutral', SENT_TO_VENDOR: 'info', RECEIVED_BY_VENDOR: 'info', UNDER_EVALUATION: 'warning', QUOTE_APPROVED: 'info',
  IN_REPAIR: 'info', AWAITING_PARTS: 'warning', COMPLETED: 'success', RETURNED: 'success', RETURNED_AS_IS: 'neutral',
  BER: 'danger', SCRAPPED: 'danger', CANCELLED: 'neutral',
};
export const SHIPMENT_TONE: Record<ShipmentStatus, StatusTone> = {
  BOOKED: 'neutral', IN_TRANSIT: 'info', AT_CUSTOMS: 'warning', CUSTOMS_HOLD: 'danger', EXCEPTION: 'danger', DELIVERED: 'success', CANCELLED: 'neutral',
};
export const PART_TONE: Record<PartStatus, StatusTone> = {
  IN_STOCK: 'success', RESERVED: 'info', INSTALLED: 'neutral', UNSERVICEABLE: 'warning', AT_REPAIR: 'info',
  QUARANTINE: 'warning', QUARANTINE_SUSPECT: 'danger', SCRAPPED: 'neutral',
};
export const APPROVAL_TONE: Record<SupplierApprovalStatus, StatusTone> = {
  APPROVED: 'success', PENDING: 'warning', CONDITIONAL: 'warning', SUSPENDED: 'danger', DISQUALIFIED: 'danger',
};
export const PRIORITY_TONE: Record<Priority, StatusTone> = { AOG: 'danger', CRITICAL: 'warning', ROUTINE: 'neutral' };
export const CUSTOMS_TONE: Record<CustomsStatus, StatusTone> = { NOT_REQUIRED: 'neutral', PENDING: 'info', HELD: 'danger', RELEASED: 'success' };
export const SEVERITY_TONE: Record<AlertSeverity, StatusTone> = { CRITICAL: 'danger', WARNING: 'warning', INFO: 'info' };

/** Route of a record's detail view (alerts and cross-links use this). */
export function entityPath(entity: EntityType, id: string): string {
  const base: Record<EntityType, string> = {
    SUPPLIER: '/suppliers',
    PURCHASE_ORDER: '/procurement',
    SPARE_PART: '/parts',
    REPAIR_ORDER: '/repairs',
    SHIPMENT: '/logistics',
  };
  return `${base[entity]}/${id}`;
}

export const options = <T extends string>(values: readonly T[], labels: Record<T, string>) =>
  values.map((v) => ({ value: v, label: labels[v] }));

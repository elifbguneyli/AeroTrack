/**
 * Derived values and business rules (pure; "today" is always a parameter).
 * V1-BR-02/03 PO overdue/upcoming, V1-BR-12 RO delayed, V1-BR-14 TAT, V1-BR-32 shipment overdue,
 * V1-BR-34 checklist, V1-BR-46 documents indicator, V1-BR-61/62 delete guards, V1-BR-20 supplier block.
 */
import { addDays, daysBetween } from './dates';
import { CHECKLIST_COMPLETE_LABEL, CHECKLIST_INCOMPLETE_LABEL } from './labels';
import {
  CUSTOMS_HOLD_CRITICAL_DAYS,
  DUE_SOON_DAYS,
  OTD_TOLERANCE_DAYS,
  QUOTE_PENDING_DAYS,
  REQUIRED_CHECKLIST_ITEMS,
} from './constants';
import {
  RO_TERMINAL_STATUSES,
  type DbData,
  type ConditionCode,
  type DocumentStatus,
  type DocumentType,
  type RepairOutcome,
  type IsoDate,
  type PoStatus,
  type PurchaseOrder,
  type PurchaseOrderLine,
  type RepairOrder,
  type RoStatus,
  type Shipment,
  type SparePart,
  type Supplier,
} from './types';

export { addDays, daysBetween } from './dates';

// ------------------------------------------------------------ numbers
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
export function lineTotal(line: Pick<PurchaseOrderLine, 'quantity' | 'unitPrice'>): number {
  return round2(line.quantity * line.unitPrice);
}
/** PO total = sum of line totals + shipping (never stored). */
export function poTotal(po: Pick<PurchaseOrder, 'lines' | 'shippingCost'>): number {
  return round2(po.lines.reduce((sum, l) => sum + lineTotal(l), 0) + (po.shippingCost ?? 0));
}

/** Normalised search key: upper-case, no spaces or dashes (FR-MD-02). */
export function pnKey(value: string): string {
  return value.toUpperCase().replace(/[\s-]/g, '');
}
export const snKey = pnKey;

// ------------------------------------------------------------ parts
/** Release-document types that make a part "Documents complete" (FD-3). COC additionally counts for non-serialized parts. */
export const RELEASE_DOCUMENT_TYPES: readonly DocumentType[] = ['FAA_8130_3', 'EASA_FORM_1', 'OTHER_CAA_RELEASE'];
/** Condition codes allowed for IN_STOCK / RESERVED stock (FD-6). */
export const STOCKABLE_CONDITIONS: readonly ConditionCode[] = ['NE', 'NS', 'FN', 'OH', 'SV', 'RP', 'IT'];
/** Outcomes the user may choose on `complete`. */
export const COMPLETE_OUTCOMES: readonly RepairOutcome[] = ['REPAIRED', 'OVERHAULED', 'INSPECTED_TESTED', 'MODIFIED', 'NFF'];

/** Data-completeness indicator only (FD-3): a numbered release reference is recorded. */
export function partDocumentStatus(part: Pick<SparePart, 'documents' | 'isSerialized'>): DocumentStatus {
  const ok = part.documents.some(
    (d) =>
      d.reference.trim().length > 0 &&
      (RELEASE_DOCUMENT_TYPES.includes(d.type) || (!part.isSerialized && d.type === 'COC')),
  );
  return ok ? 'DOCUMENTS_COMPLETE' : 'DOCUMENTS_MISSING';
}

// ------------------------------------------------------------ purchase orders
export const PO_OPEN_DELIVERY_STATUSES: readonly PoStatus[] = ['SUBMITTED', 'ACKNOWLEDGED', 'SHIPPED'];
export const PO_COMPLETED_STATUSES: readonly PoStatus[] = ['RECEIVED', 'CLOSED'];

export function isPoAwaitingDelivery(po: Pick<PurchaseOrder, 'status'>): boolean {
  return PO_OPEN_DELIVERY_STATUSES.includes(po.status);
}
export function isPoOverdue(po: Pick<PurchaseOrder, 'status' | 'promisedDeliveryDate'>, today: IsoDate): boolean {
  return isPoAwaitingDelivery(po) && po.promisedDeliveryDate < today;
}
export function poDaysOverdue(po: Pick<PurchaseOrder, 'status' | 'promisedDeliveryDate'>, today: IsoDate): number {
  return isPoOverdue(po, today) ? daysBetween(po.promisedDeliveryDate, today) : 0;
}
export function isPoUpcoming(po: Pick<PurchaseOrder, 'status' | 'promisedDeliveryDate'>, today: IsoDate): boolean {
  return isPoAwaitingDelivery(po) && po.promisedDeliveryDate >= today && po.promisedDeliveryDate <= addDays(today, DUE_SOON_DAYS);
}
/** Supplier OTD: RECEIVED/CLOSED POs only; compares to originalPromisedDate with tolerance by priority. */
export function isPoOnTime(po: PurchaseOrder): boolean | undefined {
  if (!PO_COMPLETED_STATUSES.includes(po.status) || !po.actualDeliveryDate) return undefined;
  const promised = po.originalPromisedDate ?? po.promisedDeliveryDate;
  return po.actualDeliveryDate <= addDays(promised, OTD_TOLERANCE_DAYS[po.priority]);
}

// ------------------------------------------------------------ repair orders
/** Statuses in which an RO is in the vendor/repair pipeline (draft excluded). */
export const RO_ACTIVE_STATUSES: readonly RoStatus[] = [
  'SENT_TO_VENDOR',
  'RECEIVED_BY_VENDOR',
  'UNDER_EVALUATION',
  'QUOTE_APPROVED',
  'IN_REPAIR',
  'AWAITING_PARTS',
];
/** "Open" for the dashboard: not RETURNED / BER / SCRAPPED / CANCELLED (COMPLETED is still open). */
export const RO_OPEN_STATUSES: readonly RoStatus[] = ['DRAFT', ...RO_ACTIVE_STATUSES, 'COMPLETED'];

export function isRoOpen(ro: Pick<RepairOrder, 'status'>): boolean {
  return RO_OPEN_STATUSES.includes(ro.status);
}
export function isRoDelayed(ro: Pick<RepairOrder, 'status' | 'expectedCompletionDate'>, today: IsoDate): boolean {
  return RO_ACTIVE_STATUSES.includes(ro.status) && ro.expectedCompletionDate < today;
}
export function roDaysLate(ro: Pick<RepairOrder, 'status' | 'expectedCompletionDate'>, today: IsoDate): number {
  return isRoDelayed(ro, today) ? daysBetween(ro.expectedCompletionDate, today) : 0;
}
export function isRoUpcoming(ro: Pick<RepairOrder, 'status' | 'expectedCompletionDate'>, today: IsoDate): boolean {
  return (
    RO_ACTIVE_STATUSES.includes(ro.status) &&
    ro.expectedCompletionDate >= today &&
    ro.expectedCompletionDate <= addDays(today, DUE_SOON_DAYS)
  );
}
/** Derived "quote pending decision" flag (V1-AL-09): quote recorded in UNDER_EVALUATION, not yet approved. */
export function isQuoteRecorded(ro: Pick<RepairOrder, 'status' | 'quoteReceivedDate'>): boolean {
  return ro.status === 'UNDER_EVALUATION' && !!ro.quoteReceivedDate;
}
export function isQuotePending(ro: Pick<RepairOrder, 'status' | 'quoteReceivedDate'>, today: IsoDate): boolean {
  return isQuoteRecorded(ro) && daysBetween(ro.quoteReceivedDate as string, today) >= QUOTE_PENDING_DAYS;
}
/**
 * Quote above the estimate / NTE: UI warning only. Compared only within the RO's own currency; an estimate of 0 means
 * "cleared" (the currency changed with the quote, schema v2) and skips the check.
 */
export function quoteExceedsEstimate(ro: Pick<RepairOrder, 'quotedCost' | 'estimatedCost'>): boolean {
  return ro.quotedCost !== undefined && ro.estimatedCost > 0 && ro.quotedCost > ro.estimatedCost;
}
/** BER suggestion (never automatic): quote >= percent of reference value. */
export function isBerSuggested(quotedCost: number | undefined, referenceValue: number, percent = 70): boolean {
  return quotedCost !== undefined && referenceValue > 0 && quotedCost >= (referenceValue * percent) / 100;
}

/** Shop TAT = completedDate - vendorReceivedDate (calendar days). */
export function shopTatDays(ro: Pick<RepairOrder, 'completedDate' | 'vendorReceivedDate'>): number | undefined {
  return ro.completedDate && ro.vendorReceivedDate ? daysBetween(ro.vendorReceivedDate, ro.completedDate) : undefined;
}
/** Days between quote received and quote approved (customer delay window). */
export function customerDelayDays(ro: Pick<RepairOrder, 'quoteReceivedDate' | 'quoteApprovedDate'>): number | undefined {
  return ro.quoteReceivedDate && ro.quoteApprovedDate ? daysBetween(ro.quoteReceivedDate, ro.quoteApprovedDate) : undefined;
}
/** Shop TAT excluding customer delay (docs/11); equals shop TAT when no quote dates. */
export function shopTatExclDelayDays(
  ro: Pick<RepairOrder, 'completedDate' | 'vendorReceivedDate' | 'quoteReceivedDate' | 'quoteApprovedDate'>,
): number | undefined {
  const shop = shopTatDays(ro);
  return shop === undefined ? undefined : shop - (customerDelayDays(ro) ?? 0);
}
/** Dashboard "Avg repair TAT" basis (D6): returnedDate - sentDate. */
export function repairTatDays(ro: Pick<RepairOrder, 'sentDate' | 'returnedDate'>): number | undefined {
  return ro.sentDate && ro.returnedDate ? daysBetween(ro.sentDate, ro.returnedDate) : undefined;
}
/** Total TAT: from removalDate when present, else sentDate, to returnedDate. */
export function totalTatDays(
  ro: Pick<RepairOrder, 'removalDate' | 'sentDate' | 'returnedDate'>,
): { days: number; from: 'removal' | 'sent' } | undefined {
  if (!ro.returnedDate) return undefined;
  if (ro.removalDate) return { days: daysBetween(ro.removalDate, ro.returnedDate), from: 'removal' };
  if (ro.sentDate) return { days: daysBetween(ro.sentDate, ro.returnedDate), from: 'sent' };
  return undefined;
}

// ------------------------------------------------------------ shipments
export function isShipmentOpen(s: Pick<Shipment, 'status'>): boolean {
  return s.status !== 'DELIVERED' && s.status !== 'CANCELLED';
}
export function isShipmentOverdue(s: Pick<Shipment, 'status' | 'expectedDeliveryDate'>, today: IsoDate): boolean {
  return isShipmentOpen(s) && s.expectedDeliveryDate < today;
}
export function shipmentDaysOverdue(s: Pick<Shipment, 'status' | 'expectedDeliveryDate'>, today: IsoDate): number {
  return isShipmentOverdue(s, today) ? daysBetween(s.expectedDeliveryDate, today) : 0;
}
export function isShipmentUpcoming(s: Pick<Shipment, 'status' | 'expectedDeliveryDate'>, today: IsoDate): boolean {
  return isShipmentOpen(s) && s.expectedDeliveryDate >= today && s.expectedDeliveryDate <= addDays(today, DUE_SOON_DAYS);
}
/** Calendar days since the customs hold started (0 when not held). */
export function customsHoldDays(s: Pick<Shipment, 'status' | 'customsHeldAt'>, today: IsoDate): number {
  return s.status === 'CUSTOMS_HOLD' && s.customsHeldAt ? Math.max(0, daysBetween(s.customsHeldAt, today)) : 0;
}
export function isCustomsHoldCritical(s: Pick<Shipment, 'status' | 'customsHeldAt'>, today: IsoDate): boolean {
  return customsHoldDays(s, today) > CUSTOMS_HOLD_CRITICAL_DAYS;
}

export interface ChecklistItem {
  key: 'exportClassification' | 'screeningRef' | 'dgDeclarationRef' | 'invoiceRef';
  label: string;
  done: boolean;
  notApplicable: boolean;
}
export interface ShipmentChecklist {
  /** The checklist gates departure only for OUTBOUND international shipments (D-06); optional otherwise. */
  required: boolean;
  items: ChecklistItem[];
  doneCount: number;
  total: number;
  complete: boolean;
  /** "Compliance references recorded" / "Compliance references missing" (FD-7). Record-keeping only; no compliance decision. */
  summary: string;
}
/** International compliance checklist (V1-BR-34): user-entered references only. "N/A - reason" counts as entered. */
export function shipmentChecklist(
  s: Pick<
    Shipment,
    'isInternational' | 'direction' | 'isDangerousGoods' | 'exportClassification' | 'screeningRef' | 'dgDeclarationRef' | 'invoiceRef'
  >,
): ShipmentChecklist {
  const filled = (v: string | undefined) => !!v && v.trim().length > 0;
  const items: ChecklistItem[] = [
    { key: 'exportClassification', label: 'Export classification recorded (user-entered)', done: filled(s.exportClassification), notApplicable: false },
    { key: 'screeningRef', label: 'Restricted-party screening reference recorded', done: filled(s.screeningRef), notApplicable: false },
    {
      key: 'dgDeclarationRef',
      label: 'DG declaration reference recorded (if DG flag set)',
      done: !s.isDangerousGoods || filled(s.dgDeclarationRef),
      notApplicable: !s.isDangerousGoods,
    },
    { key: 'invoiceRef', label: 'Commercial / pro-forma invoice reference recorded', done: filled(s.invoiceRef), notApplicable: false },
  ];
  const doneCount = items.filter((i) => i.done).length;
  const complete = doneCount === items.length;
  return {
    required: s.isInternational && s.direction === 'OUTBOUND',
    items,
    doneCount,
    total: REQUIRED_CHECKLIST_ITEMS,
    complete,
    summary: complete ? CHECKLIST_COMPLETE_LABEL : CHECKLIST_INCOMPLETE_LABEL,
  };
}

// ------------------------------------------------------------ suppliers
/** SUSPENDED and DISQUALIFIED hard-block PO/RO create/submit/send (V1-BR-20, no override in v1). */
export function isSupplierBlocked(s: Pick<Supplier, 'approvalStatus'> | undefined): boolean {
  return s?.approvalStatus === 'SUSPENDED' || s?.approvalStatus === 'DISQUALIFIED';
}
/** PENDING / CONDITIONAL warn only. */
export function supplierWarning(s: Pick<Supplier, 'approvalStatus' | 'approvalNotes'> | undefined): string | undefined {
  if (!s) return undefined;
  if (s.approvalStatus === 'PENDING') return 'Supplier approval is pending. Check the approved supplier list before ordering.';
  if (s.approvalStatus === 'CONDITIONAL') {
    return `Supplier is conditionally approved${s.approvalNotes ? `: ${s.approvalNotes}` : ''}.`;
  }
  return undefined;
}
export function supplierBlockedMessage(s: Pick<Supplier, 'name' | 'approvalStatus'>): string {
  return `Supplier ${s.name} is ${s.approvalStatus === 'DISQUALIFIED' ? 'disqualified' : 'suspended'}; orders cannot be created or submitted.`;
}
/** Completed orders = RECEIVED/CLOSED POs + RETURNED ROs of the supplier (score needs >= 3). */
export function completedOrderCount(db: Pick<DbData, 'purchaseOrders' | 'repairOrders'>, supplierId: string): number {
  return (
    db.purchaseOrders.filter((p) => p.supplierId === supplierId && PO_COMPLETED_STATUSES.includes(p.status)).length +
    db.repairOrders.filter((r) => r.vendorId === supplierId && r.status === 'RETURNED').length
  );
}

// ------------------------------------------------------------ delete guards
export interface DeleteGuard {
  allowed: boolean;
  /** Human-readable reason when blocked. */
  reason?: string;
  /** Business numbers of the records that block deletion. */
  blockers: string[];
}
const allow = (): DeleteGuard => ({ allowed: true, blockers: [] });
const block = (reason: string, blockers: string[] = []): DeleteGuard => ({ allowed: false, reason, blockers });

/** Supplier: blocked when referenced by any PO, RO or shipment (carrier name) in any status. */
export function canDeleteSupplier(supplier: Supplier, db: DbData): DeleteGuard {
  const blockers = [
    ...db.purchaseOrders.filter((p) => p.supplierId === supplier.id).map((p) => p.number),
    ...db.repairOrders.filter((r) => r.vendorId === supplier.id).map((r) => r.number),
    ...db.shipments.filter((s) => s.carrier.trim().toLowerCase() === supplier.name.toLowerCase()).map((s) => s.number),
  ];
  return blockers.length
    ? block(`Supplier is referenced by ${blockers.length} record(s): ${blockers.join(', ')}. Set it to Suspended instead.`, blockers)
    : allow();
}
/** PO: only DRAFT or CANCELLED, and not while a shipment is linked (V1-BR-62). */
export function canDeletePo(po: PurchaseOrder, db: DbData): DeleteGuard {
  if (po.status !== 'DRAFT' && po.status !== 'CANCELLED') {
    return block(
      po.status === 'SUBMITTED' || po.status === 'ACKNOWLEDGED'
        ? 'Cancel the purchase order before deleting it.'
        : 'Purchase orders that are shipped, received or closed cannot be deleted.',
    );
  }
  const linked = db.shipments.filter((s) => s.purchaseOrderId === po.id).map((s) => s.number);
  if (linked.length) return block(`Linked shipments must be unlinked first: ${linked.join(', ')}.`, linked);
  const replacedBy = db.purchaseOrders.filter((p) => p.replacesPoId === po.id).map((p) => p.number);
  return replacedBy.length ? block(`This order is replaced by ${replacedBy.join(', ')} and is kept for the audit trail.`, replacedBy) : allow();
}
/** RO: only DRAFT or CANCELLED, and not while a shipment is linked (V1-BR-62). */
export function canDeleteRo(ro: RepairOrder, db: DbData): DeleteGuard {
  if (ro.status !== 'DRAFT' && ro.status !== 'CANCELLED') {
    return block(
      ro.status === 'COMPLETED' || RO_TERMINAL_STATUSES.includes(ro.status)
        ? 'Completed or concluded repair orders cannot be deleted.'
        : 'Cancel the repair order before deleting it.',
    );
  }
  const linked = db.shipments.filter((s) => s.repairOrderId === ro.id).map((s) => s.number);
  return linked.length ? block(`Linked shipments must be unlinked first: ${linked.join(', ')}.`, linked) : allow();
}
export function canDeleteShipment(): DeleteGuard {
  return allow();
}
/** Spare part: allowed; repair orders referencing it lose the link (text P/N + S/N remain). Warn for documented serialized parts. */
export function canDeleteSparePart(part: SparePart): DeleteGuard & { warning?: string } {
  const g = allow();
  return part.isSerialized && part.documents.length > 0
    ? { ...g, warning: 'This serialized record has document references that will be lost.' }
    : g;
}

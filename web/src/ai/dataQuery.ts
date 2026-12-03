/**
 * Read-only, deterministic data-query layer over the CURRENT AeroTrack store (including the user's own edits).
 * The local model only chooses which queries to run and explains the results; every row, count and total below
 * is computed here, so numbers are exact and reproducible. Free-text "documented reasons" come only from recorded
 * fields (notes, customs-hold reasons, exception notes, cancel/close reasons); when none exists the cell reads
 * "Reason not recorded". Suggested actions are rule-based and labelled as not documented. No React imports.
 */
import type { Alert, DbData, IsoDate, PurchaseOrder, RepairOrder, Shipment, Supplier } from '../domain/types';
import {
  ALERT_SEVERITY_LABELS,
  CONDITION_LABELS,
  CUSTOMS_STATUS_LABELS,
  PART_STATUS_LABELS,
  PO_STATUS_LABELS,
  PRIORITY_LABELS,
  REPAIR_ITEM_TYPE_LABELS,
  RO_STATUS_LABELS,
  SHIPMENT_STATUS_LABELS,
  SUPPLIER_APPROVAL_LABELS,
} from '../domain/labels';
import {
  isPoOverdue,
  isQuotePending,
  isRoDelayed,
  isRoOpen,
  isShipmentOpen,
  isShipmentOverdue,
  partDocumentStatus,
  poDaysOverdue,
  poTotal,
  roDaysLate,
  RO_OPEN_STATUSES,
  shipmentDaysOverdue,
} from '../domain/rules';
import { allSupplierPerformance } from '../lib/kpi';

export const REASON_NOT_RECORDED = 'Reason not recorded';

export type QueryId =
  | 'open_orders'
  | 'overdue_by_supplier'
  | 'delayed_repairs'
  | 'outstanding_spend'
  | 'purchase_orders'
  | 'repair_orders'
  | 'spare_parts'
  | 'suppliers'
  | 'shipments'
  | 'alerts'
  | 'record_lookup';

export interface QueryRequest {
  id: QueryId;
  /** Optional filter keyword understood by the query (see QUERY_CATALOGUE). */
  filter?: string;
}

export interface QueryResult {
  id: QueryId;
  title: string;
  /** Deterministic one-line summary with exact counts/totals. */
  summary: string;
  columns: string[];
  rows: string[][];
  /** Rows before display capping. */
  totalRows: number;
  /** Notes on how the result was computed (definitions, caveats). */
  notes: string[];
}

export interface QueryContext {
  db: DbData;
  alerts: readonly Alert[];
  today: IsoDate;
  /** Record numbers mentioned in the question (for record_lookup). */
  numbers?: string[];
}

export const MAX_DISPLAY_ROWS = 50;

export const QUERY_CATALOGUE: Record<QueryId, { label: string; filters?: string[]; description: string }> = {
  open_orders: { label: 'Open purchase and repair orders with documented reasons', description: 'All POs not received/closed/cancelled and all ROs not returned/closed, with status details, documented reasons and suggested actions', filters: ['all', 'purchase', 'repair', 'overdue'] },
  overdue_by_supplier: { label: 'Overdue transactions by supplier', description: 'Count of overdue POs, delayed ROs and overdue shipments per supplier, most first' },
  delayed_repairs: { label: 'Repair orders past expected completion', description: 'ROs whose expected completion date has passed and are not completed' },
  outstanding_spend: { label: 'Outstanding procurement expenditure', description: 'Total value of committed POs not yet received (submitted, acknowledged, shipped), by supplier; drafts listed separately' },
  purchase_orders: { label: 'Purchase orders', description: 'Purchase order list', filters: ['all', 'open', 'overdue', 'draft', 'received', 'cancelled', 'aog'] },
  repair_orders: { label: 'Repair orders', description: 'Repair order list', filters: ['all', 'open', 'delayed', 'engine', 'component', 'quote_pending', 'returned'] },
  spare_parts: { label: 'Spare parts and inventory', description: 'Inventory records', filters: ['all', 'in_stock', 'quarantine', 'documents_missing', 'unserviceable'] },
  suppliers: { label: 'Suppliers and performance', description: 'Supplier records with approval status, on-time delivery, score and open/overdue order counts' },
  shipments: { label: 'Shipments and logistics', description: 'Shipment list', filters: ['all', 'open', 'overdue', 'customs_hold', 'inbound', 'outbound'] },
  alerts: { label: 'Alerts and overdue transactions', description: 'Current alerts by severity' },
  record_lookup: { label: 'Specific records', description: 'Details of PO-/RO-/SH- numbers mentioned in the question' },
};

const usd = (n: number) => `${Math.round(n).toLocaleString('en-US')} USD`;
const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const cap = (rows: string[][]) => rows.slice(0, MAX_DISPLAY_ROWS);

function supplierName(db: DbData, id: string | undefined): string {
  return db.suppliers.find((s) => s.id === id)?.name ?? 'Unknown supplier';
}

function linkedShipments(db: DbData, by: { poId?: string; roId?: string }): Shipment[] {
  return db.shipments.filter((s) => (by.poId && s.purchaseOrderId === by.poId) || (by.roId && s.repairOrderId === by.roId));
}

/** Free-text reasons recorded on the order or its linked shipments; never inferred. */
function documentedReasons(notes: string | undefined, shipments: Shipment[]): string {
  const parts: string[] = [];
  if (clean(notes)) parts.push(`Note: ${clean(notes)}`);
  for (const s of shipments) {
    if (s.status === 'CUSTOMS_HOLD') parts.push(`${s.number} customs hold: ${clean(s.customsHoldReason) || 'hold reason not recorded'}`);
    if (s.status === 'EXCEPTION') parts.push(`${s.number} exception: ${clean(s.exceptionNote) || 'exception note not recorded'}`);
  }
  return parts.length ? parts.join(' | ') : REASON_NOT_RECORDED;
}

function poStatusDetails(po: PurchaseOrder, db: DbData, today: IsoDate): string {
  const facts: string[] = [];
  if (po.status === 'DRAFT') facts.push('Not yet submitted to the supplier');
  if (isPoOverdue(po, today)) facts.push(`${poDaysOverdue(po, today)} days past promised delivery ${po.promisedDeliveryDate}`);
  else if (po.status !== 'DRAFT') facts.push(`Promised delivery ${po.promisedDeliveryDate}`);
  if (po.status === 'SUBMITTED') facts.push('Supplier acknowledgement not recorded');
  if (po.status === 'SHIPPED') facts.push('Shipped; receipt not recorded');
  const ships = linkedShipments(db, { poId: po.id });
  for (const s of ships) if (isShipmentOpen(s)) facts.push(`${s.number}: ${SHIPMENT_STATUS_LABELS[s.status]}`);
  return facts.join('; ');
}

function poAction(po: PurchaseOrder, db: DbData, today: IsoDate): string {
  const ships = linkedShipments(db, { poId: po.id });
  if (ships.some((s) => s.status === 'CUSTOMS_HOLD')) return 'Work with the customs broker to release the shipment';
  if (po.status === 'DRAFT') return 'Complete and submit, or cancel the draft';
  if (isPoOverdue(po, today)) return po.priority === 'ROUTINE' ? 'Ask the supplier for a revised delivery date' : 'Escalate with the supplier and consider an alternative source';
  if (po.status === 'SUBMITTED') return 'Obtain supplier acknowledgement';
  if (po.status === 'SHIPPED') return 'Track the shipment and prepare receiving inspection';
  return 'Monitor until delivery';
}

function roStatusDetails(ro: RepairOrder, today: IsoDate): string {
  const facts: string[] = [RO_STATUS_LABELS[ro.status]];
  if (isRoDelayed(ro, today)) facts.push(`${roDaysLate(ro, today)} days past expected completion ${ro.expectedCompletionDate}`);
  else facts.push(`Expected completion ${ro.expectedCompletionDate}`);
  if (isQuotePending(ro, today)) facts.push(`Quote received ${ro.quoteReceivedDate}; approval not recorded`);
  if (ro.status === 'DRAFT') facts.push('Not yet sent to the vendor');
  if (ro.status === 'COMPLETED') facts.push('Vendor reported completion; receipt back not recorded');
  return facts.join('; ');
}

function roAction(ro: RepairOrder, today: IsoDate): string {
  if (isQuotePending(ro, today)) return 'Decide on the vendor quote (approve or decline)';
  if (ro.status === 'AWAITING_PARTS') return 'Ask the vendor for a parts ETA and revised completion date';
  if (ro.status === 'DRAFT') return 'Complete and send to the vendor, or cancel';
  if (ro.status === 'COMPLETED') return 'Arrange return shipment and receiving inspection';
  if (isRoDelayed(ro, today)) return 'Request a status update and revised completion date from the vendor';
  return 'Monitor progress against the expected completion date';
}

const PO_OPEN: PurchaseOrder['status'][] = ['DRAFT', 'SUBMITTED', 'ACKNOWLEDGED', 'SHIPPED'];
const PO_COMMITTED: PurchaseOrder['status'][] = ['SUBMITTED', 'ACKNOWLEDGED', 'SHIPPED'];

function openOrders(ctx: QueryContext, filter = 'all'): QueryResult {
  const { db, today } = ctx;
  const rows: { sort: string; row: string[]; documented: boolean; overdue: boolean }[] = [];
  if (filter !== 'repair') {
    for (const po of db.purchaseOrders.filter((p) => PO_OPEN.includes(p.status))) {
      const reason = documentedReasons(po.notes, linkedShipments(db, { poId: po.id }));
      const overdue = isPoOverdue(po, today);
      if (filter === 'overdue' && !overdue) continue;
      rows.push({
        sort: `${overdue ? 0 : 1}-${po.promisedDeliveryDate}`, documented: reason !== REASON_NOT_RECORDED, overdue,
        row: [po.number, 'Purchase order', supplierName(db, po.supplierId), PO_STATUS_LABELS[po.status], PRIORITY_LABELS[po.priority], po.promisedDeliveryDate,
          overdue ? String(poDaysOverdue(po, today)) : '0', usd(poTotal(po)), reason, poStatusDetails(po, db, today), poAction(po, db, today)],
      });
    }
  }
  if (filter !== 'purchase') {
    for (const ro of db.repairOrders.filter(isRoOpen)) {
      const reason = documentedReasons(ro.notes, linkedShipments(db, { roId: ro.id }));
      const overdue = isRoDelayed(ro, today);
      if (filter === 'overdue' && !overdue) continue;
      rows.push({
        sort: `${overdue ? 0 : 1}-${ro.expectedCompletionDate}`, documented: reason !== REASON_NOT_RECORDED, overdue,
        row: [ro.number, `Repair order (${REPAIR_ITEM_TYPE_LABELS[ro.itemType]})`, supplierName(db, ro.vendorId), RO_STATUS_LABELS[ro.status], PRIORITY_LABELS[ro.priority], ro.expectedCompletionDate,
          overdue ? String(roDaysLate(ro, today)) : '0', usd(ro.quotedCost ?? ro.estimatedCost), reason, roStatusDetails(ro, today), roAction(ro, today)],
      });
    }
  }
  rows.sort((a, b) => a.sort.localeCompare(b.sort));
  const pos = rows.filter((r) => r.row[1] === 'Purchase order').length;
  const documented = rows.filter((r) => r.documented).length;
  return {
    id: 'open_orders',
    title: QUERY_CATALOGUE.open_orders.label,
    summary: `${rows.length} open orders (${pos} purchase orders, ${rows.length - pos} repair orders); ${rows.filter((r) => r.overdue).length} overdue; ` +
      `${documented} have a documented reason, ${rows.length - documented} show "${REASON_NOT_RECORDED}".`,
    columns: ['Record', 'Type', 'Supplier / vendor', 'Status', 'Priority', 'Due date', 'Days overdue', 'Value', 'Documented reason', 'Status details (from record)', 'Suggested action (rule-based)'],
    rows: cap(rows.map((r) => r.row)),
    totalRows: rows.length,
    notes: [
      'Open PO = Draft, Submitted, Acknowledged or Shipped. Open RO = any status before Received back, excluding BER/Scrapped/Cancelled/Returned as-is.',
      'Documented reason = recorded notes, customs-hold reasons or exception notes only. Repair "removal reason" describes why the part was removed, not why the order is open, and is not used.',
      'RO value = quoted cost when recorded, otherwise estimated cost.',
    ],
  };
}

function overdueBySupplier(ctx: QueryContext): QueryResult {
  const { db, today } = ctx;
  const counts = new Map<string, { po: number; ro: number; sh: number; refs: string[] }>();
  const add = (supplierId: string | undefined, kind: 'po' | 'ro' | 'sh', ref: string) => {
    const key = supplierId ?? 'unknown';
    const c = counts.get(key) ?? { po: 0, ro: 0, sh: 0, refs: [] };
    c[kind] += 1;
    c.refs.push(ref);
    counts.set(key, c);
  };
  for (const po of db.purchaseOrders) if (isPoOverdue(po, today)) add(po.supplierId, 'po', po.number);
  for (const ro of db.repairOrders) if (isRoDelayed(ro, today)) add(ro.vendorId, 'ro', ro.number);
  for (const s of db.shipments) {
    if (!isShipmentOverdue(s, today)) continue;
    const po = db.purchaseOrders.find((p) => p.id === s.purchaseOrderId);
    const ro = db.repairOrders.find((r) => r.id === s.repairOrderId);
    add(po?.supplierId ?? ro?.vendorId, 'sh', s.number);
  }
  const rows = [...counts.entries()]
    .map(([id, c]) => ({ total: c.po + c.ro + c.sh, row: [supplierName(db, id), String(c.po), String(c.ro), String(c.sh), String(c.po + c.ro + c.sh), c.refs.join(', ')] }))
    .sort((a, b) => b.total - a.total || (a.row[0] ?? '').localeCompare(b.row[0] ?? ''));
  const top = rows[0];
  return {
    id: 'overdue_by_supplier',
    title: QUERY_CATALOGUE.overdue_by_supplier.label,
    summary: rows.length
      ? `${rows.reduce((s, r) => s + r.total, 0)} overdue transactions across ${rows.length} suppliers; most: ${top?.row[0]} with ${top?.total}.`
      : 'No overdue purchase orders, repair orders or shipments.',
    columns: ['Supplier', 'Overdue POs', 'Delayed ROs', 'Overdue shipments', 'Total', 'Records'],
    rows: cap(rows.map((r) => r.row)),
    totalRows: rows.length,
    notes: ['Overdue PO: promised date passed and not received/closed/cancelled. Delayed RO: expected completion passed and not completed. Overdue shipment: expected delivery passed and not delivered/cancelled; attributed to the linked PO supplier or RO vendor.'],
  };
}

function delayedRepairs(ctx: QueryContext): QueryResult {
  const { db, today } = ctx;
  const ros = db.repairOrders.filter((r) => isRoDelayed(r, today)).sort((a, b) => roDaysLate(b, today) - roDaysLate(a, today));
  return {
    id: 'delayed_repairs',
    title: QUERY_CATALOGUE.delayed_repairs.label,
    summary: ros.length ? `${ros.length} repair orders are past their expected completion date (longest: ${ros[0]?.number}, ${roDaysLate(ros[0] as RepairOrder, today)} days).` : 'No repair orders are past their expected completion date.',
    columns: ['Record', 'Item', 'Vendor', 'Status', 'Expected completion', 'Days late', 'Cost (quoted or estimated)', 'Documented reason', 'Status details (from record)', 'Suggested action (rule-based)'],
    rows: cap(ros.map((ro) => [ro.number, `${REPAIR_ITEM_TYPE_LABELS[ro.itemType]} ${ro.partNumber} S/N ${ro.serialNumber}`, supplierName(db, ro.vendorId), RO_STATUS_LABELS[ro.status],
      ro.expectedCompletionDate, String(roDaysLate(ro, today)), usd(ro.quotedCost ?? ro.estimatedCost), documentedReasons(ro.notes, linkedShipments(db, { roId: ro.id })), roStatusDetails(ro, today), roAction(ro, today)])),
    totalRows: ros.length,
    notes: ['Delayed = expected completion date before today and status not Completed, Received back or a terminal status (Draft excluded).'],
  };
}

function outstandingSpend(ctx: QueryContext): QueryResult {
  const { db } = ctx;
  const committed = db.purchaseOrders.filter((p) => PO_COMMITTED.includes(p.status));
  const drafts = db.purchaseOrders.filter((p) => p.status === 'DRAFT');
  const bySupplier = new Map<string, { total: number; count: number; refs: string[] }>();
  for (const po of committed) {
    const c = bySupplier.get(po.supplierId) ?? { total: 0, count: 0, refs: [] };
    c.total += poTotal(po);
    c.count += 1;
    c.refs.push(po.number);
    bySupplier.set(po.supplierId, c);
  }
  const total = committed.reduce((s, p) => s + poTotal(p), 0);
  const draftTotal = drafts.reduce((s, p) => s + poTotal(p), 0);
  const rows = [...bySupplier.entries()].sort((a, b) => b[1].total - a[1].total)
    .map(([id, c]) => [supplierName(db, id), String(c.count), usd(c.total), c.refs.join(', ')]);
  return {
    id: 'outstanding_spend',
    title: QUERY_CATALOGUE.outstanding_spend.label,
    summary: `Outstanding (committed, not yet received) procurement expenditure: ${usd(total)} across ${committed.length} purchase orders. ` +
      `Not included: ${drafts.length} draft POs worth ${usd(draftTotal)} (not yet committed).`,
    columns: ['Supplier', 'Open committed POs', 'Outstanding value', 'Records'],
    rows: cap(rows),
    totalRows: rows.length,
    notes: ['Outstanding = POs in status Submitted, Acknowledged or Shipped. Value = line totals + shipping cost (USD), as on the PO.'],
  };
}

function purchaseOrders(ctx: QueryContext, filter = 'all'): QueryResult {
  const { db, today } = ctx;
  const match: Record<string, (p: PurchaseOrder) => boolean> = {
    all: () => true, open: (p) => PO_OPEN.includes(p.status), overdue: (p) => isPoOverdue(p, today), draft: (p) => p.status === 'DRAFT',
    received: (p) => p.status === 'RECEIVED' || p.status === 'CLOSED', cancelled: (p) => p.status === 'CANCELLED', aog: (p) => p.priority === 'AOG',
  };
  const pos = db.purchaseOrders.filter(match[filter] ?? match.all as (p: PurchaseOrder) => boolean).sort((a, b) => b.orderDate.localeCompare(a.orderDate));
  return {
    id: 'purchase_orders',
    title: `${QUERY_CATALOGUE.purchase_orders.label} (${filter})`,
    summary: `${pos.length} purchase orders (${filter}); total value ${usd(pos.reduce((s, p) => s + poTotal(p), 0))}.`,
    columns: ['Record', 'Supplier', 'Status', 'Priority', 'Order date', 'Promised', 'Delivered', 'Value', 'Documented reason / notes'],
    rows: cap(pos.map((p) => [p.number, supplierName(db, p.supplierId), PO_STATUS_LABELS[p.status], PRIORITY_LABELS[p.priority], p.orderDate, p.promisedDeliveryDate,
      p.actualDeliveryDate ?? '—', usd(poTotal(p)), clean(p.cancelReason) ? `Cancelled: ${clean(p.cancelReason)}` : documentedReasons(p.notes, linkedShipments(db, { poId: p.id }))])),
    totalRows: pos.length,
    notes: [],
  };
}

function repairOrders(ctx: QueryContext, filter = 'all'): QueryResult {
  const { db, today } = ctx;
  const match: Record<string, (r: RepairOrder) => boolean> = {
    all: () => true, open: isRoOpen, delayed: (r) => isRoDelayed(r, today), engine: (r) => r.itemType === 'ENGINE', component: (r) => r.itemType === 'COMPONENT',
    quote_pending: (r) => isQuotePending(r, today), returned: (r) => r.status === 'RETURNED',
  };
  const ros = db.repairOrders.filter(match[filter] ?? match.all as (r: RepairOrder) => boolean).sort((a, b) => a.expectedCompletionDate.localeCompare(b.expectedCompletionDate));
  return {
    id: 'repair_orders',
    title: `${QUERY_CATALOGUE.repair_orders.label} (${filter})`,
    summary: `${ros.length} repair orders (${filter}); ${ros.filter((r) => isRoDelayed(r, today)).length} past expected completion; estimated/quoted value ${usd(ros.reduce((s, r) => s + (r.quotedCost ?? r.estimatedCost), 0))}.`,
    columns: ['Record', 'Item', 'Vendor', 'Status', 'Sent', 'Expected completion', 'Returned', 'Est. cost', 'Quoted', 'Final', 'Documented reason / notes'],
    rows: cap(ros.map((r) => [r.number, `${REPAIR_ITEM_TYPE_LABELS[r.itemType]} ${r.partNumber} S/N ${r.serialNumber}`, supplierName(db, r.vendorId), RO_STATUS_LABELS[r.status],
      r.sentDate ?? '—', r.expectedCompletionDate, r.returnedDate ?? '—', usd(r.estimatedCost), r.quotedCost !== undefined ? usd(r.quotedCost) : '—', r.finalCost !== undefined ? usd(r.finalCost) : '—',
      clean(r.closeReason) ? `Closed: ${clean(r.closeReason)}` : documentedReasons(r.notes, linkedShipments(db, { roId: r.id }))])),
    totalRows: ros.length,
    notes: [`Open RO statuses: ${RO_OPEN_STATUSES.map((s) => RO_STATUS_LABELS[s]).join(', ')}.`],
  };
}

function spareParts(ctx: QueryContext, filter = 'all'): QueryResult {
  const { db } = ctx;
  const parts = db.spareParts.filter((p) =>
    filter === 'in_stock' ? p.status === 'IN_STOCK' : filter === 'quarantine' ? p.status === 'QUARANTINE' || p.status === 'QUARANTINE_SUSPECT'
      : filter === 'documents_missing' ? partDocumentStatus(p) === 'DOCUMENTS_MISSING' : filter === 'unserviceable' ? p.status === 'UNSERVICEABLE' : true);
  return {
    id: 'spare_parts',
    title: `${QUERY_CATALOGUE.spare_parts.label} (${filter})`,
    summary: `${parts.length} inventory records (${filter}); total quantity ${parts.reduce((s, p) => s + p.quantity, 0)}; value ${usd(parts.reduce((s, p) => s + p.unitCost * p.quantity, 0))}.`,
    columns: ['Part number', 'Serial number', 'Description', 'Qty', 'Condition', 'Status', 'Location', 'Documents', 'Notes'],
    rows: cap(parts.map((p) => [p.partNumber, p.serialNumber ?? '—', p.description, String(p.quantity), CONDITION_LABELS[p.condition], PART_STATUS_LABELS[p.status], p.location,
      partDocumentStatus(p) === 'DOCUMENTS_COMPLETE' ? 'Documents complete' : 'Documents missing', clean(p.notes) || '—'])),
    totalRows: parts.length,
    notes: ['"Documents complete" is a data-completeness indicator only, not an airworthiness determination.'],
  };
}

function suppliers(ctx: QueryContext): QueryResult {
  const { db, today } = ctx;
  const perf = new Map(allSupplierPerformance(db).map((p) => [p.supplierId, p]));
  const rows = db.suppliers.map((s: Supplier) => {
    const p = perf.get(s.id);
    const openPos = db.purchaseOrders.filter((o) => o.supplierId === s.id && PO_OPEN.includes(o.status)).length;
    const overduePos = db.purchaseOrders.filter((o) => o.supplierId === s.id && isPoOverdue(o, today)).length;
    const openRos = db.repairOrders.filter((r) => r.vendorId === s.id && isRoOpen(r)).length;
    const delayedRos = db.repairOrders.filter((r) => r.vendorId === s.id && isRoDelayed(r, today)).length;
    return [s.name, SUPPLIER_APPROVAL_LABELS[s.approvalStatus], s.country, p?.otd.percent !== null && p?.otd.percent !== undefined ? `${p.otd.percent}%` : '—',
      p?.score !== null && p?.score !== undefined ? `${p.score} (${p.grade})` : 'Insufficient data', String(openPos), String(overduePos), String(openRos), String(delayedRos), clean(s.approvalNotes) || '—'];
  });
  return {
    id: 'suppliers',
    title: QUERY_CATALOGUE.suppliers.label,
    summary: `${db.suppliers.length} suppliers; ${db.suppliers.filter((s) => s.approvalStatus === 'APPROVED').length} approved.`,
    columns: ['Supplier', 'Approval', 'Country', 'On-time delivery', 'Score (grade)', 'Open POs', 'Overdue POs', 'Open ROs', 'Delayed ROs', 'Approval notes'],
    rows: cap(rows),
    totalRows: rows.length,
    notes: ['Score = 40% on-time delivery, 30% repair turnaround vs contract, 30% quality rating; "Insufficient data" below 3 completed orders.'],
  };
}

function shipments(ctx: QueryContext, filter = 'all'): QueryResult {
  const { db, today } = ctx;
  const list = db.shipments.filter((s) =>
    filter === 'open' ? isShipmentOpen(s) : filter === 'overdue' ? isShipmentOverdue(s, today) : filter === 'customs_hold' ? s.status === 'CUSTOMS_HOLD'
      : filter === 'inbound' ? s.direction === 'INBOUND' : filter === 'outbound' ? s.direction === 'OUTBOUND' : true);
  const orderRef = (s: Shipment) => db.purchaseOrders.find((p) => p.id === s.purchaseOrderId)?.number ?? db.repairOrders.find((r) => r.id === s.repairOrderId)?.number ?? '—';
  return {
    id: 'shipments',
    title: `${QUERY_CATALOGUE.shipments.label} (${filter})`,
    summary: `${list.length} shipments (${filter}); ${list.filter((s) => isShipmentOverdue(s, today)).length} overdue; ${list.filter((s) => s.status === 'CUSTOMS_HOLD').length} in customs hold.`,
    columns: ['Record', 'Direction', 'Order', 'Carrier', 'Tracking', 'Status', 'Customs', 'Expected delivery', 'Days overdue', 'Documented reason / notes'],
    rows: cap(list.map((s) => [s.number, s.direction === 'INBOUND' ? 'Inbound' : 'Outbound', orderRef(s), s.carrier, s.trackingNumber ?? '—', SHIPMENT_STATUS_LABELS[s.status],
      CUSTOMS_STATUS_LABELS[s.customsStatus], s.expectedDeliveryDate, isShipmentOverdue(s, today) ? String(shipmentDaysOverdue(s, today)) : '0', documentedReasons(s.notes, [s])])),
    totalRows: list.length,
    notes: [],
  };
}

function alertsQuery(ctx: QueryContext): QueryResult {
  return {
    id: 'alerts',
    title: QUERY_CATALOGUE.alerts.label,
    summary: `${ctx.alerts.length} alerts: ${(['CRITICAL', 'WARNING', 'INFO'] as const).map((s) => `${ctx.alerts.filter((a) => a.severity === s).length} ${ALERT_SEVERITY_LABELS[s].toLowerCase()}`).join(', ')}.`,
    columns: ['Severity', 'Record', 'Alert', 'Due date', 'Days overdue / until'],
    rows: cap(ctx.alerts.map((a) => [ALERT_SEVERITY_LABELS[a.severity], a.entityLabel, a.title, a.dueDate, a.daysOverdue !== undefined ? `${a.daysOverdue} overdue` : a.daysUntil !== undefined ? `in ${a.daysUntil}` : '—'])),
    totalRows: ctx.alerts.length,
    notes: [],
  };
}

function recordLookup(ctx: QueryContext): QueryResult {
  const { db, today } = ctx;
  const rows: string[][] = [];
  for (const n of ctx.numbers ?? []) {
    const po = db.purchaseOrders.find((p) => p.number === n);
    const ro = db.repairOrders.find((r) => r.number === n);
    const sh = db.shipments.find((s) => s.number === n);
    if (po) rows.push([n, 'Purchase order', supplierName(db, po.supplierId), PO_STATUS_LABELS[po.status], po.promisedDeliveryDate, usd(poTotal(po)), documentedReasons(po.notes, linkedShipments(db, { poId: po.id })), poStatusDetails(po, db, today)]);
    else if (ro) rows.push([n, 'Repair order', supplierName(db, ro.vendorId), RO_STATUS_LABELS[ro.status], ro.expectedCompletionDate, usd(ro.quotedCost ?? ro.estimatedCost), documentedReasons(ro.notes, linkedShipments(db, { roId: ro.id })), roStatusDetails(ro, today)]);
    else if (sh) rows.push([n, 'Shipment', sh.carrier, SHIPMENT_STATUS_LABELS[sh.status], sh.expectedDeliveryDate, sh.declaredValue !== undefined ? usd(sh.declaredValue) : '—', documentedReasons(sh.notes, [sh]), CUSTOMS_STATUS_LABELS[sh.customsStatus]]);
    else rows.push([n, 'Not found', '—', '—', '—', '—', '—', 'No record with this number exists in the current data']);
  }
  return {
    id: 'record_lookup',
    title: QUERY_CATALOGUE.record_lookup.label,
    summary: `${rows.filter((r) => r[1] !== 'Not found').length} of ${rows.length} requested records found.`,
    columns: ['Record', 'Type', 'Supplier / vendor / carrier', 'Status', 'Due date', 'Value', 'Documented reason', 'Status details (from record)'],
    rows,
    totalRows: rows.length,
    notes: [],
  };
}

export function runQuery(req: QueryRequest, ctx: QueryContext): QueryResult {
  switch (req.id) {
    case 'open_orders': return openOrders(ctx, req.filter);
    case 'overdue_by_supplier': return overdueBySupplier(ctx);
    case 'delayed_repairs': return delayedRepairs(ctx);
    case 'outstanding_spend': return outstandingSpend(ctx);
    case 'purchase_orders': return purchaseOrders(ctx, req.filter);
    case 'repair_orders': return repairOrders(ctx, req.filter);
    case 'spare_parts': return spareParts(ctx, req.filter);
    case 'suppliers': return suppliers(ctx);
    case 'shipments': return shipments(ctx, req.filter);
    case 'alerts': return alertsQuery(ctx);
    case 'record_lookup': return recordLookup(ctx);
  }
}

// --------------------------------------------------------------- query selection

export const RECORD_NUMBER_RE = /\b(PO|RO|SH)-\d{2}-\d{4}\b/gi;

export function extractRecordNumbers(question: string): string[] {
  return Array.from(new Set((question.match(RECORD_NUMBER_RE) ?? []).map((n) => n.toUpperCase())));
}

/** Validates model-proposed queries against the catalogue (unknown ids/filters are dropped). */
export function validateQueries(raw: unknown): QueryRequest[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as { queries?: unknown }).queries) ? (raw as { queries: unknown[] }).queries : [];
  const out: QueryRequest[] = [];
  for (const item of list.slice(0, 3)) {
    const id = typeof item === 'string' ? item : item && typeof item === 'object' ? (item as { id?: unknown }).id : undefined;
    if (typeof id !== 'string' || !(id in QUERY_CATALOGUE)) continue;
    const filter = item && typeof item === 'object' ? (item as { filter?: unknown }).filter : undefined;
    const allowed = QUERY_CATALOGUE[id as QueryId].filters;
    out.push({ id: id as QueryId, filter: typeof filter === 'string' && allowed?.includes(filter) ? filter : undefined });
  }
  return out.filter((q, i) => out.findIndex((o) => o.id === q.id && o.filter === q.filter) === i);
}

/** Parses the model's selection reply: a JSON array/object of queries, or "none". */
export function parseQuerySelection(raw: string): QueryRequest[] | null {
  if (/^\s*\[?\s*\]?\s*$/.test(raw) || /\bnone\b/i.test(raw.slice(0, 40))) return [];
  const start = raw.search(/[[{]/);
  if (start === -1) return null;
  const end = Math.max(raw.lastIndexOf(']'), raw.lastIndexOf('}'));
  try {
    return validateQueries(JSON.parse(raw.slice(start, end + 1).replace(/,\s*([}\]])/g, '$1')));
  } catch {
    return null;
  }
}

/** Deterministic keyword router, used to check and back up the model's selection. */
export function routeByKeywords(question: string): QueryRequest[] {
  const q = question.toLowerCase();
  const has = (...w: string[]) => w.some((x) => q.includes(x));
  const out: QueryRequest[] = [];
  if (extractRecordNumbers(question).length) out.push({ id: 'record_lookup' });
  const isPo = has('purchase order', ' po ', 'pos ', ' pos', 'procurement order');
  const isRo = has('repair order', ' ro ', 'ros ', 'repair');
  if (has('outstanding', 'expenditure', 'committed spend', 'open spend', 'spend', 'spending')) out.push({ id: 'outstanding_spend' });
  if (has('supplier', 'vendor') && has('overdue', 'late', 'delay')) out.push({ id: 'overdue_by_supplier' });
  else if (has('supplier', 'vendor') && has('performance', 'score', 'otd', 'on-time', 'on time', 'list', 'all', 'approval', 'which')) out.push({ id: 'suppliers' });
  if (has('exceeded', 'past expected', 'past their expected', 'delayed repair', 'late repair', 'overdue repair') || (isRo && has('exceed', 'late', 'delayed', 'overdue', 'past'))) out.push({ id: 'delayed_repairs' });
  if (has('open order', 'open purchase', 'open repair', 'still open', 'outstanding order') || (has('open') && (isPo || isRo))) {
    out.push({ id: 'open_orders', filter: isPo && !isRo ? 'purchase' : isRo && !isPo && !has('purchase') ? 'repair' : 'all' });
  } else if (isPo && !out.some((o) => o.id === 'outstanding_spend')) out.push({ id: 'purchase_orders', filter: has('overdue', 'late') ? 'overdue' : has('draft') ? 'draft' : has('aog') ? 'aog' : 'all' });
  if (has('shipment', 'logistics', 'customs', 'tracking', 'delivery', 'deliveries')) out.push({ id: 'shipments', filter: has('customs') ? 'customs_hold' : has('overdue', 'late') ? 'overdue' : has('open', 'in transit') ? 'open' : 'all' });
  if (has('spare part', 'inventory', 'stock', 'part number', 'serial', 'quarantine', 'documents missing')) out.push({ id: 'spare_parts', filter: has('quarantine') ? 'quarantine' : has('document') ? 'documents_missing' : has('stock') ? 'in_stock' : 'all' });
  if (has('alert', 'warning', 'critical')) out.push({ id: 'alerts' });
  if (!out.length && has('overdue', 'late', 'delayed')) out.push({ id: 'alerts' });
  return validateQueries(out).slice(0, 3);
}

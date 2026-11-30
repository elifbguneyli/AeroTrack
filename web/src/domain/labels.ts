/**
 * ALL user-facing label maps, tooltips and helper strings (single module; UI and tests use them verbatim).
 * Wording follows docs/reviews/domain/v1-domain-review.md (FD-1..FD-8) and aviation-compliance-guardrails:
 * neutral status words only, no airworthiness / eligibility / approval statements.
 */
import type {
  ActivityAction,
  AlertSeverity,
  AlertType,
  ConditionCode,
  CustomsStatus,
  DocumentStatus,
  DocumentType,
  EntityType,
  Incoterm,
  PartStatus,
  PoStatus,
  Priority,
  RepairItemType,
  RepairOutcome,
  RoStatus,
  ShipmentDirection,
  ShipmentMode,
  ShipmentReason,
  ShipmentStatus,
  SupplierApprovalStatus,
  SupplierType,
  UnitOfMeasure,
} from './types';
import { INCOTERMS } from './types';

// ------------------------------------------------------------ fixed strings
/** FD-1: persistent banner text, every page, not dismissible. */
export const DISCLAIMER_TEXT =
  'Educational prototype — synthetic data only — not a certified aviation maintenance or airworthiness system. Not for operational use.';
/** D-18: shown next to every release-type document reference. */
export const SYNTHETIC_DOC_WATERMARK = 'SYNTHETIC — NOT A REAL CERTIFICATE';
/** FD-2 */
export const DOCUMENT_HELPER_TEXT = 'Metadata references only. AeroTrack does not issue, store or verify certificates.';
/** FD-3 (exact tooltip for the Documents complete / missing indicator) */
export const DOCUMENT_STATUS_TOOLTIP =
  'Data-completeness indicator: a release-document reference is recorded. AeroTrack does not verify documents or make airworthiness or eligibility determinations.';
/** FD-4 */
export const CONDITION_FIELD_LABEL = 'Condition code (commercial, user-entered)';
export const CONDITION_HELPER_TEXT =
  'Commercial condition as stated by the seller or repair shop. Not an airworthiness status.';
export const CONDITION_COLUMN_HEADER = 'Condition';
/** FD-5 */
export const OUTCOME_FIELD_LABEL = 'Outcome (vendor-reported)';
/** FD-6 validator message */
export const DOCUMENTS_MISSING_KEEP_QUARANTINE = 'Documents missing — keep in Quarantine';
export const CONDITION_NOT_STOCKABLE_MESSAGE =
  'Condition code must be NE, NS, FN, OH, SV, RP or IT for stock that is In stock or Reserved. Use Unserviceable stock, Quarantine or Scrapped instead.';
/** FD-7 */
export const SUPPLIER_APPROVAL_TOOLTIP = 'Internal approved-supplier-list status, user-maintained. Not a regulatory approval.';
export const CERTIFICATIONS_FIELD_LABEL = 'Certifications (user-entered, not verified)';
export const CHECKLIST_COMPLETE_LABEL = 'Compliance references recorded';
export const CHECKLIST_INCOMPLETE_LABEL = 'Compliance references missing';
export const EXPORT_CLASSIFICATION_FIELD_LABEL = 'Export classification (user-entered, informational)';
/** FD-8 */
export const SYN_PART_NUMBER_MESSAGE = 'Use a synthetic part number starting with SYN- (synthetic data only).';
export const SYN_EMAIL_MESSAGE = 'Use a synthetic email address at example.com or example.org (synthetic data only).';
export const SYNTHETIC_VALUE_HELPER = 'Synthetic values only, e.g. SYN-HP-1187';
/** Hint beside every customs / export / DG / HS field. */
export const VERIFICATION_HINT = '[NEEDS PROFESSIONAL VERIFICATION]';
/** D-20 */
export const BER_SUGGESTION_TEXT = 'BER suggestion — the decision is yours';
export const BER_REFERENCE_VALUE_LABEL = 'Reference value (user-entered)';
/** D-21 (confirm dialog addition) */
export const HARD_DELETE_NOTICE =
  'A production system would retain this record (soft delete); this prototype deletes it permanently.';
/** D-16: case-insensitive scan list for guardrail tests (system-derived labels only; the disclaimer's "not a certified" is allow-listed). */
export const FORBIDDEN_WORDING: readonly string[] = [
  'airworthy',
  'serviceable for flight',
  'return to service',
  'eligible for installation',
  'conforming',
  'release issued',
  'released by vendor',
  'export approved',
  'cleared for export',
  'dg compliant',
];
export const ACTOR_LABEL = 'Demo user';

// ------------------------------------------------------------ label maps
export const SUPPLIER_TYPE_LABELS: Record<SupplierType, string> = {
  DISTRIBUTOR: 'Distributor',
  OEM: 'OEM / manufacturer',
  REPAIR_STATION: 'Repair shop (MRO)',
  LOGISTICS: 'Logistics provider',
};
export const SUPPLIER_APPROVAL_LABELS: Record<SupplierApprovalStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  CONDITIONAL: 'Conditional',
  SUSPENDED: 'Suspended',
  DISQUALIFIED: 'Disqualified',
};
export const PRIORITY_LABELS: Record<Priority, string> = {
  AOG: 'AOG (aircraft on ground)',
  CRITICAL: 'Critical',
  ROUTINE: 'Routine',
};
export const PO_STATUS_LABELS: Record<PoStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  ACKNOWLEDGED: 'Acknowledged',
  SHIPPED: 'Shipped',
  RECEIVED: 'Received',
  CLOSED: 'Closed',
  CANCELLED: 'Cancelled',
};
/** "CODE — Label" display (FD-4). */
export const CONDITION_LABELS: Record<ConditionCode, string> = {
  NE: 'NE — New',
  NS: 'NS — New surplus',
  FN: 'FN — Factory new',
  OH: 'OH — Overhauled',
  SV: 'SV — Serviceable',
  RP: 'RP — Repaired',
  IT: 'IT — Inspected/tested',
  AR: 'AR — As removed',
  US: 'US — Unserviceable',
  BER: 'BER — Beyond economical repair',
  SCR: 'SCR — Scrap',
};
export const UNIT_OF_MEASURE_LABELS: Record<UnitOfMeasure, string> = {
  EA: 'Each',
  SET: 'Set',
  KIT: 'Kit',
  L: 'Litre',
  KG: 'Kilogram',
  M: 'Metre',
};
export const PART_STATUS_LABELS: Record<PartStatus, string> = {
  IN_STOCK: 'In stock',
  RESERVED: 'Reserved',
  INSTALLED: 'Installed',
  UNSERVICEABLE: 'Unserviceable stock',
  AT_REPAIR: 'At repair vendor',
  QUARANTINE: 'Quarantine',
  QUARANTINE_SUSPECT: 'Quarantine – suspect',
  SCRAPPED: 'Scrapped',
};
export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  FAA_8130_3: 'FAA Form 8130-3 (reference)',
  EASA_FORM_1: 'EASA Form 1 (reference)',
  OTHER_CAA_RELEASE: 'Other authority release certificate (reference)',
  COC: 'Certificate of conformity (reference)',
  WORK_ORDER: 'Work order / shop report',
  TRACE_STATEMENT: 'Trace statement',
  OTHER: 'Other',
};
export const DOCUMENT_STATUS_LABELS: Record<DocumentStatus, string> = {
  DOCUMENTS_COMPLETE: 'Documents complete',
  DOCUMENTS_MISSING: 'Documents missing',
};
export const REPAIR_ITEM_TYPE_LABELS: Record<RepairItemType, string> = { ENGINE: 'Engine', COMPONENT: 'Component' };
export const RO_STATUS_LABELS: Record<RoStatus, string> = {
  DRAFT: 'Draft',
  SENT_TO_VENDOR: 'Sent to vendor',
  RECEIVED_BY_VENDOR: 'Received by vendor',
  UNDER_EVALUATION: 'Under evaluation',
  QUOTE_APPROVED: 'Quote approved',
  IN_REPAIR: 'In repair',
  AWAITING_PARTS: 'Awaiting parts',
  COMPLETED: 'Repair completed (vendor-reported)',
  RETURNED: 'Received back from vendor',
  RETURNED_AS_IS: 'Returned as-is (not repaired)',
  BER: 'Beyond economical repair',
  SCRAPPED: 'Scrapped',
  CANCELLED: 'Cancelled',
};
export const REPAIR_OUTCOME_LABELS: Record<RepairOutcome, string> = {
  REPAIRED: 'Repaired',
  OVERHAULED: 'Overhauled',
  INSPECTED_TESTED: 'Inspected/tested',
  MODIFIED: 'Modified',
  NFF: 'No fault found',
  BER: 'Beyond economical repair',
  RETURNED_AS_IS: 'Returned as-is',
  SCRAPPED: 'Scrapped',
};
export const SHIPMENT_DIRECTION_LABELS: Record<ShipmentDirection, string> = { INBOUND: 'Inbound', OUTBOUND: 'Outbound' };
export const SHIPMENT_MODE_LABELS: Record<ShipmentMode, string> = {
  AIR_EXPRESS: 'Air express (courier)',
  AIR_NFO: 'Airline counter-to-counter / NFO',
  AIR_FREIGHT: 'Air freight',
  ON_BOARD_COURIER: 'On-board courier',
  ROAD: 'Road',
  SEA: 'Sea',
};
export const SHIPMENT_REASON_LABELS: Record<ShipmentReason, string> = {
  PURCHASE: 'Purchase',
  REPAIR: 'Repair and return',
  RETURN_AFTER_REPAIR: 'Return after repair',
  EXCHANGE_CORE: 'Exchange core',
  WARRANTY: 'Warranty',
  LOAN: 'Loan',
  OTHER: 'Other',
};
export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  BOOKED: 'Booked',
  IN_TRANSIT: 'In transit',
  AT_CUSTOMS: 'At customs',
  CUSTOMS_HOLD: 'Customs hold',
  EXCEPTION: 'Exception',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};
export const CUSTOMS_STATUS_LABELS: Record<CustomsStatus, string> = {
  NOT_REQUIRED: 'Not required',
  PENDING: 'Pending',
  HELD: 'Held',
  RELEASED: 'Released by customs',
};
export const INCOTERM_LABELS = Object.fromEntries(INCOTERMS.map((i) => [i, i])) as Record<Incoterm, string>;
export const ENTITY_TYPE_LABELS: Record<EntityType, string> = {
  SUPPLIER: 'Supplier',
  PURCHASE_ORDER: 'Purchase order',
  SPARE_PART: 'Spare part',
  REPAIR_ORDER: 'Repair order',
  SHIPMENT: 'Shipment',
};
export const ACTIVITY_ACTION_LABELS: Record<ActivityAction, string> = {
  CREATE: 'Created',
  UPDATE: 'Updated',
  DELETE: 'Deleted',
  STATUS_CHANGE: 'Status changed',
};
export const ALERT_SEVERITY_LABELS: Record<AlertSeverity, string> = {
  CRITICAL: 'Critical',
  WARNING: 'Warning',
  INFO: 'Info',
};
export const ALERT_TYPE_LABELS: Record<AlertType, string> = {
  PO_OVERDUE: 'PO delivery overdue',
  PO_DUE_SOON: 'PO delivery due soon',
  RO_OVERDUE: 'Repair overdue',
  RO_DUE_SOON: 'Repair due soon',
  RO_QUOTE_PENDING: 'Repair quote awaiting decision',
  SHIPMENT_OVERDUE: 'Shipment overdue',
  SHIPMENT_DUE_SOON: 'Shipment due soon',
  CUSTOMS_HOLD: 'Customs hold',
};

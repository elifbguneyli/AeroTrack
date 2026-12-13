/**
 * AeroTrack v1 domain types, enums and display labels.
 * Source of truth: docs/data-model.md (shapes) + docs/requirements/workflows-and-business-rules.md (statuses),
 * per ADR-0004 D1/D9 and the orchestrator review decisions. Educational prototype, synthetic data only.
 * Labels use neutral wording (aviation-compliance-guardrails): no airworthiness / eligibility statements.
 */

export type IsoDate = string; // 'YYYY-MM-DD'
export type IsoDateTime = string; // 'YYYY-MM-DDTHH:mm:ss.sssZ'

// ---------------------------------------------------------------- currency and FX (schema v2, ADR-0011, data-model s11)
/** Base currency of every USD-normalised figure. A constant in v2 (FR-X-05 configurable base stays deferred). */
export const BASE_CURRENCY = 'USD' as const;
/** Two-decimal currencies only. ECB coverage per code is [NEEDS VERIFICATION]; a code without a rate follows the missing-rate policy. */
export const CURRENCY_CODES = ['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'SGD', 'TRY'] as const;
export type CurrencyCode = (typeof CURRENCY_CODES)[number];
/** ISO 3166-1 alpha-2 (`^[A-Z]{2}$`); no list check (the holiday provider decides what it supports). */
export type CountryCode = string;
export const FX_SOURCES = ['FRANKFURTER_V2_ECB', 'MANUAL'] as const;
export type FxSource = (typeof FX_SOURCES)[number];

/**
 * Rate snapshot written once by a commitment transition, immutable afterwards, never re-converted (data-model s11.1).
 * `fxRate` is USD per 1 `quoteCurrency` exactly as served (never inverted or rounded).
 */
export interface FxSnapshot {
  baseCurrency: typeof BASE_CURRENCY;
  quoteCurrency: Exclude<CurrencyCode, 'USD'>;
  amountOriginal: number;
  amountBase: number;
  fxRate: number;
  fxRateDate: IsoDate;
  fxSource: FxSource;
  fxRetrievedAt: IsoDateTime;
  /** Required if and only if `fxSource` is MANUAL. */
  manualReason?: string;
}

export interface BaseRecord {
  id: string;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

// ---------------------------------------------------------------- enums
export const SUPPLIER_TYPES = ['DISTRIBUTOR', 'OEM', 'REPAIR_STATION', 'LOGISTICS'] as const;
export type SupplierType = (typeof SUPPLIER_TYPES)[number];

export const SUPPLIER_APPROVAL_STATUSES = ['PENDING', 'APPROVED', 'CONDITIONAL', 'SUSPENDED', 'DISQUALIFIED'] as const;
export type SupplierApprovalStatus = (typeof SUPPLIER_APPROVAL_STATUSES)[number];

export const PRIORITIES = ['AOG', 'CRITICAL', 'ROUTINE'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PO_STATUSES = ['DRAFT', 'SUBMITTED', 'ACKNOWLEDGED', 'SHIPPED', 'RECEIVED', 'CLOSED', 'CANCELLED'] as const;
export type PoStatus = (typeof PO_STATUSES)[number];

export const CONDITION_CODES = ['NE', 'NS', 'FN', 'OH', 'SV', 'RP', 'IT', 'AR', 'US', 'BER', 'SCR'] as const;
export type ConditionCode = (typeof CONDITION_CODES)[number];

export const UNITS_OF_MEASURE = ['EA', 'SET', 'KIT', 'L', 'KG', 'M'] as const;
export type UnitOfMeasure = (typeof UNITS_OF_MEASURE)[number];

export const PART_STATUSES = ['IN_STOCK', 'RESERVED', 'INSTALLED', 'UNSERVICEABLE', 'AT_REPAIR', 'QUARANTINE', 'QUARANTINE_SUSPECT', 'SCRAPPED'] as const;
export type PartStatus = (typeof PART_STATUSES)[number];

export const DOCUMENT_TYPES = ['FAA_8130_3', 'EASA_FORM_1', 'OTHER_CAA_RELEASE', 'COC', 'WORK_ORDER', 'TRACE_STATEMENT', 'OTHER'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_STATUSES = ['DOCUMENTS_COMPLETE', 'DOCUMENTS_MISSING'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const REPAIR_ITEM_TYPES = ['ENGINE', 'COMPONENT'] as const;
export type RepairItemType = (typeof REPAIR_ITEM_TYPES)[number];
export const RO_STATUSES = [
  'DRAFT',
  'SENT_TO_VENDOR',
  'RECEIVED_BY_VENDOR',
  'UNDER_EVALUATION',
  'QUOTE_APPROVED',
  'IN_REPAIR',
  'AWAITING_PARTS',
  'COMPLETED',
  'RETURNED',
  'RETURNED_AS_IS',
  'BER',
  'SCRAPPED',
  'CANCELLED',
] as const;
export type RoStatus = (typeof RO_STATUSES)[number];
export const RO_TERMINAL_STATUSES: readonly RoStatus[] = ['RETURNED', 'RETURNED_AS_IS', 'BER', 'SCRAPPED', 'CANCELLED'];

export const REPAIR_OUTCOMES = [
  'REPAIRED',
  'OVERHAULED',
  'INSPECTED_TESTED',
  'MODIFIED',
  'NFF',
  'BER',
  'RETURNED_AS_IS',
  'SCRAPPED',
] as const;
export type RepairOutcome = (typeof REPAIR_OUTCOMES)[number];

export const SHIPMENT_MODES = ['AIR_EXPRESS', 'AIR_NFO', 'AIR_FREIGHT', 'ON_BOARD_COURIER', 'ROAD', 'SEA'] as const;
export type ShipmentMode = (typeof SHIPMENT_MODES)[number];
export const SHIPMENT_DIRECTIONS = ['INBOUND', 'OUTBOUND'] as const;
export type ShipmentDirection = (typeof SHIPMENT_DIRECTIONS)[number];

export const SHIPMENT_REASONS = [
  'PURCHASE',
  'REPAIR',
  'RETURN_AFTER_REPAIR',
  'EXCHANGE_CORE',
  'WARRANTY',
  'LOAN',
  'OTHER',
] as const;
export type ShipmentReason = (typeof SHIPMENT_REASONS)[number];

export const SHIPMENT_STATUSES = [
  'BOOKED',
  'IN_TRANSIT',
  'AT_CUSTOMS',
  'CUSTOMS_HOLD',
  'EXCEPTION',
  'DELIVERED',
  'CANCELLED',
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export const CUSTOMS_STATUSES = ['NOT_REQUIRED', 'PENDING', 'HELD', 'RELEASED'] as const;
export type CustomsStatus = (typeof CUSTOMS_STATUSES)[number];

export const INCOTERMS = ['EXW', 'FCA', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP', 'FAS', 'FOB', 'CFR', 'CIF'] as const;
export type Incoterm = (typeof INCOTERMS)[number];

export const ENTITY_TYPES = ['SUPPLIER', 'PURCHASE_ORDER', 'SPARE_PART', 'REPAIR_ORDER', 'SHIPMENT'] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

export const ACTIVITY_ACTIONS = ['CREATE', 'UPDATE', 'DELETE', 'STATUS_CHANGE'] as const;
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

export const ALERT_SEVERITIES = ['CRITICAL', 'WARNING', 'INFO'] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

export const ALERT_TYPES = [
  'PO_OVERDUE',
  'PO_DUE_SOON',
  'RO_OVERDUE',
  'RO_DUE_SOON',
  'RO_QUOTE_PENDING',
  'SHIPMENT_OVERDUE',
  'SHIPMENT_DUE_SOON',
  'CUSTOMS_HOLD',
] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

// ---------------------------------------------------------------- entities
export interface Supplier extends BaseRecord {
  number: string; // SUP-NNNN
  name: string;
  type: SupplierType;
  approvalStatus: SupplierApprovalStatus;
  approvalNotes?: string;
  country: string; // ISO 3166-1 alpha-2
  city?: string;
  contactName: string;
  contactEmail: string;
  contactPhone?: string;
  certifications?: string;
  contractedTatDays?: number;
  qualityRating?: number; // 1..5, optional
  notes?: string;
}

export interface PurchaseOrderLine {
  id: string; // pol_...
  partNumber: string;
  description: string;
  quantity: number;
  unitPrice: number;
  condition: ConditionCode;
}

export interface PurchaseOrder extends BaseRecord {
  number: string; // PO-YY-NNNN
  supplierId: string;
  status: PoStatus;
  priority: Priority;
  orderDate: IsoDate;
  /** Current supplier promise; may be revised on acknowledge. */
  promisedDeliveryDate: IsoDate;
  /** Promise at submit time; never changes afterwards. OTD uses this (review decision). */
  originalPromisedDate?: IsoDate;
  actualDeliveryDate?: IsoDate;
  /** Currency of line prices and shipping. Editable in DRAFT only (schema v2). */
  currency: CurrencyCode;
  lines: PurchaseOrderLine[];
  shippingCost?: number;
  aircraftRef?: string;
  notes?: string;
  // transition-owned
  submittedAt?: IsoDateTime;
  acknowledgedAt?: IsoDateTime;
  shippedAt?: IsoDateTime;
  receivedAt?: IsoDateTime;
  closedAt?: IsoDateTime;
  cancelledAt?: IsoDateTime;
  cancelReason?: string;
  /** Written by `submit` when currency is not USD; immutable; kept on CANCELLED (audit). */
  fx?: FxSnapshot;
  /** Set on create only: the CANCELLED (after submit) PO of the same supplier that this order replaces. */
  replacesPoId?: string;
}

export interface PartDocument {
  id: string; // doc_...
  type: DocumentType;
  reference: string;
  issuer?: string; // <= 120, user-entered
  issueDate?: IsoDate;
  notes?: string;
}

export interface SparePart extends BaseRecord {
  partNumber: string;
  isSerialized: boolean;
  serialNumber?: string;
  batchNumber?: string;
  description: string;
  ataChapter?: string;
  quantity: number;
  unitOfMeasure: UnitOfMeasure;
  condition: ConditionCode;
  location: string;
  status: PartStatus;
  documents: PartDocument[];
  unitCost: number;
  aircraftRef?: string;
  notes?: string;
}

export interface RepairOrder extends BaseRecord {
  number: string; // RO-YY-NNNN
  itemType: RepairItemType;
  partNumber: string;
  serialNumber: string;
  description: string;
  sparePartId?: string;
  vendorId: string;
  status: RoStatus;
  priority: Priority;
  workscope: string;
  removalReason?: string;
  removalDate?: IsoDate;
  sentDate?: IsoDate;
  vendorReceivedDate?: IsoDate;
  quoteReceivedDate?: IsoDate;
  quoteApprovedDate?: IsoDate;
  expectedCompletionDate: IsoDate;
  completedDate?: IsoDate;
  returnedDate?: IsoDate;
  closedDate?: IsoDate; // BER / scrapped / cancelled
  closeReason?: string;
  contractedTatDays?: number;
  /** Currency of estimatedCost, quotedCost and finalCost. Locked once a quote is recorded (schema v2). */
  currency: CurrencyCode;
  /** In `currency`. 0 means "cleared": the currency changed with the quote, so the NTE comparison is skipped. */
  estimatedCost: number;
  quotedCost?: number;
  finalCost?: number;
  /** Written by `approve_quote` when currency is not USD. */
  quotedFx?: FxSnapshot;
  /** Written by `complete` when currency is not USD and finalCost > 0. */
  finalFx?: FxSnapshot;
  outcome?: RepairOutcome;
  isWarrantyClaim?: boolean; // commercial basis, not a work outcome
  aircraftRef?: string;
  notes?: string;
}

export interface Shipment extends BaseRecord {
  number: string; // SH-YY-NNNN
  direction: ShipmentDirection;
  mode: ShipmentMode;
  reason: ShipmentReason;
  carrier: string;
  trackingNumber?: string; // required to depart; stored trimmed + upper-case
  origin: string;
  destination: string;
  isInternational: boolean;
  status: ShipmentStatus;
  customsStatus: CustomsStatus; // transition-owned (derived at create from isInternational)
  customsHoldReason?: string;
  shipDate: IsoDate; // planned dispatch
  expectedDeliveryDate: IsoDate;
  actualDeliveryDate?: IsoDate;
  purchaseOrderId?: string;
  repairOrderId?: string;
  incoterm?: Incoterm;
  incotermPlace?: string;
  declaredValue?: number;
  /** Required when declaredValue is present. No rate snapshot: customs valuation is not determined here [NEEDS PROFESSIONAL VERIFICATION]. */
  declaredValueCurrency?: CurrencyCode;
  /** Holiday inputs only (advisory); not checked against isInternational. */
  originCountry?: CountryCode;
  destinationCountry?: CountryCode;
  isDangerousGoods: boolean; // user-entered flag only
  dgDeclarationRef?: string;
  exportClassification?: string; // user-entered, informational [NEEDS PROFESSIONAL VERIFICATION]
  screeningRef?: string;
  invoiceRef?: string;
  notes?: string;
  // transition-owned
  shippedAt?: IsoDateTime;
  arrivedAt?: IsoDateTime;
  customsHeldAt?: IsoDateTime;
  customsReleasedAt?: IsoDateTime;
  exceptionAt?: IsoDateTime;
  exceptionNote?: string;
  cancelledAt?: IsoDateTime;
  cancelReason?: string;
}

export interface ActivityLogEntry {
  id: string; // act_...
  at: IsoDateTime;
  actor: string;
  entity: EntityType;
  entityId: string;
  entityLabel: string; // business number or "P/N S/N" snapshot
  action: ActivityAction;
  fromStatus?: string;
  toStatus?: string;
  summary: string;
}

export interface Alert {
  id: string; // `${type}:${entityId}`
  rule: string; // 'V1-AL-01' ..
  type: AlertType;
  severity: AlertSeverity;
  entity: EntityType;
  entityId: string;
  entityLabel: string;
  title: string;
  dueDate: IsoDate;
  daysOverdue?: number;
  daysUntil?: number;
}

// ---------------------------------------------------------------- collections
export const COLLECTION_NAMES = ['suppliers', 'purchaseOrders', 'spareParts', 'repairOrders', 'shipments'] as const;
export type CollectionName = (typeof COLLECTION_NAMES)[number];

export interface CollectionTypes {
  suppliers: Supplier;
  purchaseOrders: PurchaseOrder;
  spareParts: SparePart;
  repairOrders: RepairOrder;
  shipments: Shipment;
}
export type EntityOf<K extends CollectionName> = CollectionTypes[K];

export const COLLECTION_ENTITY_TYPE: Record<CollectionName, EntityType> = {
  suppliers: 'SUPPLIER',
  purchaseOrders: 'PURCHASE_ORDER',
  spareParts: 'SPARE_PART',
  repairOrders: 'REPAIR_ORDER',
  shipments: 'SHIPMENT',
};

export const SCHEMA_VERSION = 2;

/** Top-level settings object (not a collection); travels with export/import. */
export interface DbSettings {
  /** Receiving-side country for holiday context (ISO 3166-1 alpha-2). */
  homeCountry?: CountryCode;
}
export const SETTINGS_KEYS = ['homeCountry'] as const;

export interface DbState {
  schemaVersion: number;
  seededAt: IsoDateTime;
  settings: DbSettings;
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  spareParts: SparePart[];
  repairOrders: RepairOrder[];
  shipments: Shipment[];
  activity: ActivityLogEntry[];
}

/** DB subset needed by rules, alerts and validators. */
export type DbData = Pick<DbState, CollectionName>;

export const ACTIVITY_LIMIT = 500;
export const DEMO_ACTOR = 'Demo user';

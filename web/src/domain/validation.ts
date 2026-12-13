/**
 * Per-entity validators and input normalisation. Validators never throw: they return a field-error map
 * (empty object = valid). Keys are field names; embedded rows use `lines.0.quantity` style paths.
 */
import { daysBetween, isIsoDate, isIsoDateTime } from './dates';
import {
  CONDITION_NOT_STOCKABLE_MESSAGE,
  DOCUMENTS_MISSING_KEEP_QUARANTINE,
  SYN_EMAIL_MESSAGE,
  SYN_PART_NUMBER_MESSAGE,
} from './labels';
import { FX_RATE_MAX, FX_RATE_MIN, MANUAL_REASON_MAX, convertToBase, isCurrencyCode, isQuoteCurrency, sanitizeText } from './money';
import { STOCKABLE_CONDITIONS, partDocumentStatus, pnKey, poTotal, round2 } from './rules';
import {
  ACTIVITY_ACTIONS,
  BASE_CURRENCY,
  CURRENCY_CODES,
  FX_SOURCES,
  SETTINGS_KEYS,
  CONDITION_CODES,
  CUSTOMS_STATUSES,
  DOCUMENT_TYPES,
  ENTITY_TYPES,
  INCOTERMS,
  PART_STATUSES,
  PO_STATUSES,
  PRIORITIES,
  REPAIR_ITEM_TYPES,
  REPAIR_OUTCOMES,
  RO_STATUSES,
  SHIPMENT_DIRECTIONS,
  SHIPMENT_MODES,
  SHIPMENT_REASONS,
  SHIPMENT_STATUSES,
  SUPPLIER_APPROVAL_STATUSES,
  SUPPLIER_TYPES,
  UNITS_OF_MEASURE,
  type ActivityLogEntry,
  type CollectionName,
  type DbData,
  type DbSettings,
  type IsoDate,
  type PurchaseOrder,
  type RepairOrder,
  type RoStatus,
  type Shipment,
  type SparePart,
  type Supplier,
} from './types';

export type FieldErrors = Record<string, string>;

export interface ValidationContext {
  /** Local calendar date (for "issue date not in the future"). */
  today: IsoDate;
  /** Existing records for uniqueness and reference checks (optional). */
  db?: Partial<DbData>;
  /** Id of the record being edited (excluded from uniqueness checks). */
  selfId?: string;
  /**
   * Every purchase order of the data set being loaded, accepted or not. Used only to resolve `replacesPoId` targets, so
   * a replacement that precedes its target in a stored array is not dropped by load order.
   */
  allPurchaseOrders?: readonly PurchaseOrder[];
}

export const PART_NUMBER_RE = /^[A-Z0-9][A-Z0-9-]{2,39}$/;
export const TRACKING_RE = /^[A-Z0-9-]{3,40}$/;
export const AIRCRAFT_REF_RE = /^XX-SYN\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_MONEY = 99_999_999.99;

// ------------------------------------------------------------ helpers
class Errs {
  readonly map: FieldErrors = {};
  add(key: string, message: string): void {
    if (!(key in this.map)) this.map[key] = message;
  }
}
type Rec = Record<string, unknown>;
const isStr = (v: unknown): v is string => typeof v === 'string';
const present = (v: unknown): boolean => v !== undefined && v !== null && !(isStr(v) && v.trim() === '');

function text(e: Errs, key: string, v: unknown, o: { required?: boolean; min?: number; max: number; label?: string }): void {
  const label = o.label ?? key;
  if (!present(v)) {
    if (o.required) e.add(key, `${label} is required`);
    return;
  }
  if (!isStr(v)) return e.add(key, `${label} must be text`);
  const len = v.trim().length;
  if (o.min && len < o.min) e.add(key, `${label} must be at least ${o.min} characters`);
  else if (len > o.max) e.add(key, `${label} must be at most ${o.max} characters`);
}
function oneOf(e: Errs, key: string, v: unknown, list: readonly string[], label: string, required = true): void {
  if (!present(v)) {
    if (required) e.add(key, `${label} is required`);
    return;
  }
  if (!isStr(v) || !list.includes(v)) e.add(key, `${label} is not a valid choice`);
}
function date(e: Errs, key: string, v: unknown, label: string, required = false): boolean {
  if (!present(v)) {
    if (required) e.add(key, `${label} is required`);
    return false;
  }
  if (!isIsoDate(v)) {
    e.add(key, `${label} must be a valid date (YYYY-MM-DD)`);
    return false;
  }
  return true;
}
function money(e: Errs, key: string, v: unknown, label: string, required = false): void {
  if (!present(v)) {
    if (required) e.add(key, `${label} is required`);
    return;
  }
  if (typeof v !== 'number' || !Number.isFinite(v)) return e.add(key, `${label} must be a number`);
  if (v < 0) return e.add(key, `${label} must not be negative`);
  if (v > MAX_MONEY) return e.add(key, `${label} is too large`);
  if (Math.abs(round2(v) - v) > 1e-9) e.add(key, `${label} can have at most 2 decimals`);
}
function int(e: Errs, key: string, v: unknown, label: string, min: number, max: number, required = false): void {
  if (!present(v)) {
    if (required) e.add(key, `${label} is required`);
    return;
  }
  if (typeof v !== 'number' || !Number.isInteger(v)) return e.add(key, `${label} must be a whole number`);
  if (v < min || v > max) e.add(key, `${label} must be between ${min} and ${max}`);
}
function ordered(e: Errs, key: string, a: unknown, b: unknown, message: string): void {
  if (isIsoDate(a) && isIsoDate(b) && (b as string) < (a as string)) e.add(key, message);
}
function timestamp(e: Errs, key: string, v: unknown): void {
  if (present(v) && !isIsoDateTime(v)) e.add(key, `${key} must be an ISO timestamp`);
}
function partNumber(e: Errs, key: string, v: unknown): void {
  if (!present(v)) return e.add(key, 'Part number is required');
  if (!isStr(v)) return e.add(key, 'Part number must be text');
  if (!PART_NUMBER_RE.test(v)) return e.add(key, 'Part number must be 3-40 characters: A-Z, 0-9 and dashes');
  if (!pnKey(v).startsWith('SYN')) e.add(key, SYN_PART_NUMBER_MESSAGE);
}
function aircraftRef(e: Errs, v: unknown, required = false): void {
  if (!present(v)) {
    if (required) e.add('aircraftRef', 'Aircraft reference is required');
    return;
  }
  if (!isStr(v) || !AIRCRAFT_REF_RE.test(v)) e.add('aircraftRef', 'Aircraft reference must look like XX-SYN07 (synthetic)');
}
function number_(e: Errs, v: unknown, re: RegExp, label: string, example: string): void {
  if (!present(v)) return e.add('number', `${label} is required`);
  if (!isStr(v) || !re.test(v)) e.add('number', `${label} must look like ${example}`);
}
const others = <T extends { id: string }>(list: readonly T[] | undefined, selfId: string | undefined): T[] =>
  (list ?? []).filter((r) => r.id !== selfId);

const COUNTRY_RE = /^[A-Z]{2}$/;
function currencyCode(e: Errs, key: string, v: unknown, label: string, required: boolean): void {
  if (!present(v)) {
    if (required) e.add(key, `${label} is required`);
    return;
  }
  if (!isCurrencyCode(v)) e.add(key, `${label} must be one of ${CURRENCY_CODES.join(', ')}`);
}
function countryCode(e: Errs, key: string, v: unknown, label: string): void {
  if (!present(v)) return;
  if (!isStr(v) || !COUNTRY_RE.test(v)) e.add(key, `${label} must be a 2-letter country code, e.g. DE`);
}

// ------------------------------------------------------------ FX snapshot (schema v2, data-model s11.1)
export const FX_KEYS = ['baseCurrency', 'quoteCurrency', 'amountOriginal', 'amountBase', 'fxRate', 'fxRateDate', 'fxSource', 'fxRetrievedAt', 'manualReason'] as const;

/**
 * Validates an FxSnapshot found on a record (on write and on load). Errors are keyed `<key>` for structural problems and
 * `<key>.<field>` for field rules. `ownerCurrency` must equal `quoteCurrency`; `sourceAmount` (domain-computed from the
 * owning record; undefined when the record itself is invalid) must equal `amountOriginal`. Unknown keys, including
 * `__proto__` and `constructor`, invalidate the snapshot. Rate age is NOT checked here: old records stay valid.
 */
export function validateFxSnapshot(v: unknown, ownerCurrency: unknown, sourceAmount: number | undefined, key: string): FieldErrors {
  const e = new Errs();
  if (typeof v !== 'object' || v === null || Array.isArray(v)) {
    e.add(key, 'Exchange-rate snapshot must be an object');
    return e.map;
  }
  const o = v as Rec;
  const unknownKeys = Object.keys(o).filter((k) => !(FX_KEYS as readonly string[]).includes(k));
  if (unknownKeys.length) e.add(key, 'Exchange-rate snapshot has unknown fields');
  const f = (name: string) => `${key}.${name}`;
  if (o.baseCurrency !== BASE_CURRENCY) e.add(f('baseCurrency'), `Base currency must be ${BASE_CURRENCY}`);
  if (!isQuoteCurrency(o.quoteCurrency)) e.add(f('quoteCurrency'), 'Quote currency must be an allowed currency other than USD');
  else if (o.quoteCurrency !== ownerCurrency) e.add(f('quoteCurrency'), 'Quote currency must equal the record currency');
  const amountOk = typeof o.amountOriginal === 'number' && Number.isFinite(o.amountOriginal) && o.amountOriginal >= 0 && o.amountOriginal <= MAX_MONEY && Math.abs(round2(o.amountOriginal) - o.amountOriginal) <= 1e-9;
  if (!amountOk) e.add(f('amountOriginal'), 'Original amount must be a number from 0 to 99,999,999.99 with at most 2 decimals');
  else if (sourceAmount !== undefined && o.amountOriginal !== sourceAmount) e.add(f('amountOriginal'), 'Original amount must equal the record amount');
  const rateOk = typeof o.fxRate === 'number' && Number.isFinite(o.fxRate) && o.fxRate >= FX_RATE_MIN && o.fxRate <= FX_RATE_MAX;
  if (!rateOk) e.add(f('fxRate'), `Exchange rate must be a number between ${FX_RATE_MIN} and ${FX_RATE_MAX}`);
  if (amountOk && rateOk) {
    if (typeof o.amountBase !== 'number' || o.amountBase !== convertToBase(o.amountOriginal as number, o.fxRate as number)) {
      e.add(f('amountBase'), 'Base amount must equal the rounded original amount times the rate');
    }
  } else if (typeof o.amountBase !== 'number' || !Number.isFinite(o.amountBase)) e.add(f('amountBase'), 'Base amount must be a number');
  const dateOk = isIsoDate(o.fxRateDate);
  if (!dateOk) e.add(f('fxRateDate'), 'Rate date must be a valid date (YYYY-MM-DD)');
  const retrievedOk = isIsoDateTime(o.fxRetrievedAt);
  if (!retrievedOk) e.add(f('fxRetrievedAt'), 'Retrieval time must be an ISO timestamp');
  if (typeof o.fxSource !== 'string' || !(FX_SOURCES as readonly string[]).includes(o.fxSource)) e.add(f('fxSource'), 'Rate source is not a valid choice');
  if (dateOk && retrievedOk) {
    if (daysBetween((o.fxRetrievedAt as string).slice(0, 10), o.fxRateDate as string) > 1) e.add(f('fxRateDate'), 'Rate date cannot be after the retrieval date');
    if (o.fxSource === 'MANUAL' && o.fxRateDate !== (o.fxRetrievedAt as string).slice(0, 10)) e.add(f('fxRateDate'), 'A manual rate is dated on the day it was entered');
  }
  if (o.fxSource === 'MANUAL') {
    if (typeof o.manualReason !== 'string') e.add(f('manualReason'), 'A manual rate needs a reason');
    else {
      const clean = sanitizeText(o.manualReason);
      if (clean.length < 1 || clean.length > MANUAL_REASON_MAX) e.add(f('manualReason'), `Reason must be 1-${MANUAL_REASON_MAX} characters`);
      else if (clean !== o.manualReason) e.add(f('manualReason'), 'Reason contains unsupported characters');
    }
  } else if (o.manualReason !== undefined) e.add(f('manualReason'), 'A reason is only allowed with a manual rate');
  return e.map;
}

// ------------------------------------------------------------ supplier
export function validateSupplier(s: Partial<Supplier> | Rec, ctx: ValidationContext): FieldErrors {
  const e = new Errs();
  const v = s as Rec;
  number_(e, v.number, /^SUP-\d{4}$/, 'Supplier number', 'SUP-0004');
  text(e, 'name', v.name, { required: true, min: 2, max: 120, label: 'Name' });
  if (isStr(v.name) && v.name.trim().length >= 2 && !/\(fictional\)$/.test(v.name.trim())) {
    e.add('name', 'Supplier name must end with "(fictional)" (synthetic data only)');
  }
  oneOf(e, 'type', v.type, SUPPLIER_TYPES, 'Type');
  oneOf(e, 'approvalStatus', v.approvalStatus, SUPPLIER_APPROVAL_STATUSES, 'Approval status');
  text(e, 'approvalNotes', v.approvalNotes, { max: 2000, label: 'Approval notes' });
  if (!present(v.country)) e.add('country', 'Country is required');
  else if (!isStr(v.country) || !/^[A-Z]{2}$/.test(v.country)) e.add('country', 'Country must be a 2-letter code, e.g. DE');
  text(e, 'city', v.city, { max: 120, label: 'City' });
  text(e, 'contactName', v.contactName, { required: true, min: 2, max: 120, label: 'Contact name' });
  if (!present(v.contactEmail)) e.add('contactEmail', 'Contact email is required');
  else if (!isStr(v.contactEmail) || !EMAIL_RE.test(v.contactEmail.trim()) || v.contactEmail.length > 120) {
    e.add('contactEmail', 'Enter a valid email address (synthetic: example.com)');
  } else if (!/@example\.(com|org)$/i.test(v.contactEmail.trim())) {
    e.add('contactEmail', SYN_EMAIL_MESSAGE);
  }
  text(e, 'contactPhone', v.contactPhone, { max: 40, label: 'Phone' });
  text(e, 'certifications', v.certifications, { max: 2000, label: 'Certifications' });
  int(e, 'contractedTatDays', v.contractedTatDays, 'Contracted TAT (days)', 1, 730);
  int(e, 'qualityRating', v.qualityRating, 'Quality rating', 1, 5);
  text(e, 'notes', v.notes, { max: 2000, label: 'Notes' });
  const siblings = others(ctx.db?.suppliers, ctx.selfId);
  if (isStr(v.number) && siblings.some((x) => x.number === v.number)) e.add('number', 'Supplier number already exists');
  if (isStr(v.name) && siblings.some((x) => x.name.toLowerCase() === v.name?.toString().trim().toLowerCase())) {
    e.add('name', 'A supplier with this name already exists');
  }
  return e.map;
}

// ------------------------------------------------------------ purchase order
export function validatePurchaseOrder(p: Partial<PurchaseOrder> | Rec, ctx: ValidationContext): FieldErrors {
  const e = new Errs();
  const v = p as Rec;
  number_(e, v.number, /^PO-\d{2}-\d{4}$/, 'PO number', 'PO-26-0001');
  if (!present(v.supplierId)) e.add('supplierId', 'Supplier is required');
  else if (ctx.db?.suppliers && !ctx.db.suppliers.some((s) => s.id === v.supplierId)) e.add('supplierId', 'Supplier does not exist');
  oneOf(e, 'status', v.status, PO_STATUSES, 'Status');
  oneOf(e, 'priority', v.priority, PRIORITIES, 'Priority');
  const hasOrder = date(e, 'orderDate', v.orderDate, 'Order date', true);
  const hasPromised = date(e, 'promisedDeliveryDate', v.promisedDeliveryDate, 'Promised delivery date', true);
  if (hasOrder && hasPromised) ordered(e, 'promisedDeliveryDate', v.orderDate, v.promisedDeliveryDate, 'Promised date must be on or after the order date');
  date(e, 'originalPromisedDate', v.originalPromisedDate, 'Original promised date');
  const hasActual = date(e, 'actualDeliveryDate', v.actualDeliveryDate, 'Actual delivery date');
  if (hasActual) ordered(e, 'actualDeliveryDate', v.orderDate, v.actualDeliveryDate, 'Actual delivery cannot be before the order date');
  currencyCode(e, 'currency', v.currency, 'Currency', true);
  money(e, 'shippingCost', v.shippingCost, 'Shipping cost');
  aircraftRef(e, v.aircraftRef);
  text(e, 'notes', v.notes, { max: 2000, label: 'Notes' });
  text(e, 'cancelReason', v.cancelReason, { max: 500, label: 'Cancel reason' });
  (['submittedAt', 'acknowledgedAt', 'shippedAt', 'receivedAt', 'closedAt', 'cancelledAt'] as const).forEach((k) => timestamp(e, k, v[k]));

  if (!Array.isArray(v.lines) || v.lines.length < 1) e.add('lines', 'At least one line is required');
  else if (v.lines.length > 50) e.add('lines', 'At most 50 lines are allowed');
  else {
    v.lines.forEach((raw, i) => {
      const l = (raw ?? {}) as Rec;
      partNumber(e, `lines.${i}.partNumber`, l.partNumber);
      text(e, `lines.${i}.description`, l.description, { required: true, min: 2, max: 200, label: 'Description' });
      int(e, `lines.${i}.quantity`, l.quantity, 'Quantity', 1, 9999, true);
      money(e, `lines.${i}.unitPrice`, l.unitPrice, 'Unit price', true);
      oneOf(e, `lines.${i}.condition`, l.condition, CONDITION_CODES, 'Condition');
    });
  }

  const st = v.status as string;
  if (['DRAFT', 'SUBMITTED', 'ACKNOWLEDGED', 'SHIPPED'].includes(st) && present(v.actualDeliveryDate)) {
    e.add('actualDeliveryDate', 'Actual delivery date is only allowed once the order is received');
  }
  if (['RECEIVED', 'CLOSED'].includes(st) && !present(v.actualDeliveryDate)) {
    e.add('actualDeliveryDate', 'Actual delivery date is required for received orders');
  }
  if (['SUBMITTED', 'ACKNOWLEDGED', 'SHIPPED', 'RECEIVED', 'CLOSED'].includes(st) && !present(v.originalPromisedDate)) {
    e.add('originalPromisedDate', 'Original promised date is required once submitted');
  }
  if (st === 'CANCELLED' && !present(v.cancelReason)) e.add('cancelReason', 'Cancel reason is required');
  const siblings = others(ctx.db?.purchaseOrders, ctx.selfId);
  if (isStr(v.number) && siblings.some((x) => x.number === v.number)) e.add('number', 'PO number already exists');

  // schema v2: exchange-rate snapshot (written by submit only; absent in DRAFT and for USD orders)
  if (v.fx !== undefined) {
    if (st === 'DRAFT') e.add('fx', 'An exchange-rate snapshot is only recorded when the order is submitted');
    else if (!isQuoteCurrency(v.currency)) e.add('fx', 'USD orders have no exchange-rate snapshot');
    else {
      const linesOk = Array.isArray(v.lines) && v.lines.length >= 1 && v.lines.length <= 50 && !Object.keys(e.map).some((k) => k.startsWith('lines') || k === 'shippingCost');
      const source = linesOk ? poTotal(v as unknown as Pick<PurchaseOrder, 'lines' | 'shippingCost'>) : undefined;
      for (const [k, m] of Object.entries(validateFxSnapshot(v.fx, v.currency, source, 'fx'))) e.add(k, m);
    }
  }
  // schema v2: replacement link (set on create only; target is a PO of the same supplier cancelled after submit)
  if (present(v.replacesPoId)) {
    const pool = ctx.allPurchaseOrders ?? ctx.db?.purchaseOrders;
    if (!isStr(v.replacesPoId)) e.add('replacesPoId', 'Replaced order reference must be text');
    else if (pool) {
      const target = pool.find((x) => x.id === v.replacesPoId);
      if (v.replacesPoId === ctx.selfId || !target) e.add('replacesPoId', 'The order to replace does not exist');
      else if (target.status !== 'CANCELLED') e.add('replacesPoId', 'Only a cancelled order can be replaced');
      else if (!target.submittedAt) e.add('replacesPoId', 'An order cancelled while still a draft cannot be replaced; edit the draft instead');
      else if (target.supplierId !== v.supplierId) e.add('replacesPoId', 'The replacement must use the same supplier');
      else if (siblings.some((x) => x.replacesPoId === v.replacesPoId)) e.add('replacesPoId', 'This order has already been replaced');
    }
  }
  return e.map;
}

// ------------------------------------------------------------ spare part
export function validateSparePart(p: Partial<SparePart> | Rec, ctx: ValidationContext): FieldErrors {
  const e = new Errs();
  const v = p as Rec;
  partNumber(e, 'partNumber', v.partNumber);
  if (typeof v.isSerialized !== 'boolean') e.add('isSerialized', 'Serialized flag is required');
  const serialized = v.isSerialized === true;
  if (serialized) {
    if (!present(v.serialNumber)) e.add('serialNumber', 'Serial number required');
    else text(e, 'serialNumber', v.serialNumber, { min: 2, max: 40, label: 'Serial number' });
    if (v.quantity !== 1) e.add('quantity', 'Quantity must be 1 for serialized items');
    if (present(v.batchNumber)) e.add('batchNumber', 'Batch number is only for non-serialized items');
  } else {
    text(e, 'serialNumber', v.serialNumber, { min: 2, max: 40, label: 'Serial number' });
    text(e, 'batchNumber', v.batchNumber, { max: 40, label: 'Batch number' });
  }
  text(e, 'description', v.description, { required: true, min: 2, max: 200, label: 'Description' });
  if (present(v.ataChapter) && !(isStr(v.ataChapter) && /^\d{2}$/.test(v.ataChapter))) e.add('ataChapter', 'ATA chapter must be 2 digits, e.g. 29');
  if (!serialized) int(e, 'quantity', v.quantity, 'Quantity', 0, 999_999, true);
  oneOf(e, 'unitOfMeasure', v.unitOfMeasure, UNITS_OF_MEASURE, 'Unit of measure');
  oneOf(e, 'condition', v.condition, CONDITION_CODES, 'Condition code');
  text(e, 'location', v.location, { required: true, min: 2, max: 60, label: 'Location' });
  oneOf(e, 'status', v.status, PART_STATUSES, 'Status');
  money(e, 'unitCost', v.unitCost, 'Unit cost', true);
  aircraftRef(e, v.aircraftRef, v.status === 'INSTALLED');
  text(e, 'notes', v.notes, { max: 2000, label: 'Notes' });

  let docsOk = false;
  if (!Array.isArray(v.documents)) e.add('documents', 'Documents must be a list');
  else if (v.documents.length > 20) e.add('documents', 'At most 20 document references are allowed');
  else {
    docsOk = true;
    v.documents.forEach((raw, i) => {
      const d = (raw ?? {}) as Rec;
      oneOf(e, `documents.${i}.type`, d.type, DOCUMENT_TYPES, 'Document type');
      text(e, `documents.${i}.reference`, d.reference, { required: true, min: 2, max: 60, label: 'Document reference' });
      if (date(e, `documents.${i}.issueDate`, d.issueDate, 'Issue date') && (d.issueDate as string) > ctx.today) {
        e.add(`documents.${i}.issueDate`, 'Issue date cannot be in the future');
      }
      text(e, `documents.${i}.issuer`, d.issuer, { max: 120, label: 'Issuer' });
      text(e, `documents.${i}.notes`, d.notes, { max: 2000, label: 'Notes' });
    });
  }
  if ((v.status === 'IN_STOCK' || v.status === 'RESERVED') && docsOk) {
    if (isStr(v.condition) && !(STOCKABLE_CONDITIONS as readonly string[]).includes(v.condition)) {
      e.add('condition', CONDITION_NOT_STOCKABLE_MESSAGE);
    }
    if (partDocumentStatus(v as Pick<SparePart, 'documents' | 'isSerialized'>) !== 'DOCUMENTS_COMPLETE') {
      e.add('status', DOCUMENTS_MISSING_KEEP_QUARANTINE);
    }
  }
  if ((v.status === 'QUARANTINE' || v.status === 'QUARANTINE_SUSPECT') && !present(v.notes)) {
    e.add('notes', 'Enter the quarantine reason in the notes');
  }
  const siblings = others(ctx.db?.spareParts, ctx.selfId);
  if (isStr(v.partNumber) && siblings.length) {
    const key = pnKey(v.partNumber);
    if (serialized && isStr(v.serialNumber)) {
      const sn = pnKey(v.serialNumber);
      if (siblings.some((x) => x.isSerialized && pnKey(x.partNumber) === key && x.serialNumber && pnKey(x.serialNumber) === sn)) {
        e.add('serialNumber', 'This serial number already exists for this part number');
      }
    } else if (!serialized) {
      const loc = isStr(v.location) ? v.location.trim().toLowerCase() : '';
      if (siblings.some((x) => !x.isSerialized && pnKey(x.partNumber) === key && x.condition === v.condition && x.location.toLowerCase() === loc)) {
        e.add('partNumber', 'A record with this part number, condition and location exists. Edit its quantity instead.');
      }
    }
  }
  return e.map;
}

// ------------------------------------------------------------ repair order
const RO_RANK: Record<RoStatus, number> = {
  DRAFT: 0,
  SENT_TO_VENDOR: 1,
  RECEIVED_BY_VENDOR: 2,
  UNDER_EVALUATION: 3,
  QUOTE_APPROVED: 4,
  IN_REPAIR: 5,
  AWAITING_PARTS: 5,
  COMPLETED: 6,
  RETURNED: 7,
  RETURNED_AS_IS: -1,
  BER: -1,
  SCRAPPED: -1,
  CANCELLED: -1,
};

export function validateRepairOrder(r: Partial<RepairOrder> | Rec, ctx: ValidationContext): FieldErrors {
  const e = new Errs();
  const v = r as Rec;
  number_(e, v.number, /^RO-\d{2}-\d{4}$/, 'RO number', 'RO-26-0001');
  oneOf(e, 'itemType', v.itemType, REPAIR_ITEM_TYPES, 'Item type');
  partNumber(e, 'partNumber', v.partNumber);
  text(e, 'serialNumber', v.serialNumber, { required: true, min: 2, max: 40, label: 'Serial number' });
  text(e, 'description', v.description, { required: true, min: 2, max: 200, label: 'Description' });
  if (present(v.sparePartId) && ctx.db?.spareParts && !ctx.db.spareParts.some((x) => x.id === v.sparePartId)) {
    e.add('sparePartId', 'Linked spare part does not exist');
  }
  if (!present(v.vendorId)) e.add('vendorId', 'Vendor is required');
  else if (ctx.db?.suppliers && !ctx.db.suppliers.some((s) => s.id === v.vendorId)) e.add('vendorId', 'Vendor does not exist');
  oneOf(e, 'status', v.status, RO_STATUSES, 'Status');
  oneOf(e, 'priority', v.priority, PRIORITIES, 'Priority');
  text(e, 'workscope', v.workscope, { required: true, min: 2, max: 200, label: 'Workscope' });
  text(e, 'removalReason', v.removalReason, { max: 200, label: 'Removal reason' });
  const d = {
    removal: date(e, 'removalDate', v.removalDate, 'Removal date'),
    sent: date(e, 'sentDate', v.sentDate, 'Sent date'),
    recv: date(e, 'vendorReceivedDate', v.vendorReceivedDate, 'Vendor received date'),
    qr: date(e, 'quoteReceivedDate', v.quoteReceivedDate, 'Quote received date'),
    qa: date(e, 'quoteApprovedDate', v.quoteApprovedDate, 'Quote approved date'),
    exp: date(e, 'expectedCompletionDate', v.expectedCompletionDate, 'Expected completion date', true),
    done: date(e, 'completedDate', v.completedDate, 'Completed date'),
    ret: date(e, 'returnedDate', v.returnedDate, 'Received-back date'),
    closed: date(e, 'closedDate', v.closedDate, 'Closed date'),
  };
  void d;
  ordered(e, 'sentDate', v.removalDate, v.sentDate, 'Sent date cannot be before the removal date');
  ordered(e, 'vendorReceivedDate', v.sentDate, v.vendorReceivedDate, 'Vendor received date cannot be before the sent date');
  ordered(e, 'quoteReceivedDate', v.vendorReceivedDate, v.quoteReceivedDate, 'Quote received date cannot be before the vendor received date');
  ordered(e, 'quoteApprovedDate', v.quoteReceivedDate, v.quoteApprovedDate, 'Quote approved date cannot be before the quote received date');
  ordered(e, 'expectedCompletionDate', v.sentDate, v.expectedCompletionDate, 'Expected completion cannot be before the sent date');
  ordered(e, 'completedDate', v.vendorReceivedDate, v.completedDate, 'Completed date cannot be before the vendor received date');
  ordered(e, 'returnedDate', v.completedDate, v.returnedDate, 'Received-back date cannot be before the completed date');
  int(e, 'contractedTatDays', v.contractedTatDays, 'Contracted TAT (days)', 1, 730);
  currencyCode(e, 'currency', v.currency, 'Currency', true);
  money(e, 'estimatedCost', v.estimatedCost, 'Estimated cost', true);
  money(e, 'quotedCost', v.quotedCost, 'Quoted cost');
  money(e, 'finalCost', v.finalCost, 'Final cost');
  oneOf(e, 'outcome', v.outcome, REPAIR_OUTCOMES, 'Outcome', false);
  if (present(v.isWarrantyClaim) && typeof v.isWarrantyClaim !== 'boolean') e.add('isWarrantyClaim', 'Warranty flag must be yes or no');
  aircraftRef(e, v.aircraftRef);
  text(e, 'closeReason', v.closeReason, { max: 500, label: 'Reason' });
  text(e, 'notes', v.notes, { max: 2000, label: 'Notes' });

  const rank = RO_RANK[v.status as RoStatus] ?? -1;
  const need = (key: string, label: string, min: number) => {
    if (rank >= min && !present(v[key])) e.add(key, `${label} is required at this status`);
  };
  need('sentDate', 'Sent date', 1);
  need('vendorReceivedDate', 'Vendor received date', 2);
  if (rank >= 4 && rank <= 5) {
    need('quoteReceivedDate', 'Quote received date', 4);
    need('quoteApprovedDate', 'Quote approved date', 4);
    need('quotedCost', 'Quoted cost', 4);
  }
  need('completedDate', 'Completed date', 6);
  need('finalCost', 'Final cost', 6);
  need('returnedDate', 'Received-back date', 7);
  if (v.status === 'COMPLETED' || v.status === 'RETURNED') need('outcome', 'Outcome', 0);
  if (['BER', 'SCRAPPED', 'RETURNED_AS_IS', 'CANCELLED'].includes(v.status as string)) {
    if (!present(v.closeReason)) e.add('closeReason', 'Reason is required');
    if (!present(v.closedDate)) e.add('closedDate', 'Closed date is required');
  }
  if (v.status === 'BER' && v.outcome !== 'BER') e.add('outcome', 'Outcome must be BER');
  if (v.status === 'SCRAPPED' && v.outcome !== 'SCRAPPED') e.add('outcome', 'Outcome must be Scrapped');
  if (v.status === 'RETURNED_AS_IS' && v.outcome !== 'RETURNED_AS_IS') e.add('outcome', 'Outcome must be Returned as-is');
  const siblings = others(ctx.db?.repairOrders, ctx.selfId);
  if (isStr(v.number) && siblings.some((x) => x.number === v.number)) e.add('number', 'RO number already exists');

  // schema v2: exchange-rate snapshots (written by approve_quote / complete only; never for USD)
  const snapshotOwner = (key: 'quotedFx' | 'finalFx', amountKey: 'quotedCost' | 'finalCost', gate: boolean, gateMessage: string) => {
    if (v[key] === undefined) return;
    if (!isQuoteCurrency(v.currency)) return e.add(key, 'USD repair orders have no exchange-rate snapshot');
    if (!gate) return e.add(key, gateMessage);
    const amount = v[amountKey];
    const source = typeof amount === 'number' && Number.isFinite(amount) && !(amountKey in e.map) ? amount : undefined;
    for (const [k, m] of Object.entries(validateFxSnapshot(v[key], v.currency, source, key))) e.add(k, m);
  };
  snapshotOwner('quotedFx', 'quotedCost', present(v.quoteApprovedDate), 'The quote exchange rate is recorded when the quote is approved');
  snapshotOwner('finalFx', 'finalCost', v.finalCost !== undefined && v.finalCost !== null, 'The final-cost exchange rate is recorded when the repair is completed');
  return e.map;
}

// ------------------------------------------------------------ shipment
export function validateShipment(s: Partial<Shipment> | Rec, ctx: ValidationContext): FieldErrors {
  const e = new Errs();
  const v = s as Rec;
  number_(e, v.number, /^SH-\d{2}-\d{4}$/, 'Shipment number', 'SH-26-0001');
  oneOf(e, 'direction', v.direction, SHIPMENT_DIRECTIONS, 'Direction');
  oneOf(e, 'mode', v.mode, SHIPMENT_MODES, 'Mode');
  oneOf(e, 'reason', v.reason, SHIPMENT_REASONS, 'Reason for movement');
  text(e, 'carrier', v.carrier, { required: true, min: 2, max: 120, label: 'Carrier' });
  const status = v.status as string;
  if (!present(v.trackingNumber)) {
    if (!['BOOKED', 'CANCELLED'].includes(status)) e.add('trackingNumber', 'Tracking number is required once the shipment has left BOOKED');
  } else if (!isStr(v.trackingNumber) || !TRACKING_RE.test(v.trackingNumber)) {
    e.add('trackingNumber', 'Tracking number must be 3-40 characters: A-Z, 0-9 and dashes');
  }
  text(e, 'origin', v.origin, { required: true, min: 2, max: 60, label: 'Origin' });
  text(e, 'destination', v.destination, { required: true, min: 2, max: 60, label: 'Destination' });
  if (isStr(v.origin) && isStr(v.destination) && v.origin.trim().toLowerCase() === v.destination.trim().toLowerCase() && v.origin.trim()) {
    e.add('destination', 'Destination must differ from the origin');
  }
  if (typeof v.isInternational !== 'boolean') e.add('isInternational', 'International flag is required');
  if (typeof v.isDangerousGoods !== 'boolean') e.add('isDangerousGoods', 'DG flag is required');
  oneOf(e, 'status', v.status, SHIPMENT_STATUSES, 'Status');
  oneOf(e, 'customsStatus', v.customsStatus, CUSTOMS_STATUSES, 'Customs status');
  text(e, 'customsHoldReason', v.customsHoldReason, { max: 500, label: 'Hold reason' });
  const hasShip = date(e, 'shipDate', v.shipDate, 'Ship date', true);
  const hasExp = date(e, 'expectedDeliveryDate', v.expectedDeliveryDate, 'Expected delivery date', true);
  if (hasShip && hasExp) ordered(e, 'expectedDeliveryDate', v.shipDate, v.expectedDeliveryDate, 'Expected delivery must be on or after the ship date');
  const hasAct = date(e, 'actualDeliveryDate', v.actualDeliveryDate, 'Actual delivery date');
  if (hasAct) ordered(e, 'actualDeliveryDate', v.shipDate, v.actualDeliveryDate, 'Actual delivery cannot be before the ship date');
  if (status === 'DELIVERED' && !present(v.actualDeliveryDate)) e.add('actualDeliveryDate', 'Actual delivery date is required when delivered');
  if (status !== 'DELIVERED' && present(v.actualDeliveryDate)) e.add('actualDeliveryDate', 'Actual delivery date is only allowed when delivered');
  if (present(v.purchaseOrderId) && present(v.repairOrderId)) e.add('repairOrderId', 'Link either a purchase order or a repair order, not both');
  if (present(v.purchaseOrderId)) {
    if (v.direction !== 'INBOUND') e.add('purchaseOrderId', 'Only inbound shipments can link a purchase order');
    if (ctx.db?.purchaseOrders && !ctx.db.purchaseOrders.some((x) => x.id === v.purchaseOrderId)) e.add('purchaseOrderId', 'Linked purchase order does not exist');
  }
  if (present(v.repairOrderId) && ctx.db?.repairOrders && !ctx.db.repairOrders.some((x) => x.id === v.repairOrderId)) {
    e.add('repairOrderId', 'Linked repair order does not exist');
  }
  oneOf(e, 'incoterm', v.incoterm, INCOTERMS, 'Incoterm', false);
  text(e, 'incotermPlace', v.incotermPlace, { max: 60, label: 'Incoterm place' });
  money(e, 'declaredValue', v.declaredValue, 'Declared value');
  currencyCode(e, 'declaredValueCurrency', v.declaredValueCurrency, 'Declared value currency', present(v.declaredValue));
  countryCode(e, 'originCountry', v.originCountry, 'Origin country');
  countryCode(e, 'destinationCountry', v.destinationCountry, 'Destination country');
  text(e, 'dgDeclarationRef', v.dgDeclarationRef, { max: 60, label: 'DG declaration reference' });
  text(e, 'exportClassification', v.exportClassification, { max: 60, label: 'Export classification' });
  text(e, 'screeningRef', v.screeningRef, { max: 60, label: 'Screening reference' });
  text(e, 'invoiceRef', v.invoiceRef, { max: 60, label: 'Invoice reference' });
  text(e, 'notes', v.notes, { max: 2000, label: 'Notes' });
  text(e, 'exceptionNote', v.exceptionNote, { max: 500, label: 'Exception note' });
  text(e, 'cancelReason', v.cancelReason, { max: 500, label: 'Cancel reason' });
  (['shippedAt', 'arrivedAt', 'customsHeldAt', 'customsReleasedAt', 'exceptionAt', 'cancelledAt'] as const).forEach((k) => timestamp(e, k, v[k]));

  // customs invariants (status CUSTOMS_HOLD <=> customsStatus HELD; EXCEPTION may keep HELD)
  if (status === 'CUSTOMS_HOLD' && v.customsStatus !== 'HELD') e.add('customsStatus', 'Customs hold requires customs status Held');
  if (v.customsStatus === 'HELD' && status !== 'CUSTOMS_HOLD' && status !== 'EXCEPTION') {
    e.add('customsStatus', 'Customs status Held only applies to a shipment on customs hold');
  }
  if (v.customsStatus === 'HELD' && !present(v.customsHoldReason)) e.add('customsHoldReason', 'Hold reason is required');
  if (v.customsStatus === 'NOT_REQUIRED' && v.isInternational === true && status !== 'CANCELLED') {
    e.add('customsStatus', 'International shipments need a customs status other than Not required');
  }
  if (status === 'DELIVERED' && v.isInternational === true && v.customsStatus !== 'RELEASED') {
    e.add('customsStatus', 'International shipments need customs Released before delivery');
  }
  if (status === 'EXCEPTION' && !present(v.exceptionNote)) e.add('exceptionNote', 'Exception note is required');
  if (status === 'CANCELLED' && !present(v.cancelReason)) e.add('cancelReason', 'Cancel reason is required');
  const siblings = others(ctx.db?.shipments, ctx.selfId);
  if (isStr(v.number) && siblings.some((x) => x.number === v.number)) e.add('number', 'Shipment number already exists');
  return e.map;
}

// ------------------------------------------------------------ activity
export function validateActivityEntry(a: Partial<ActivityLogEntry> | Rec): FieldErrors {
  const e = new Errs();
  const v = a as Rec;
  if (!present(v.id) || !isStr(v.id)) e.add('id', 'id is required');
  if (!isIsoDateTime(v.at)) e.add('at', 'at must be an ISO timestamp');
  text(e, 'actor', v.actor, { required: true, max: 120 });
  oneOf(e, 'entity', v.entity, ENTITY_TYPES, 'entity');
  text(e, 'entityId', v.entityId, { required: true, max: 60 });
  text(e, 'entityLabel', v.entityLabel, { required: true, max: 120 });
  oneOf(e, 'action', v.action, ACTIVITY_ACTIONS, 'action');
  text(e, 'summary', v.summary, { required: true, max: 300 });
  return e.map;
}

export const VALIDATORS = {
  suppliers: validateSupplier,
  purchaseOrders: validatePurchaseOrder,
  spareParts: validateSparePart,
  repairOrders: validateRepairOrder,
  shipments: validateShipment,
} as const;

export function validateRecord(collection: CollectionName, record: unknown, ctx: ValidationContext): FieldErrors {
  return (VALIDATORS[collection] as (r: Rec, c: ValidationContext) => FieldErrors)(record as Rec, ctx);
}

// ------------------------------------------------------------ normalisation
const LINE_KEYS = ['id', 'partNumber', 'description', 'quantity', 'unitPrice', 'condition'];
const DOC_KEYS = ['id', 'type', 'reference', 'issuer', 'issueDate', 'notes'];
const BASE = ['id', 'createdAt', 'updatedAt'];
export const KNOWN_KEYS: Record<CollectionName, readonly string[]> = {
  suppliers: [...BASE, 'number', 'name', 'type', 'approvalStatus', 'approvalNotes', 'country', 'city', 'contactName', 'contactEmail', 'contactPhone', 'certifications', 'contractedTatDays', 'qualityRating', 'notes'],
  purchaseOrders: [...BASE, 'number', 'supplierId', 'status', 'priority', 'orderDate', 'promisedDeliveryDate', 'originalPromisedDate', 'actualDeliveryDate', 'currency', 'lines', 'shippingCost', 'aircraftRef', 'notes', 'submittedAt', 'acknowledgedAt', 'shippedAt', 'receivedAt', 'closedAt', 'cancelledAt', 'cancelReason', 'fx', 'replacesPoId'],
  spareParts: [...BASE, 'partNumber', 'isSerialized', 'serialNumber', 'batchNumber', 'description', 'ataChapter', 'quantity', 'unitOfMeasure', 'condition', 'location', 'status', 'documents', 'unitCost', 'aircraftRef', 'notes'],
  repairOrders: [...BASE, 'number', 'itemType', 'partNumber', 'serialNumber', 'description', 'sparePartId', 'vendorId', 'status', 'priority', 'workscope', 'removalReason', 'removalDate', 'sentDate', 'vendorReceivedDate', 'quoteReceivedDate', 'quoteApprovedDate', 'expectedCompletionDate', 'completedDate', 'returnedDate', 'closedDate', 'closeReason', 'contractedTatDays', 'currency', 'estimatedCost', 'quotedCost', 'finalCost', 'quotedFx', 'finalFx', 'outcome', 'isWarrantyClaim', 'aircraftRef', 'notes'],
  shipments: [...BASE, 'number', 'direction', 'mode', 'reason', 'carrier', 'trackingNumber', 'origin', 'destination', 'isInternational', 'status', 'customsStatus', 'customsHoldReason', 'shipDate', 'expectedDeliveryDate', 'actualDeliveryDate', 'purchaseOrderId', 'repairOrderId', 'incoterm', 'incotermPlace', 'declaredValue', 'declaredValueCurrency', 'originCountry', 'destinationCountry', 'isDangerousGoods', 'dgDeclarationRef', 'exportClassification', 'screeningRef', 'invoiceRef', 'notes', 'shippedAt', 'arrivedAt', 'customsHeldAt', 'customsReleasedAt', 'exceptionAt', 'exceptionNote', 'cancelledAt', 'cancelReason'],
};
const MONEY_KEYS = new Set(['unitPrice', 'shippingCost', 'unitCost', 'estimatedCost', 'quotedCost', 'finalCost', 'declaredValue']);
const UPPER_KEYS = new Set(['partNumber', 'trackingNumber']);

function pick(raw: unknown, keys: readonly string[]): Rec {
  const out: Rec = Object.create(null) as Rec;
  if (typeof raw !== 'object' || raw === null) return {};
  const src = raw as Rec;
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(src, k) && src[k] !== undefined) out[k] = src[k];
  }
  return { ...out };
}
function clean(rec: Rec, rowKeys?: { lines?: readonly string[]; documents?: readonly string[] }): Rec {
  const out: Rec = {};
  for (const [k, val] of Object.entries(rec)) {
    if (isStr(val)) {
      const t = val.trim();
      if (t === '') continue;
      out[k] = UPPER_KEYS.has(k) ? t.toUpperCase() : t;
    } else if (typeof val === 'number' && MONEY_KEYS.has(k) && Number.isFinite(val)) {
      out[k] = round2(val);
    } else if (val === null) {
      continue;
    } else if (Array.isArray(val) && rowKeys && (k === 'lines' || k === 'documents')) {
      const keys = rowKeys[k] ?? [];
      out[k] = val.map((row) => clean(pick(row, keys)));
    } else out[k] = val;
  }
  return out;
}
/**
 * Rebuild a record from known keys only (drops unknown / prototype-polluting keys), trims strings, removes empty
 * values, upper-cases part and tracking numbers and rounds money to 2 decimals. Used on create/update and on load.
 */
export function normalizeRecord(collection: CollectionName, raw: unknown): Rec {
  return clean(pick(raw, KNOWN_KEYS[collection]), { lines: LINE_KEYS, documents: DOC_KEYS });
}
/**
 * Rebuilds `settings` from stored data (schema v2): missing or non-object -> {}, unknown keys dropped, an invalid
 * `homeCountry` removed and counted in `dropped`. Never throws; ignores prototype keys.
 */
export function normalizeSettings(raw: unknown): { settings: DbSettings; dropped: number } {
  const settings: DbSettings = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { settings, dropped: 0 };
  let dropped = 0;
  for (const k of SETTINGS_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(raw, k)) continue;
    const val = (raw as Rec)[k];
    if (val === undefined || val === null) continue;
    if (typeof val === 'string' && COUNTRY_RE.test(val)) settings[k] = val;
    else dropped++;
  }
  return { settings, dropped };
}
export function pickActivityEntry(raw: unknown): Rec {
  return pick(raw, ['id', 'at', 'actor', 'entity', 'entityId', 'entityLabel', 'action', 'fromStatus', 'toStatus', 'summary']);
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}

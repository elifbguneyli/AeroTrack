/**
 * State machines for PurchaseOrder, RepairOrder and Shipment (BA doc sections 1-3, ADR-0004 D1, review decisions).
 * Transition tables are data; applyTransition() is pure: it returns a new entity or a structured error, never throws.
 * Statuses change ONLY through these tables (V1-BR-01/10/30).
 */
import { isIsoDate } from './dates';
import { daysBetween } from './dates';
import { isCurrencyCode, resolveFxSnapshot, type FxCandidate, type FxReasonCode } from './money';
import {
  PO_STATUS_LABELS,
  RO_STATUS_LABELS,
  SHIPMENT_STATUS_LABELS,
  VERIFICATION_HINT,
} from './labels';
import {
  COMPLETE_OUTCOMES,
  isSupplierBlocked,
  poTotal,
  quoteExceedsEstimate,
  shipmentChecklist,
  supplierBlockedMessage,
  supplierWarning,
} from './rules';
import {
  validatePurchaseOrder,
  validateRepairOrder,
  validateShipment,
  TRACKING_RE,
  type FieldErrors,
} from './validation';
import type {
  CurrencyCode,
  DbData,
  IsoDate,
  IsoDateTime,
  PoStatus,
  PurchaseOrder,
  RepairOrder,
  RepairOutcome,
  RoStatus,
  Shipment,
  ShipmentStatus,
  Supplier,
} from './types';

export type TransitionEntityType = 'PURCHASE_ORDER' | 'REPAIR_ORDER' | 'SHIPMENT';

export type PayloadField =
  | 'date'
  | 'reason'
  | 'note'
  | 'quotedCost'
  | 'finalCost'
  | 'outcome'
  | 'target'
  | 'customsHoldReason'
  | 'promisedDeliveryDate'
  | 'trackingNumber';

/**
 * Union of every payload field an event may use; each event documents which it reads (`requires` / `optional`).
 * `currency` (record_quote) and `fx` (commitment transitions) are structured, not form text: they are deliberately not
 * listed in `requires`/`optional`; `ActionInfo.needsFx` tells the UI when a rate candidate is expected.
 */
export interface TransitionPayload {
  /** Event date (default today): sent/received/completed/delivered date etc. */
  date?: IsoDate;
  reason?: string;
  note?: string;
  quotedCost?: number;
  finalCost?: number;
  outcome?: RepairOutcome;
  /** `resume` on a shipment: IN_TRANSIT or AT_CUSTOMS. */
  target?: ShipmentStatus;
  customsHoldReason?: string;
  promisedDeliveryDate?: IsoDate;
  trackingNumber?: string;
  /** `record_quote`: sets the RO currency atomically with the quote (only while no quote is recorded yet). */
  currency?: CurrencyCode;
  /**
   * Rate candidate for a commitment transition of a non-USD record (PO `submit`, RO `approve_quote`, RO `complete`).
   * Amounts are never taken from it: the domain computes them from the record. Rejected on a USD record.
   */
  fx?: FxCandidate;
}

export interface TransitionDef<S extends string> {
  event: string;
  label: string;
  from: readonly S[];
  /** Possible target statuses (one, or several when the event chooses by payload/state). */
  to: readonly S[];
  requires: readonly PayloadField[];
  optional: readonly PayloadField[];
  destructive?: boolean;
  /** BA transition id, for traceability. */
  ref: string;
}

export type TransitionErrorCode =
  | 'INVALID_TRANSITION'
  | 'GUARD_FAILED'
  | 'SUPPLIER_BLOCKED'
  | 'CHECKLIST_INCOMPLETE'
  | 'VALIDATION';
export interface TransitionFailure {
  code: TransitionErrorCode;
  message: string;
  fieldErrors?: FieldErrors;
  /** Stable machine code when the failure is about the exchange rate (see FX_REASON_CODES). */
  reasonCode?: FxReasonCode;
}
export type TransitionResult<T> =
  | { ok: true; entity: T; event: string; from: string; to: string; warnings: string[]; summary: string }
  | { ok: false; error: TransitionFailure };

export interface TransitionContext {
  /** Supplier of the PO / vendor of the RO (needed for the V1-BR-20 block and warnings). */
  supplier?: Supplier;
  /** Timestamp for `<event>At` fields; defaults to `${today}T12:00:00.000Z` (deterministic). */
  now?: IsoDateTime;
  db?: Partial<DbData>;
}

const def = <S extends string>(
  ref: string,
  event: string,
  label: string,
  from: readonly S[],
  to: readonly S[],
  requires: readonly PayloadField[] = [],
  optional: readonly PayloadField[] = ['date'],
  destructive = false,
): TransitionDef<S> => ({ ref, event, label, from, to, requires, optional, destructive });

// ------------------------------------------------------------ tables
export const PO_TRANSITIONS: readonly TransitionDef<PoStatus>[] = [
  def('PO-T1', 'submit', 'Submit', ['DRAFT'], ['SUBMITTED'], [], []),
  def('PO-T2', 'acknowledge', 'Mark acknowledged', ['SUBMITTED'], ['ACKNOWLEDGED'], [], ['promisedDeliveryDate']),
  def('PO-T3/T4', 'ship', 'Mark shipped', ['SUBMITTED', 'ACKNOWLEDGED'], ['SHIPPED'], [], []),
  def('PO-T5', 'receive', 'Mark received', ['SHIPPED'], ['RECEIVED'], [], ['date']),
  def('PO-T6', 'close', 'Close', ['RECEIVED'], ['CLOSED'], [], []),
  def('PO-T7', 'cancel', 'Cancel', ['DRAFT', 'SUBMITTED', 'ACKNOWLEDGED'], ['CANCELLED'], ['reason'], [], true),
];

export const RO_TRANSITIONS: readonly TransitionDef<RoStatus>[] = [
  def('RO-T1', 'send', 'Send to vendor', ['DRAFT'], ['SENT_TO_VENDOR']),
  def('RO-T2', 'vendor_receive', 'Mark received by vendor', ['SENT_TO_VENDOR'], ['RECEIVED_BY_VENDOR']),
  def('RO-T3', 'begin_evaluation', 'Begin evaluation', ['RECEIVED_BY_VENDOR'], ['UNDER_EVALUATION'], [], []),
  def('RO-T4', 'record_quote', 'Record quote', ['UNDER_EVALUATION'], ['UNDER_EVALUATION'], ['quotedCost'], ['date']),
  def('RO-T5', 'approve_quote', 'Approve quote', ['UNDER_EVALUATION'], ['QUOTE_APPROVED']),
  def('D-12', 'decline_quote', 'Decline quote (return as-is)', ['UNDER_EVALUATION'], ['RETURNED_AS_IS'], ['reason'], ['date'], true),
  def('RO-T6', 'start_repair', 'Start repair', ['QUOTE_APPROVED'], ['IN_REPAIR'], [], []),
  def('RO-T7', 'hold_for_parts', 'Hold for parts', ['IN_REPAIR'], ['AWAITING_PARTS'], [], []),
  def('RO-T8', 'resume', 'Resume repair', ['AWAITING_PARTS'], ['IN_REPAIR'], [], []),
  def('RO-T9', 'complete', 'Record repair completed (vendor-reported)', ['IN_REPAIR', 'UNDER_EVALUATION'], ['COMPLETED'], ['outcome', 'finalCost'], ['date']),
  def('RO-T10', 'receive_back', 'Receive back from vendor', ['COMPLETED'], ['RETURNED']),
  def('RO-T11', 'declare_ber', 'Declare BER', ['UNDER_EVALUATION', 'IN_REPAIR'], ['BER'], ['reason'], ['date'], true),
  def('RO-T12', 'scrap', 'Scrap', ['UNDER_EVALUATION', 'IN_REPAIR', 'AWAITING_PARTS'], ['SCRAPPED'], ['reason'], ['date'], true),
  def(
    'RO-T13',
    'cancel',
    'Cancel',
    ['DRAFT', 'SENT_TO_VENDOR', 'RECEIVED_BY_VENDOR', 'UNDER_EVALUATION', 'QUOTE_APPROVED', 'IN_REPAIR', 'AWAITING_PARTS'],
    ['CANCELLED'],
    ['reason'],
    ['date'],
    true,
  ),
];

export const SHIPMENT_TRANSITIONS: readonly TransitionDef<ShipmentStatus>[] = [
  def('SH-T1', 'depart', 'Depart', ['BOOKED'], ['IN_TRANSIT'], [], ['trackingNumber']),
  def('SH-T2', 'arrive_customs', 'Arrive at customs', ['IN_TRANSIT'], ['AT_CUSTOMS'], [], []),
  def('SH-T3', 'hold', 'Record customs hold', ['AT_CUSTOMS'], ['CUSTOMS_HOLD'], ['customsHoldReason'], []),
  def('SH-T4/T5', 'release', 'Record customs release', ['CUSTOMS_HOLD', 'AT_CUSTOMS'], ['AT_CUSTOMS', 'IN_TRANSIT'], [], []),
  def('SH-T6', 'deliver', 'Mark delivered', ['IN_TRANSIT'], ['DELIVERED'], [], ['date']),
  def('SH-T7', 'flag_exception', 'Flag exception', ['BOOKED', 'IN_TRANSIT', 'AT_CUSTOMS', 'CUSTOMS_HOLD'], ['EXCEPTION'], ['note'], []),
  def('SH-T8', 'resume', 'Resume', ['EXCEPTION'], ['IN_TRANSIT', 'AT_CUSTOMS', 'CUSTOMS_HOLD'], [], ['target']),
  def('SH-T9', 'cancel', 'Cancel', ['BOOKED', 'IN_TRANSIT', 'EXCEPTION'], ['CANCELLED'], ['reason'], [], true),
];

const TABLES = {
  PURCHASE_ORDER: PO_TRANSITIONS,
  REPAIR_ORDER: RO_TRANSITIONS,
  SHIPMENT: SHIPMENT_TRANSITIONS,
} as const;

export interface ActionInfo {
  event: string;
  label: string;
  to: readonly string[];
  requires: readonly PayloadField[];
  optional: readonly PayloadField[];
  destructive: boolean;
  /** Set when a static guard already blocks the action (UI: disable + show this text). */
  blockedReason?: string;
  /** Commitment transition on a non-USD record: the caller must offer a rate candidate (`payload.fx`). */
  needsFx?: boolean;
  /** Currency the rate is for, when `needsFx`. */
  fxCurrency?: Exclude<CurrencyCode, 'USD'>;
}

/** Events that write an exchange-rate snapshot on a non-USD record (data-model s11.3). */
const FX_EVENTS: Record<TransitionEntityType, readonly string[]> = {
  PURCHASE_ORDER: ['submit'],
  REPAIR_ORDER: ['approve_quote', 'complete'],
  SHIPMENT: [],
};
function fxCurrencyFor(kind: TransitionEntityType, entity: PurchaseOrder | RepairOrder | Shipment, event: string): Exclude<CurrencyCode, 'USD'> | undefined {
  if (!FX_EVENTS[kind].includes(event)) return undefined;
  const c = (entity as PurchaseOrder | RepairOrder).currency;
  return c && c !== 'USD' ? c : undefined;
}

// ------------------------------------------------------------ helpers
const fail = (code: TransitionErrorCode, message: string, fieldErrors?: FieldErrors): { error: TransitionFailure } => ({
  error: { code, message, ...(fieldErrors ? { fieldErrors } : {}) },
});
type Step<T> = { to: string; patch: Partial<T>; warnings?: string[]; summary?: string; detail?: string } | { error: TransitionFailure };

const fxFail = (reasonCode: FxReasonCode, message: string): { error: TransitionFailure } => ({
  error: { code: 'GUARD_FAILED', message, fieldErrors: { fx: message }, reasonCode },
});
/** Builds the snapshot for a commitment transition (or rejects a candidate offered on a USD record). */
function fxStep(currency: CurrencyCode, amount: number, candidate: unknown, now: IsoDateTime) {
  if (currency === 'USD') {
    return candidate === undefined || candidate === null ? ({ snapshot: undefined } as const) : fxFail('FX_CANDIDATE_NOT_ALLOWED', 'A USD record needs no exchange rate');
  }
  const res = resolveFxSnapshot({ currency, amount, candidate, nowIso: now });
  return res.ok ? ({ snapshot: res.snapshot, warnings: res.warnings, detail: res.detail } as const) : fxFail(res.reasonCode, res.message);
}

const hasText = (v: string | undefined): v is string => !!v && v.trim().length > 0;
const needReason = (v: string | undefined, key = 'reason', label = 'Reason') =>
  hasText(v) ? undefined : fail('GUARD_FAILED', `${label} is required`, { [key]: `${label} is required` });

/** Static preconditions that do not depend on payload (used by availableActions and applyTransition). */
function preflight(kind: TransitionEntityType, entity: PurchaseOrder | RepairOrder | Shipment, event: string, ctx: TransitionContext): string | undefined {
  if ((kind === 'PURCHASE_ORDER' && event === 'submit') || (kind === 'REPAIR_ORDER' && event === 'send')) {
    if (ctx.supplier && isSupplierBlocked(ctx.supplier)) return supplierBlockedMessage(ctx.supplier);
  }
  if (kind === 'SHIPMENT') {
    const s = entity as Shipment;
    if (event === 'depart') {
      const cl = shipmentChecklist(s);
      if (cl.required && !cl.complete) return `${cl.summary}: record all references before departure (enter "N/A - reason" where not applicable).`;
    }
    if (event === 'arrive_customs' && !s.isInternational) return 'Only international shipments pass through customs.';
    if (event === 'deliver' && s.isInternational && s.customsStatus !== 'RELEASED') return 'Record the customs release before marking the shipment delivered.';
  }
  return undefined;
}

export function availableActions(
  kind: TransitionEntityType,
  entity: PurchaseOrder | RepairOrder | Shipment,
  ctx: TransitionContext = {},
): ActionInfo[] {
  const table = TABLES[kind] as readonly TransitionDef<string>[];
  const status = (entity as { status: string }).status;
  return table
    .filter((t) => t.from.includes(status))
    .map((t) => {
      const blockedReason = preflight(kind, entity, t.event, ctx);
      const fxCurrency = fxCurrencyFor(kind, entity, t.event);
      return {
        event: t.event,
        label: t.label,
        to: t.to,
        requires: t.requires,
        optional: t.optional,
        destructive: !!t.destructive,
        ...(blockedReason ? { blockedReason } : {}),
        ...(fxCurrency ? { needsFx: true, fxCurrency } : {}),
      };
    });
}

// ------------------------------------------------------------ handlers
function poStep(po: PurchaseOrder, event: string, p: TransitionPayload, d: IsoDate, now: IsoDateTime): Step<PurchaseOrder> {
  switch (event) {
    case 'submit': {
      if (po.lines.length < 1) return fail('GUARD_FAILED', 'Add at least one line before submitting', { lines: 'At least one line is required' });
      if (poTotal(po) <= 0) return fail('GUARD_FAILED', 'Order total must be greater than zero', { lines: 'Total must be greater than zero' });
      const fx = fxStep(po.currency, poTotal(po), p.fx, now);
      if ('error' in fx) return fx;
      return {
        to: 'SUBMITTED',
        patch: { submittedAt: now, originalPromisedDate: po.promisedDeliveryDate, ...(fx.snapshot ? { fx: fx.snapshot } : {}) },
        ...(fx.snapshot ? { warnings: fx.warnings, detail: fx.detail } : {}),
      };
    }
    case 'acknowledge': {
      const promised = p.promisedDeliveryDate ?? po.promisedDeliveryDate;
      if (!isIsoDate(promised)) return fail('GUARD_FAILED', 'Promised date is invalid', { promisedDeliveryDate: 'Enter a valid date' });
      if (promised < po.orderDate) return fail('GUARD_FAILED', 'Promised date must be on or after the order date', { promisedDeliveryDate: 'Promised date must be on or after the order date' });
      return { to: 'ACKNOWLEDGED', patch: { acknowledgedAt: now, promisedDeliveryDate: promised } };
    }
    case 'ship':
      return { to: 'SHIPPED', patch: { shippedAt: now } };
    case 'receive':
      if (po.submittedAt && d < po.submittedAt.slice(0, 10)) {
        return fail('GUARD_FAILED', 'Receipt date cannot be before the submit date', { date: 'Receipt date cannot be before the submit date' });
      }
      return { to: 'RECEIVED', patch: { receivedAt: now, actualDeliveryDate: d } };
    case 'close':
      return { to: 'CLOSED', patch: { closedAt: now } };
    case 'cancel': {
      const r = needReason(p.reason);
      if (r) return r;
      return { to: 'CANCELLED', patch: { cancelledAt: now, cancelReason: p.reason?.trim() } };
    }
    default:
      return fail('INVALID_TRANSITION', `Unknown event ${event}`);
  }
}

function roStep(ro: RepairOrder, event: string, p: TransitionPayload, d: IsoDate, now: IsoDateTime): Step<RepairOrder> {
  const warnings: string[] = [];
  switch (event) {
    case 'send':
      if (!(ro.estimatedCost > 0)) return fail('GUARD_FAILED', 'Estimated cost must be greater than zero before sending', { estimatedCost: 'Enter an estimate greater than zero' });
      return { to: 'SENT_TO_VENDOR', patch: { sentDate: d } };
    case 'vendor_receive':
      return { to: 'RECEIVED_BY_VENDOR', patch: { vendorReceivedDate: d } };
    case 'begin_evaluation':
      return { to: 'UNDER_EVALUATION', patch: {} };
    case 'record_quote': {
      if (typeof p.quotedCost !== 'number' || !(p.quotedCost > 0)) return fail('GUARD_FAILED', 'Quote amount must be greater than zero', { quotedCost: 'Enter a quote amount greater than zero' });
      const patch: Partial<RepairOrder> = { quoteReceivedDate: d, quotedCost: p.quotedCost };
      let detail: string | undefined;
      if (p.currency !== undefined && p.currency !== ro.currency) {
        if (!isCurrencyCode(p.currency)) return fail('GUARD_FAILED', 'Currency is not a valid choice', { currency: 'Choose an allowed currency' });
        if (ro.quotedCost !== undefined) return fail('GUARD_FAILED', 'Currency is fixed once a quote is recorded', { currency: 'Currency is fixed once a quote is recorded' });
        patch.currency = p.currency;
        if (ro.estimatedCost > 0) {
          // NTE is never compared across currencies and never converted: the estimate is cleared (stored as 0) and the check skipped.
          patch.estimatedCost = 0;
          detail = `Estimate cleared: it was in ${ro.currency} and the quote is in ${p.currency}`;
          warnings.push(`${detail}. The NTE comparison is skipped.`);
        }
      }
      if (quoteExceedsEstimate({ ...ro, ...patch })) warnings.push('Quote exceeds the estimate (NTE).');
      return { to: 'UNDER_EVALUATION', patch, warnings, summary: 'Quote recorded', ...(detail ? { detail } : {}) };
    }
    case 'approve_quote': {
      if (!ro.quoteReceivedDate || ro.quotedCost === undefined) return fail('GUARD_FAILED', 'Record the quote before approving it');
      if (quoteExceedsEstimate(ro)) warnings.push('Quote exceeds the estimate (NTE).');
      const fx = fxStep(ro.currency, ro.quotedCost, p.fx, now);
      if ('error' in fx) return fx;
      if (fx.snapshot) warnings.push(...fx.warnings);
      return { to: 'QUOTE_APPROVED', patch: { quoteApprovedDate: d, ...(fx.snapshot ? { quotedFx: fx.snapshot } : {}) }, warnings, ...(fx.snapshot ? { detail: fx.detail } : {}) };
    }
    case 'decline_quote': {
      const r = needReason(p.reason);
      if (r) return r;
      return { to: 'RETURNED_AS_IS', patch: { closedDate: d, closeReason: p.reason?.trim(), outcome: 'RETURNED_AS_IS' } };
    }
    case 'start_repair':
      return { to: 'IN_REPAIR', patch: {} };
    case 'hold_for_parts':
      return { to: 'AWAITING_PARTS', patch: {} };
    case 'resume':
      return { to: 'IN_REPAIR', patch: {} };
    case 'complete': {
      if (!p.outcome || !COMPLETE_OUTCOMES.includes(p.outcome)) return fail('GUARD_FAILED', 'Choose an outcome (vendor-reported)', { outcome: 'Choose an outcome' });
      if (ro.status === 'UNDER_EVALUATION' && p.outcome !== 'NFF' && p.outcome !== 'INSPECTED_TESTED') {
        return fail('GUARD_FAILED', 'From evaluation only No fault found or Inspected/tested can be completed directly', { outcome: 'Allowed from evaluation: No fault found, Inspected/tested' });
      }
      if (typeof p.finalCost !== 'number' || !Number.isFinite(p.finalCost) || p.finalCost < 0) return fail('GUARD_FAILED', 'Final cost must be zero or more', { finalCost: 'Enter the final cost' });
      // A zero final cost needs no rate (nothing to convert); a candidate offered for it is ignored on a non-USD record.
      const fx = p.finalCost === 0 && ro.currency !== 'USD' ? ({ snapshot: undefined } as const) : fxStep(ro.currency, p.finalCost, p.fx, now);
      if ('error' in fx) return fx;
      if (fx.snapshot) warnings.push(...fx.warnings);
      return {
        to: 'COMPLETED',
        patch: { completedDate: d, outcome: p.outcome, finalCost: p.finalCost, ...(fx.snapshot ? { finalFx: fx.snapshot } : {}) },
        warnings,
        ...(fx.snapshot ? { detail: fx.detail } : {}),
      };
    }
    case 'receive_back':
      return { to: 'RETURNED', patch: { returnedDate: d } };
    case 'declare_ber':
    case 'scrap':
    case 'cancel': {
      const r = needReason(p.reason);
      if (r) return r;
      const to = event === 'declare_ber' ? 'BER' : event === 'scrap' ? 'SCRAPPED' : 'CANCELLED';
      const patch: Partial<RepairOrder> = { closedDate: d, closeReason: p.reason?.trim() };
      if (to === 'BER') patch.outcome = 'BER';
      if (to === 'SCRAPPED') patch.outcome = 'SCRAPPED';
      return { to, patch };
    }
    default:
      return fail('INVALID_TRANSITION', `Unknown event ${event}`);
  }
}

function shipmentStep(s: Shipment, event: string, p: TransitionPayload, d: IsoDate, now: IsoDateTime): Step<Shipment> {
  switch (event) {
    case 'depart': {
      const tracking = (p.trackingNumber ?? s.trackingNumber ?? '').trim().toUpperCase();
      if (!tracking) return fail('GUARD_FAILED', 'Tracking number is required to depart', { trackingNumber: 'Tracking number is required' });
      if (!TRACKING_RE.test(tracking)) return fail('GUARD_FAILED', 'Tracking number format is invalid', { trackingNumber: 'Use 3-40 characters: A-Z, 0-9 and dashes' });
      const cl = shipmentChecklist(s);
      if (cl.required && !cl.complete) {
        const fe: FieldErrors = {};
        for (const i of cl.items) if (!i.done) fe[i.key] = `${i.label} ${VERIFICATION_HINT}`;
        return fail('CHECKLIST_INCOMPLETE', `${cl.summary}. Enter "N/A - reason" where an item does not apply.`, fe);
      }
      return { to: 'IN_TRANSIT', patch: { trackingNumber: tracking, shippedAt: now, customsStatus: s.isInternational ? 'PENDING' : 'NOT_REQUIRED' } };
    }
    case 'arrive_customs':
      if (!s.isInternational) return fail('GUARD_FAILED', 'Only international shipments pass through customs');
      return { to: 'AT_CUSTOMS', patch: { arrivedAt: now, customsStatus: 'PENDING' } };
    case 'hold': {
      const r = needReason(p.customsHoldReason, 'customsHoldReason', 'Hold reason');
      if (r) return r;
      return { to: 'CUSTOMS_HOLD', patch: { customsStatus: 'HELD', customsHoldReason: p.customsHoldReason?.trim(), customsHeldAt: now } };
    }
    case 'release':
      return {
        to: s.status === 'CUSTOMS_HOLD' ? 'AT_CUSTOMS' : 'IN_TRANSIT',
        patch: { customsStatus: 'RELEASED', customsReleasedAt: now },
      };
    case 'deliver':
      if (s.isInternational && s.customsStatus !== 'RELEASED') return fail('GUARD_FAILED', 'Customs release must be recorded before delivery');
      if (d < s.shipDate) return fail('GUARD_FAILED', 'Delivery date cannot be before the ship date', { date: 'Delivery date cannot be before the ship date' });
      return { to: 'DELIVERED', patch: { actualDeliveryDate: d } };
    case 'flag_exception': {
      const r = needReason(p.note, 'note', 'Exception note');
      if (r) return r;
      return { to: 'EXCEPTION', patch: { exceptionAt: now, exceptionNote: p.note?.trim() } };
    }
    case 'resume': {
      if (s.customsStatus === 'HELD') return { to: 'CUSTOMS_HOLD', patch: {} };
      const target = p.target ?? 'IN_TRANSIT';
      if (target !== 'IN_TRANSIT' && target !== 'AT_CUSTOMS') return fail('GUARD_FAILED', 'Resume to In transit or At customs', { target: 'Choose In transit or At customs' });
      if (target === 'AT_CUSTOMS' && !s.isInternational) return fail('GUARD_FAILED', 'Only international shipments can be at customs', { target: 'Choose In transit' });
      return { to: target, patch: {} };
    }
    case 'cancel': {
      const r = needReason(p.reason);
      if (r) return r;
      return { to: 'CANCELLED', patch: { cancelledAt: now, cancelReason: p.reason?.trim(), customsStatus: 'NOT_REQUIRED' } };
    }
    default:
      return fail('INVALID_TRANSITION', `Unknown event ${event}`);
  }
}

// ------------------------------------------------------------ apply
const LABELS: Record<TransitionEntityType, Record<string, string>> = {
  PURCHASE_ORDER: PO_STATUS_LABELS,
  REPAIR_ORDER: RO_STATUS_LABELS,
  SHIPMENT: SHIPMENT_STATUS_LABELS,
};

/**
 * Apply `event` to a PO, RO or Shipment. Pure: returns a new entity (timestamps/derived fields set, `updatedAt`
 * untouched) or `{ok:false, error}`. `today` is the local calendar date used as the default event date.
 */
export function applyTransition<T extends PurchaseOrder | RepairOrder | Shipment>(
  kind: TransitionEntityType,
  entity: T,
  event: string,
  payload: TransitionPayload = {},
  today: IsoDate,
  ctx: TransitionContext = {},
): TransitionResult<T> {
  const table = TABLES[kind] as readonly TransitionDef<string>[];
  const def_ = table.find((t) => t.event === event);
  const status = (entity as { status: string }).status;
  const labels = LABELS[kind];
  if (!def_) return { ok: false, error: { code: 'INVALID_TRANSITION', message: `Unknown event "${event}"` } };
  if (!def_.from.includes(status)) {
    return {
      ok: false,
      error: { code: 'INVALID_TRANSITION', message: `"${def_.label}" is not allowed while the status is ${labels[status] ?? status}` },
    };
  }
  const d = payload.date ?? today;
  if (!isIsoDate(d)) return { ok: false, error: { code: 'GUARD_FAILED', message: 'Date is invalid', fieldErrors: { date: 'Enter a valid date' } } };
  const now = ctx.now ?? `${today}T12:00:00.000Z`;
  const blocked = preflight(kind, entity, event, ctx);
  if (blocked && !(kind === 'SHIPMENT' && event === 'depart')) {
    const code = blocked.startsWith('Supplier') ? 'SUPPLIER_BLOCKED' : 'GUARD_FAILED';
    return { ok: false, error: { code, message: blocked } };
  }

  const step: Step<T> =
    kind === 'PURCHASE_ORDER'
      ? (poStep(entity as PurchaseOrder, event, payload, d, now) as Step<T>)
      : kind === 'REPAIR_ORDER'
        ? (roStep(entity as RepairOrder, event, payload, d, now) as Step<T>)
        : (shipmentStep(entity as Shipment, event, payload, d, now) as Step<T>);
  if ('error' in step) return { ok: false, error: step.error };

  const next = { ...entity, ...step.patch, status: step.to } as T;
  const vctx = { today, ...(ctx.db ? { db: ctx.db } : {}), selfId: entity.id };
  const errors =
    kind === 'PURCHASE_ORDER'
      ? validatePurchaseOrder(next as PurchaseOrder, vctx)
      : kind === 'REPAIR_ORDER'
        ? validateRepairOrder(next as RepairOrder, vctx)
        : validateShipment(next as Shipment, vctx);
  if (Object.keys(errors).length) {
    return { ok: false, error: { code: 'VALIDATION', message: 'The record is incomplete or inconsistent for this step', fieldErrors: errors } };
  }
  const warnings = [...(step.warnings ?? [])];
  if (event === 'submit' || event === 'send') {
    const w = supplierWarning(ctx.supplier);
    if (w) warnings.push(w);
  }
  const head = step.to === status ? (step.summary ?? def_.label) : `Status ${labels[status] ?? status} → ${labels[step.to] ?? step.to}`;
  const summary = step.detail ? `${head}; ${step.detail}` : head;
  return { ok: true, entity: next, event, from: status, to: step.to, warnings, summary };
}

/** Days a quote has been waiting (helper for UI copy). */
export function daysSince(date: IsoDate, today: IsoDate): number {
  return daysBetween(date, today);
}

/**
 * Fields a user may edit through `update()` at the given status (V1-BR-04). `'ALL'` = every non-workflow field.
 * PO: DRAFT all; SUBMITTED/ACKNOWLEDGED promisedDeliveryDate, priority, notes; later statuses notes only.
 * RO / Shipment: concluded records (terminal) allow notes only. Spare parts and suppliers are always editable.
 */
export function editableFields(collection: string, status: string): readonly string[] | 'ALL' {
  if (collection === 'purchaseOrders') {
    if (status === 'DRAFT') return 'ALL';
    if (status === 'SUBMITTED' || status === 'ACKNOWLEDGED') return ['promisedDeliveryDate', 'priority', 'notes'];
    return ['notes'];
  }
  if (collection === 'repairOrders') {
    return ['RETURNED', 'RETURNED_AS_IS', 'BER', 'SCRAPPED', 'CANCELLED'].includes(status) ? ['notes'] : 'ALL';
  }
  if (collection === 'shipments') {
    return status === 'DELIVERED' || status === 'CANCELLED' ? ['notes'] : 'ALL';
  }
  return 'ALL';
}

/**
 * Fields that `update()` must reject even though `editableFields` would allow them (schema v2 locks, data-model s11.4):
 * `replacesPoId` is set on create only; an RO's `currency` is fixed once a quote is recorded.
 * Returns a field -> message map; empty when nothing extra is locked.
 */
export function lockedUpdateFields(collection: string, record: { quotedCost?: number }): Record<string, string> {
  if (collection === 'purchaseOrders') return { replacesPoId: 'The replaced order cannot be changed after the order is created' };
  if (collection === 'repairOrders' && record.quotedCost !== undefined) return { currency: 'Currency is fixed once a quote is recorded' };
  return {};
}

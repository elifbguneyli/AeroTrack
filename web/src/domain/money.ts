/**
 * Multi-currency helpers (schema v2, ADR-0011 D4/D5, docs/data-model.md s11). Pure: no network, no clock, no storage.
 * All conversion and rounding lives here: amountBase = round2(amountOriginal * fxRate).
 * The rate candidate comes from the caller (integration layer or the user); this module only decides whether it is
 * acceptable at a commitment point and builds the immutable FxSnapshot. It never assumes a 1:1 rate, never inverts or
 * rounds a served rate, and never accepts amounts from the caller.
 */
import { daysBetween, isIsoDate, isIsoDateTime } from './dates';
import { round2 } from './rules';
import {
  BASE_CURRENCY,
  CURRENCY_CODES,
  FX_SOURCES,
  type CurrencyCode,
  type FxSnapshot,
  type FxSource,
  type IsoDate,
  type IsoDateTime,
} from './types';

// ------------------------------------------------------------ constants
/** Sanity band for any rate (served or manual), USD per 1 unit of the quote currency. */
export const FX_RATE_MIN = 1e-6;
export const FX_RATE_MAX = 1e6;
/** A reference rate may be used at commitment up to this many whole UTC days after its rate date (ADR-0011 D5). */
export const FX_MAX_AGE_DAYS = 5;
/** The UI shows a "stale" badge when the rate date is older than this many days (same age function). */
export const FX_STALE_AFTER_DAYS = 4;
/** Manual-rate deviation warning threshold, percent, versus the last cached reference rate [ASSUMPTION, default]. */
export const MANUAL_RATE_DEVIATION_WARN_PCT = 5;
export const MANUAL_REASON_MAX = 200;
export const MANUAL_RATE_LABEL = 'Manual rate';

/** Stable machine codes for a blocked or rejected rate (carried as `reasonCode` on a GUARD_FAILED transition error). */
export const FX_REASON_CODES = [
  'FX_RATE_UNAVAILABLE',
  'FX_RATE_STALE',
  'FX_RATE_INVALID',
  'FX_MANUAL_REASON_REQUIRED',
  'FX_CANDIDATE_NOT_ALLOWED',
] as const;
export type FxReasonCode = (typeof FX_REASON_CODES)[number];

// ------------------------------------------------------------ small helpers
export const isCurrencyCode = (v: unknown): v is CurrencyCode => typeof v === 'string' && (CURRENCY_CODES as readonly string[]).includes(v);
/** A currency that needs a rate (everything except the base). */
export const isQuoteCurrency = (v: unknown): v is Exclude<CurrencyCode, 'USD'> => isCurrencyCode(v) && v !== BASE_CURRENCY;
export const isFxSource = (v: unknown): v is FxSource => typeof v === 'string' && (FX_SOURCES as readonly string[]).includes(v);
export const isValidFxRate = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= FX_RATE_MIN && v <= FX_RATE_MAX;

/** Base-currency amount: round2(amountOriginal x fxRate). The only conversion formula in the app. */
export function convertToBase(amountOriginal: number, fxRate: number): number {
  return round2(amountOriginal * fxRate);
}

/**
 * Removes control, zero-width and bidirectional-control characters and trims. Same rule as for provider strings
 * (ADR-0011 D2/D4); also used for manual-rate reasons and holiday names.
 */
export function sanitizeText(value: string): string {
  return (
    value
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\u061C\uFEFF]/g, '')
      .trim()
  );
}

/** Whole UTC calendar days from the rate date to the day of `nowIso` (negative: rate dated in the future). */
export function fxRateAgeDays(fxRateDate: IsoDate, nowIso: IsoDateTime): number {
  return daysBetween(fxRateDate, nowIso.slice(0, 10));
}
/** True when the rate is older than FX_STALE_AFTER_DAYS ("stale" badge). Still usable until FX_MAX_AGE_DAYS. */
export function isFxRateStale(fxRateDate: IsoDate, nowIso: IsoDateTime): boolean {
  return fxRateAgeDays(fxRateDate, nowIso) > FX_STALE_AFTER_DAYS;
}

/** Percent deviation of `rate` from `reference` (absolute), or null when the reference is unusable. */
export function rateDeviationPct(rate: number, reference: number | undefined): number | null {
  if (!isValidFxRate(rate) || reference === undefined || !isValidFxRate(reference)) return null;
  return (Math.abs(rate - reference) / reference) * 100;
}

// ------------------------------------------------------------ candidate and resolution
/**
 * A rate offered at a commitment transition. `amountOriginal`/`amountBase` are NOT part of it: the domain computes them
 * from the record. Extra keys on the object a caller passes are ignored. For MANUAL, the dates are taken from the
 * transition time (UTC), so the caller may omit them.
 */
export interface FxCandidate {
  /** USD per 1 unit of the record currency, as served (never inverted or rounded). */
  fxRate: number;
  fxSource: FxSource;
  fxRateDate?: IsoDate;
  fxRetrievedAt?: IsoDateTime;
  /** Required for MANUAL, forbidden otherwise. */
  manualReason?: string;
  /** Last validated cached reference rate for this currency, used only for the manual-rate deviation warning. */
  lastCachedRate?: number;
}

export type FxResolution =
  | { ok: true; snapshot: FxSnapshot; warnings: string[]; /** Text for the activity summary: rate, rate date, source. */ detail: string }
  | { ok: false; reasonCode: FxReasonCode; message: string };

const blocked = (reasonCode: FxReasonCode, message: string): FxResolution => ({ ok: false, reasonCode, message });
export const FX_UNAVAILABLE_MESSAGE = 'No reference rate available — enter a manual rate with a reason';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Source label for activity entries and the UI. */
export function fxSourceLabel(source: FxSource): string {
  return source === 'MANUAL' ? MANUAL_RATE_LABEL : 'ECB reference rate via Frankfurter';
}

/** Activity-summary text for a snapshot: rate, rate date, source (and the manual reason, clipped). Pure. */
export function describeSnapshot(s: FxSnapshot): string {
  const base = `FX ${s.fxRate} USD per 1 ${s.quoteCurrency}, rate date ${s.fxRateDate}, ${fxSourceLabel(s.fxSource)}`;
  return s.fxSource === 'MANUAL' && s.manualReason ? `${base} (reason: ${clip(s.manualReason, 80)})` : base;
}

/**
 * Commitment-point rate policy (data-model s11.3):
 *  1. FRANKFURTER_V2_ECB candidate (live or app cache, even past its TTL) aged 0..5 whole UTC days -> snapshot.
 *  2. MANUAL candidate with a valid reason -> snapshot, warning "Manual rate".
 *  3. otherwise blocked with a stable `reasonCode`. Never 1:1, never a default, never a computed rate.
 * `nowIso` is the transition time (UTC); `amount` is the record amount in `currency` (domain-computed).
 */
export function resolveFxSnapshot(input: {
  currency: Exclude<CurrencyCode, 'USD'>;
  amount: number;
  candidate: unknown;
  nowIso: IsoDateTime;
}): FxResolution {
  const { currency, amount, candidate, nowIso } = input;
  if (candidate === undefined || candidate === null) return blocked('FX_RATE_UNAVAILABLE', FX_UNAVAILABLE_MESSAGE);
  if (!isRecord(candidate)) return blocked('FX_RATE_INVALID', 'The exchange rate offered is not valid');
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return blocked('FX_RATE_INVALID', 'The amount to convert is not valid');

  const source = candidate.fxSource;
  const rate = candidate.fxRate;
  if (!isFxSource(source)) return blocked('FX_RATE_INVALID', 'The exchange rate source is not recognised');
  if (!isValidFxRate(rate)) return blocked('FX_RATE_INVALID', `The exchange rate must be a number between ${FX_RATE_MIN} and ${FX_RATE_MAX}`);

  const warnings: string[] = [];
  let snapshot: FxSnapshot;
  if (source === 'MANUAL') {
    const raw = candidate.manualReason;
    const reason = typeof raw === 'string' ? sanitizeText(raw) : '';
    if (reason.length < 1 || reason.length > MANUAL_REASON_MAX) {
      return blocked('FX_MANUAL_REASON_REQUIRED', `A manual rate needs a reason of 1-${MANUAL_REASON_MAX} characters`);
    }
    snapshot = {
      baseCurrency: BASE_CURRENCY,
      quoteCurrency: currency,
      amountOriginal: amount,
      amountBase: convertToBase(amount, rate),
      fxRate: rate,
      fxRateDate: nowIso.slice(0, 10),
      fxSource: 'MANUAL',
      fxRetrievedAt: nowIso,
      manualReason: reason,
    };
    warnings.push(`${MANUAL_RATE_LABEL}: not a reference rate. Reason recorded: ${clip(reason, 80)}`);
    const last = typeof candidate.lastCachedRate === 'number' ? candidate.lastCachedRate : undefined;
    const dev = rateDeviationPct(rate, last);
    if (dev !== null && dev > MANUAL_RATE_DEVIATION_WARN_PCT) {
      warnings.push(`${MANUAL_RATE_LABEL} differs by ${dev.toFixed(1)}% from the last cached reference rate (${last}); check it before approving.`);
    }
  } else {
    if (candidate.manualReason !== undefined && candidate.manualReason !== null) return blocked('FX_RATE_INVALID', 'A manual reason is only allowed with a manual rate');
    const rateDate = candidate.fxRateDate;
    const retrievedAt = candidate.fxRetrievedAt as string;
    if (!isIsoDate(rateDate) || !isIsoDateTime(retrievedAt)) return blocked('FX_RATE_INVALID', 'The exchange rate needs a valid rate date and retrieval time');
    if (daysBetween(retrievedAt.slice(0, 10), rateDate) > 1) return blocked('FX_RATE_INVALID', 'The exchange rate date is later than its retrieval time');
    const age = fxRateAgeDays(rateDate, nowIso);
    if (age < -1) return blocked('FX_RATE_INVALID', 'The exchange rate date is in the future');
    if (age > FX_MAX_AGE_DAYS) {
      return blocked('FX_RATE_STALE', `${FX_UNAVAILABLE_MESSAGE.split(' — ')[0]} — the latest rate is ${age} days old (limit ${FX_MAX_AGE_DAYS}); enter a manual rate with a reason`);
    }
    snapshot = {
      baseCurrency: BASE_CURRENCY,
      quoteCurrency: currency,
      amountOriginal: amount,
      amountBase: convertToBase(amount, rate),
      fxRate: rate,
      fxRateDate: rateDate,
      fxSource: 'FRANKFURTER_V2_ECB',
      fxRetrievedAt: retrievedAt,
    };
    if (age > FX_STALE_AFTER_DAYS) warnings.push(`The reference rate is ${age} days old (stale).`);
  }
  return { ok: true, snapshot, warnings, detail: describeSnapshot(snapshot) };
}

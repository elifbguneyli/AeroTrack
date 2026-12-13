/**
 * Frankfurter v2 (ECB) exchange-rate client (ADR-0011 D1-D3). Browser calls the public API directly: no key, no
 * credentials, no cookies, no referrer. Requests carry only a currency code. The rate is "USD per 1 unit of the
 * record currency", stored as served (never inverted or rounded). Reference rates are not invoice rates.
 * One validated cache in localStorage under its own key (not part of the app database).
 * Never assumes a 1:1 rate: when nothing valid is available the outcome is `unavailable`.
 */
import { daysBetween, isIsoDate } from '../domain/dates';
import { FX_MAX_AGE_DAYS, fxRateAgeDays, isQuoteCurrency, type FxCandidate } from '../domain/money';
import { CURRENCY_CODES, type CurrencyCode, type IsoDate, type IsoDateTime } from '../domain/types';

export const FRANKFURTER_BASE_URL = 'https://api.frankfurter.dev';
export const FX_CACHE_KEY = 'aerotrack:fx-cache';
export const FX_TIMEOUT_MS = 8000;
/** A cached rate is offered as a fallback only within this time of its retrieval (and within FX_MAX_AGE_DAYS of its rate date). */
export const FX_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const FX_CACHE_MAX_CHARS = 4096;
const MAX_BODY_CHARS = 20_000;
const MAX_ROWS = 20;

export type QuoteCurrency = Exclude<CurrencyCode, 'USD'>;

/** Plausible USD-per-unit range per currency; catches an inverted or mis-scaled rate. Wide on purpose. */
export const FX_SANITY_BANDS: Record<QuoteCurrency, readonly [number, number]> = {
  EUR: [0.5, 2],
  GBP: [0.5, 2.5],
  CHF: [0.5, 2],
  CAD: [0.4, 1.3],
  SGD: [0.4, 1.3],
  TRY: [0.001, 0.5],
};

export class FrankfurterError extends Error {
  constructor(message: string, readonly retryable = false) {
    super(message);
    this.name = 'FrankfurterError';
  }
}

export interface FxDeps {
  fetchFn?: typeof fetch;
  now?: () => Date;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
}

export type RateOutcome =
  | { status: 'live'; candidate: FxCandidate }
  | { status: 'cache'; candidate: FxCandidate; error: string }
  | { status: 'unavailable'; error: string; lastCachedRate?: number };

export const rateUrl = (currency: QuoteCurrency): string =>
  `${FRANKFURTER_BASE_URL}/v2/rates?base=${currency}&quotes=USD&providers=ecb`;

// ------------------------------------------------------------ parser
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Strict parse of a /v2/rates body for `base=<currency>&quotes=USD`. Throws FrankfurterError on any deviation. */
export function parseRatesResponse(body: unknown, currency: QuoteCurrency, now: Date): { fxRate: number; fxRateDate: IsoDate } {
  if (!Array.isArray(body)) throw new FrankfurterError('Unexpected response shape');
  if (body.length === 0 || body.length > MAX_ROWS) throw new FrankfurterError('Unexpected number of rates');
  if (body.length !== 1) throw new FrankfurterError('Expected exactly one rate (duplicate or extra rows)');
  const row: unknown = body[0];
  if (!isRecord(row)) throw new FrankfurterError('Unexpected rate row');
  const { date, base, quote, rate } = row;
  if (base !== currency || quote !== 'USD') throw new FrankfurterError('Rate is for a different currency pair');
  if (typeof date !== 'string' || !isIsoDate(date)) throw new FrankfurterError('Rate date is not a valid date');
  if (daysBetween(now.toISOString().slice(0, 10), date) > 1) throw new FrankfurterError('Rate date is in the future');
  const [lo, hi] = FX_SANITY_BANDS[currency];
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < lo || rate > hi) throw new FrankfurterError('Rate is outside the plausible range');
  return { fxRate: rate, fxRateDate: date };
}

// ------------------------------------------------------------ cache
interface CacheEntry { fxRate: number; fxRateDate: IsoDate; fxRetrievedAt: IsoDateTime }
type CacheShape = { v: 1; entries: Partial<Record<QuoteCurrency, CacheEntry>> };

const defaultStorage = (): FxDeps['storage'] => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

function validEntry(cur: QuoteCurrency, e: unknown, now: Date): e is CacheEntry {
  if (!isRecord(e)) return false;
  const { fxRate, fxRateDate, fxRetrievedAt } = e;
  const [lo, hi] = FX_SANITY_BANDS[cur];
  return (
    typeof fxRate === 'number' && Number.isFinite(fxRate) && fxRate >= lo && fxRate <= hi &&
    typeof fxRateDate === 'string' && isIsoDate(fxRateDate) &&
    typeof fxRetrievedAt === 'string' && !Number.isNaN(Date.parse(fxRetrievedAt)) && Date.parse(fxRetrievedAt) <= now.getTime() + 60_000
  );
}

/** Reads and validates the cache; anything malformed or oversized is discarded whole. */
export function readCache(deps: FxDeps = {}): CacheShape['entries'] {
  const storage = deps.storage === undefined ? defaultStorage() : deps.storage;
  const now = (deps.now ?? (() => new Date()))();
  if (!storage) return {};
  try {
    const raw = storage.getItem(FX_CACHE_KEY);
    if (raw === null) return {};
    if (raw.length > FX_CACHE_MAX_CHARS) throw new Error('too large');
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.v !== 1 || !isRecord(parsed.entries)) throw new Error('shape');
    const out: CacheShape['entries'] = {};
    for (const [k, e] of Object.entries(parsed.entries)) {
      if (!(CURRENCY_CODES as readonly string[]).includes(k) || !isQuoteCurrency(k)) throw new Error('key');
      if (!validEntry(k, e, now)) throw new Error('entry');
      out[k] = e;
    }
    return out;
  } catch {
    try { storage.removeItem(FX_CACHE_KEY); } catch { /* ignore */ }
    return {};
  }
}

function writeCache(currency: QuoteCurrency, entry: CacheEntry, deps: FxDeps): void {
  const storage = deps.storage === undefined ? defaultStorage() : deps.storage;
  if (!storage) return;
  const entries = { ...readCache(deps), [currency]: entry };
  const raw = JSON.stringify({ v: 1, entries } satisfies CacheShape);
  if (raw.length > FX_CACHE_MAX_CHARS) return;
  try { storage.setItem(FX_CACHE_KEY, raw); } catch { /* quota or privacy mode: cache is optional */ }
}

const toCandidate = (e: CacheEntry): FxCandidate => ({
  fxRate: e.fxRate,
  fxSource: 'FRANKFURTER_V2_ECB',
  fxRateDate: e.fxRateDate,
  fxRetrievedAt: e.fxRetrievedAt,
});

/** The cached rate as a candidate, only while it is within the TTL and the 5-day rate-date limit; else undefined. */
export function getFreshCachedCandidate(currency: QuoteCurrency, deps: FxDeps = {}): FxCandidate | undefined {
  const now = (deps.now ?? (() => new Date()))();
  const e = readCache(deps)[currency];
  if (!e) return undefined;
  if (now.getTime() - Date.parse(e.fxRetrievedAt) > FX_CACHE_TTL_MS) return undefined;
  const age = fxRateAgeDays(e.fxRateDate, now.toISOString());
  return age >= 0 && age <= FX_MAX_AGE_DAYS ? toCandidate(e) : undefined;
}

// ------------------------------------------------------------ fetch
async function fetchOnce(currency: QuoteCurrency, fetchFn: typeof fetch, now: Date): Promise<{ fxRate: number; fxRateDate: IsoDate }> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FX_TIMEOUT_MS);
  try {
    const res = await fetchFn(rateUrl(currency), {
      method: 'GET',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      redirect: 'error',
      signal: ctl.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new FrankfurterError(`Rate service returned ${res.status}`, res.status >= 500 || res.status === 429);
    if (!(res.headers.get('content-type') ?? '').toLowerCase().includes('json')) throw new FrankfurterError('Unexpected content type');
    const text = await res.text();
    if (text.length > MAX_BODY_CHARS) throw new FrankfurterError('Response too large');
    let body: unknown;
    try { body = JSON.parse(text); } catch { throw new FrankfurterError('Response is not valid JSON'); }
    return parseRatesResponse(body, currency, now);
  } catch (e) {
    if (e instanceof FrankfurterError) throw e;
    throw new FrankfurterError(ctl.signal.aborted ? 'Rate service timed out' : 'Rate service could not be reached', true);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Gets the ECB reference rate for `currency` (USD per 1 unit). One retry on network error, timeout, 5xx or 429.
 * On failure: the cached rate when still fresh, else `unavailable` (the caller offers a manual rate with a reason).
 */
export async function getEcbRate(currency: QuoteCurrency, deps: FxDeps = {}): Promise<RateOutcome> {
  const fetchFn = deps.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const nowFn = deps.now ?? (() => new Date());
  let lastError = 'Rate service unavailable';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const now = nowFn();
      const { fxRate, fxRateDate } = await fetchOnce(currency, fetchFn, now);
      const entry: CacheEntry = { fxRate, fxRateDate, fxRetrievedAt: now.toISOString() };
      writeCache(currency, entry, deps);
      return { status: 'live', candidate: toCandidate(entry) };
    } catch (e) {
      lastError = e instanceof Error ? e.message : lastError;
      if (!(e instanceof FrankfurterError && e.retryable)) break;
    }
  }
  const cached = getFreshCachedCandidate(currency, deps);
  if (cached) return { status: 'cache', candidate: cached, error: lastError };
  const last = readCache(deps)[currency]?.fxRate;
  return { status: 'unavailable', error: lastError, ...(last !== undefined ? { lastCachedRate: last } : {}) };
}

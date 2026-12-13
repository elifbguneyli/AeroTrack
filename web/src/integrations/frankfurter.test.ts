import { afterEach, describe, expect, it, vi } from 'vitest';
import fixture from './fixtures/frankfurter-eur-usd.json';
import {
  FX_CACHE_KEY, FX_CACHE_TTL_MS, FX_TIMEOUT_MS, FrankfurterError, getEcbRate, getFreshCachedCandidate, parseRatesResponse, rateUrl, readCache,
} from './frankfurter';

const NOW = new Date('2026-12-12T10:00:00.000Z');
const now = () => NOW;

function memStorage(initial?: string) {
  const m = new Map<string, string>();
  if (initial !== undefined) m.set(FX_CACHE_KEY, initial);
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}
const ok = (body: unknown, ct = 'application/json') =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200, headers: { 'content-type': ct } });
const row = (over: Record<string, unknown> = {}) => [{ ...fixture[0], ...over }];

afterEach(() => vi.useRealTimers());

describe('parseRatesResponse', () => {
  it('accepts the recorded fixture and keeps the rate as served', () => {
    expect(parseRatesResponse(fixture, 'EUR', NOW)).toEqual({ fxRate: 1.0822, fxRateDate: '2026-12-11' });
  });
  it.each([
    ['not an array', { date: '2026-12-11' }],
    ['empty', []],
    ['duplicate rows', [fixture[0], fixture[0]]],
    ['wrong base', row({ base: 'GBP' })],
    ['wrong quote', row({ quote: 'EUR' })],
    ['bad date', row({ date: '2026-02-31' })],
    ['future date', row({ date: '2026-12-20' })],
    ['string rate', row({ rate: '1.08' })],
    ['NaN-like rate', row({ rate: null })],
    ['zero rate', row({ rate: 0 })],
    ['inverted rate outside band', row({ rate: 0.924 * 0.1 })],
    ['huge rate', row({ rate: 1e9 })],
  ])('rejects %s', (_n, body) => {
    expect(() => parseRatesResponse(body, 'EUR', NOW)).toThrow(FrankfurterError);
  });
});

describe('getEcbRate', () => {
  it('requests the ECB v2 endpoint with safe fetch options and returns a labelled candidate', async () => {
    const fetchFn = vi.fn().mockResolvedValue(ok(fixture));
    const storage = memStorage();
    const out = await getEcbRate('EUR', { fetchFn, now, storage });
    expect(rateUrl('EUR')).toBe('https://api.frankfurter.dev/v2/rates?base=EUR&quotes=USD&providers=ecb');
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe(rateUrl('EUR'));
    expect(init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'error' });
    expect(out).toEqual({
      status: 'live',
      candidate: { fxRate: 1.0822, fxSource: 'FRANKFURTER_V2_ECB', fxRateDate: '2026-12-11', fxRetrievedAt: NOW.toISOString() },
    });
    expect(readCache({ storage, now }).EUR?.fxRate).toBe(1.0822);
  });

  it('does not fetch a non-ECB or malformed body into the cache', async () => {
    const storage = memStorage();
    const out = await getEcbRate('EUR', { fetchFn: vi.fn().mockResolvedValue(ok('not json')), now, storage });
    expect(out.status).toBe('unavailable');
    expect(storage.m.has(FX_CACHE_KEY)).toBe(false);
  });

  it('rejects a non-JSON content type', async () => {
    const out = await getEcbRate('EUR', { fetchFn: vi.fn().mockResolvedValue(ok(fixture, 'text/html')), now, storage: memStorage() });
    expect(out.status).toBe('unavailable');
  });

  it('retries once on a 5xx and never on a 4xx', async () => {
    const f5 = vi.fn().mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(ok(fixture));
    expect((await getEcbRate('EUR', { fetchFn: f5, now, storage: memStorage() })).status).toBe('live');
    expect(f5).toHaveBeenCalledTimes(2);
    const f4 = vi.fn().mockResolvedValue(new Response('', { status: 404 }));
    expect((await getEcbRate('EUR', { fetchFn: f4, now, storage: memStorage() })).status).toBe('unavailable');
    expect(f4).toHaveBeenCalledTimes(1);
  });

  it('times out after 8 s', async () => {
    vi.useFakeTimers();
    const fetchFn = vi.fn((_u: unknown, init: RequestInit) => new Promise<Response>((_res, rej) => {
      init.signal!.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')));
    })) as unknown as typeof fetch;
    const p = getEcbRate('EUR', { fetchFn, now, storage: memStorage() });
    await vi.advanceTimersByTimeAsync(FX_TIMEOUT_MS + 1);
    await vi.advanceTimersByTimeAsync(FX_TIMEOUT_MS + 1);
    const out = await p;
    expect(out).toMatchObject({ status: 'unavailable', error: 'Rate service timed out' });
  });
});

describe('cache and offline fallback', () => {
  const seeded = (retrievedAt: string, rateDate = '2026-12-11', rate = 1.08) =>
    JSON.stringify({ v: 1, entries: { EUR: { fxRate: rate, fxRateDate: rateDate, fxRetrievedAt: retrievedAt } } });
  const offline = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

  it('offline with a fresh cache uses the cached candidate with its original retrieval time', async () => {
    const at = new Date(NOW.getTime() - 3600_000).toISOString();
    const out = await getEcbRate('EUR', { fetchFn: offline, now, storage: memStorage(seeded(at)) });
    expect(out).toMatchObject({ status: 'cache', candidate: { fxRate: 1.08, fxSource: 'FRANKFURTER_V2_ECB', fxRateDate: '2026-12-11', fxRetrievedAt: at } });
  });

  it('offline with an expired cache (TTL) is unavailable, never 1:1, and exposes the last rate only for comparison', async () => {
    const at = new Date(NOW.getTime() - FX_CACHE_TTL_MS - 1000).toISOString();
    const out = await getEcbRate('EUR', { fetchFn: offline, now, storage: memStorage(seeded(at)) });
    expect(out).toEqual({ status: 'unavailable', error: 'Rate service could not be reached', lastCachedRate: 1.08 });
    expect(out).not.toHaveProperty('candidate');
  });

  it('a cached rate dated more than 5 days ago is not offered', () => {
    const at = new Date(NOW.getTime() - 3600_000).toISOString();
    expect(getFreshCachedCandidate('EUR', { now, storage: memStorage(seeded(at, '2026-12-01')) })).toBeUndefined();
    expect(getFreshCachedCandidate('EUR', { now, storage: memStorage(seeded(at, '2026-12-07')) })).toBeDefined();
  });

  it('discards a corrupt, oversized or out-of-band cache', () => {
    for (const raw of ['{bad', JSON.stringify({ v: 2, entries: {} }), seeded(NOW.toISOString(), '2026-12-11', 99), 'x'.repeat(5000),
      JSON.stringify({ v: 1, entries: { USD: { fxRate: 1, fxRateDate: '2026-12-11', fxRetrievedAt: NOW.toISOString() } } })]) {
      const storage = memStorage(raw);
      expect(readCache({ storage, now })).toEqual({});
      expect(storage.m.has(FX_CACHE_KEY)).toBe(false);
    }
  });

  it('works without any storage', async () => {
    const out = await getEcbRate('EUR', { fetchFn: vi.fn().mockResolvedValue(ok(fixture)), now, storage: null });
    expect(out.status).toBe('live');
  });
});

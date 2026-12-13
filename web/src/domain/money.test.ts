import { describe, expect, it } from 'vitest';
import {
  FX_MAX_AGE_DAYS,
  FX_REASON_CODES,
  MANUAL_RATE_LABEL,
  convertToBase,
  describeSnapshot,
  fxRateAgeDays,
  isCurrencyCode,
  isFxRateStale,
  isQuoteCurrency,
  isValidFxRate,
  rateDeviationPct,
  resolveFxSnapshot,
  sanitizeText,
} from './money';

const NOW = '2026-12-13T10:00:00.000Z';
const ecb = (over: Record<string, unknown> = {}) => ({
  fxRate: 1.0856123456789,
  fxSource: 'FRANKFURTER_V2_ECB',
  fxRateDate: '2026-12-12',
  fxRetrievedAt: '2026-12-13T08:00:00.000Z',
  ...over,
});
const manual = (over: Record<string, unknown> = {}) => ({ fxRate: 1.2, fxSource: 'MANUAL', manualReason: 'Supplier invoice rate', ...over });
const resolve = (candidate: unknown, amount = 4580, currency: 'EUR' | 'GBP' = 'EUR') => resolveFxSnapshot({ currency, amount, candidate, nowIso: NOW });

describe('money helpers', () => {
  it('currency allowlist: USD base plus six two-decimal codes, no coercion', () => {
    for (const c of ['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'SGD', 'TRY']) expect(isCurrencyCode(c)).toBe(true);
    for (const c of ['usd', 'JPY', '', 'EURO', 1, null, undefined]) expect(isCurrencyCode(c)).toBe(false);
    expect(isQuoteCurrency('USD')).toBe(false);
    expect(isQuoteCurrency('EUR')).toBe(true);
  });

  it('convertToBase = round2(amount x rate), computed in one place', () => {
    expect(convertToBase(100, 0.9145)).toBe(91.45);
    expect(convertToBase(33.33, 1.0875)).toBe(36.25); // 36.2464 -> 36.25
    expect(convertToBase(0, 1.1)).toBe(0);
    expect(convertToBase(4580, 1.08)).toBe(4946.4);
  });

  it('rate sanity band: finite, 1e-6 .. 1e6', () => {
    for (const bad of [0, -1, Number.NaN, Infinity, 1e7, 1e-7, '1.1', null]) expect(isValidFxRate(bad)).toBe(false);
    for (const ok of [1e-6, 1, 1e6, 0.8312345678]) expect(isValidFxRate(ok)).toBe(true);
  });

  it('age is whole UTC days; stale badge above 4, usable up to 5', () => {
    expect(fxRateAgeDays('2026-12-13', NOW)).toBe(0);
    expect(fxRateAgeDays('2026-12-08', NOW)).toBe(5);
    expect(isFxRateStale('2026-12-09', NOW)).toBe(false); // age 4
    expect(isFxRateStale('2026-12-08', NOW)).toBe(true); // age 5
    expect(fxRateAgeDays('2026-12-13', '2026-12-13T23:59:59.999Z')).toBe(0);
    expect(fxRateAgeDays('2026-12-13', '2026-12-14T00:00:00.000Z')).toBe(1);
  });

  it('sanitiser strips control, zero-width and bidi characters and trims', () => {
    expect(sanitizeText('  Rate\u202E from\u200B bank\u0007 \n')).toBe('Rate from bank');
    expect(sanitizeText('\u200B\u202E')).toBe('');
  });

  it('deviation percent needs two usable rates', () => {
    expect(rateDeviationPct(1.2, 1.08)).toBeCloseTo(11.11, 1);
    expect(rateDeviationPct(1.2, undefined)).toBeNull();
    expect(rateDeviationPct(1.2, 0)).toBeNull();
    expect(rateDeviationPct(0, 1.1)).toBeNull();
  });
});

describe('resolveFxSnapshot (commitment-point rate policy)', () => {
  it.each([
    ['0 days old', '2026-12-13'],
    ['1 day old', '2026-12-12'],
    ['5 days old (limit)', '2026-12-08'],
  ])('accepts a fresh ECB candidate: %s', (_n, rateDate) => {
    const r = resolve(ecb({ fxRateDate: rateDate }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.snapshot).toEqual({
      baseCurrency: 'USD',
      quoteCurrency: 'EUR',
      amountOriginal: 4580,
      amountBase: convertToBase(4580, 1.0856123456789),
      fxRate: 1.0856123456789,
      fxRateDate: rateDate,
      fxSource: 'FRANKFURTER_V2_ECB',
      fxRetrievedAt: '2026-12-13T08:00:00.000Z',
    });
  });

  it('keeps the served rate bit-identical (never rounded or inverted)', () => {
    const r = resolve(ecb({ fxRate: 0.1 + 0.2 }));
    expect(r.ok && r.snapshot.fxRate).toBe(0.1 + 0.2);
  });

  it(`blocks an ECB candidate older than ${FX_MAX_AGE_DAYS} days with FX_RATE_STALE`, () => {
    const r = resolve(ecb({ fxRateDate: '2026-12-07' }));
    expect(r).toMatchObject({ ok: false, reasonCode: 'FX_RATE_STALE' });
    expect(!r.ok && r.message).toContain('No reference rate available');
  });

  it('a cached candidate retrieved days ago is usable while the rate date is within 5 days', () => {
    const r = resolve(ecb({ fxRetrievedAt: '2026-12-09T08:00:00.000Z', fxRateDate: '2026-12-09' }));
    expect(r.ok).toBe(true);
    expect(r.ok && r.warnings).toEqual([]); // age 4: usable and not yet badged stale (badge above 4 days)
  });

  it('flags a stale-but-usable rate (age 5) with a warning', () => {
    const r = resolve(ecb({ fxRateDate: '2026-12-08' }));
    expect(r.ok && r.warnings.some((w) => /5 days old/.test(w))).toBe(true);
  });

  it('no candidate: blocked FX_RATE_UNAVAILABLE, never a 1:1 default', () => {
    for (const none of [undefined, null]) {
      const r = resolve(none);
      expect(r).toMatchObject({ ok: false, reasonCode: 'FX_RATE_UNAVAILABLE' });
      expect(!r.ok && r.message).toBe('No reference rate available — enter a manual rate with a reason');
    }
  });

  it.each([
    ['rate 0', ecb({ fxRate: 0 })],
    ['rate NaN', ecb({ fxRate: Number.NaN })],
    ['rate 1e7', ecb({ fxRate: 1e7 })],
    ['rate as text', ecb({ fxRate: '1.08' })],
    ['unknown source', ecb({ fxSource: 'BANK' })],
    ['missing rate date', ecb({ fxRateDate: undefined })],
    ['impossible rate date', ecb({ fxRateDate: '2026-02-30' })],
    ['bad retrieval time', ecb({ fxRetrievedAt: 'yesterday' })],
    ['rate date after retrieval date + 1', ecb({ fxRateDate: '2026-12-15', fxRetrievedAt: '2026-12-13T08:00:00.000Z' })],
    ['rate dated in the future', ecb({ fxRateDate: '2026-12-15', fxRetrievedAt: '2026-12-15T08:00:00.000Z' })],
    ['manual reason on an ECB rate', ecb({ manualReason: 'because' })],
    ['not an object', 'rate=1.1'],
    ['array', [1.1]],
  ])('rejects an invalid candidate: %s -> FX_RATE_INVALID', (_n, candidate) => {
    expect(resolve(candidate)).toMatchObject({ ok: false, reasonCode: 'FX_RATE_INVALID' });
  });

  it('manual rate with a reason: snapshot dated at entry, flagged "Manual rate"', () => {
    const r = resolve(manual({ fxRateDate: '2020-01-01', fxRetrievedAt: '2020-01-01T00:00:00.000Z' }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.snapshot).toMatchObject({ fxSource: 'MANUAL', fxRate: 1.2, fxRateDate: '2026-12-13', fxRetrievedAt: NOW, manualReason: 'Supplier invoice rate', amountBase: 5496 });
    expect(r.warnings[0]).toContain(MANUAL_RATE_LABEL);
    expect(r.detail).toContain('Manual rate');
  });

  it.each([
    ['no reason', manual({ manualReason: undefined })],
    ['empty reason', manual({ manualReason: '' })],
    ['only invisible characters', manual({ manualReason: '\u200B\u202E ' })],
    ['201-character reason', manual({ manualReason: 'x'.repeat(201) })],
    ['reason as number', manual({ manualReason: 5 })],
  ])('manual rate without a valid reason is blocked: %s', (_n, candidate) => {
    expect(resolve(candidate)).toMatchObject({ ok: false, reasonCode: 'FX_MANUAL_REASON_REQUIRED' });
  });

  it('accepts a 200-character reason and strips bidi/zero-width characters from it', () => {
    expect(resolve(manual({ manualReason: 'x'.repeat(200) })).ok).toBe(true);
    const r = resolve(manual({ manualReason: ' Bank\u202E rate\u200B ' }));
    expect(r.ok && r.snapshot.manualReason).toBe('Bank rate');
  });

  it('manual rate also passes the sanity band', () => {
    expect(resolve(manual({ fxRate: 0 }))).toMatchObject({ ok: false, reasonCode: 'FX_RATE_INVALID' });
    expect(resolve(manual({ fxRate: 1e7 }))).toMatchObject({ ok: false, reasonCode: 'FX_RATE_INVALID' });
  });

  it('manual deviation warning above 5% from the last cached rate, none within', () => {
    const far = resolve(manual({ fxRate: 1.2, lastCachedRate: 1.08 }));
    expect(far.ok && far.warnings.some((w) => /11\.1%/.test(w))).toBe(true);
    const near = resolve(manual({ fxRate: 1.09, lastCachedRate: 1.08 }));
    expect(near.ok && near.warnings).toHaveLength(1);
  });

  it('ignores amounts and unknown keys offered by the caller (domain computes amounts)', () => {
    const r = resolve(ecb({ amountOriginal: 1, amountBase: 1, quoteCurrency: 'GBP', __proto__: { x: 1 }, extra: true }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.snapshot.amountOriginal).toBe(4580);
    expect(r.snapshot.amountBase).toBe(convertToBase(4580, 1.0856123456789));
    expect(r.snapshot.quoteCurrency).toBe('EUR');
    expect(Object.keys(r.snapshot).sort()).toEqual(['amountBase', 'amountOriginal', 'baseCurrency', 'fxRate', 'fxRateDate', 'fxRetrievedAt', 'fxSource', 'quoteCurrency']);
  });

  it('describeSnapshot carries rate, rate date and source', () => {
    const r = resolve(ecb());
    expect(r.ok && r.detail).toBe('FX 1.0856123456789 USD per 1 EUR, rate date 2026-12-12, ECB reference rate via Frankfurter');
    const m = resolve(manual());
    expect(m.ok && describeSnapshot(m.snapshot)).toContain('Manual rate (reason: Supplier invoice rate)');
  });

  it('stable error codes are the documented set', () => {
    expect([...FX_REASON_CODES]).toEqual(['FX_RATE_UNAVAILABLE', 'FX_RATE_STALE', 'FX_RATE_INVALID', 'FX_MANUAL_REASON_REQUIRED', 'FX_CANDIDATE_NOT_ALLOWED']);
  });
});

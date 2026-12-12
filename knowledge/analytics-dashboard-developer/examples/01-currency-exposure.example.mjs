// Worked example 1 (Ingrid): open committed spend by original currency plus a USD total with the oldest rate date shown.
import assert from 'node:assert/strict';
const pos = [
  { n: 'PO-SYN-1', ccy: 'EUR', amount: 10000, fxRate: 1.0822, fxRateDate: '2026-12-12', open: true },
  { n: 'PO-SYN-2', ccy: 'USD', amount: 2500, fxRate: 1, fxRateDate: null, open: true },
  { n: 'PO-SYN-3', ccy: 'GBP', amount: 1000, fxRate: 1.29766, fxRateDate: '2026-12-11', open: true },
  { n: 'PO-SYN-4', ccy: 'EUR', amount: 999, fxRate: 1.08, fxRateDate: '2026-11-01', open: false },
];
const open = pos.filter((p) => p.open);
const byCcy = open.reduce((m, p) => ({ ...m, [p.ccy]: (m[p.ccy] ?? 0) + p.amount }), {});
const usd = Math.round(open.reduce((s, p) => s + p.amount * p.fxRate, 0) * 100) / 100;
const oldest = open.map((p) => p.fxRateDate).filter(Boolean).sort()[0];
assert.deepEqual(byCcy, { EUR: 10000, USD: 2500, GBP: 1000 });
assert.equal(usd, 14619.66);
assert.equal(oldest, '2026-12-11');
console.log(`PASS exposure ${JSON.stringify(byCcy)}; USD total ${usd} (rates as of ${oldest} or later)`);

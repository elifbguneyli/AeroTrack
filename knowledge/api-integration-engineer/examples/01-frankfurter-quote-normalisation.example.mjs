// Worked example 1 (Ines): parse a Frankfurter v2 response and normalise supplier quotes to USD.
// Source: https://frankfurter.dev/ (v2 /rates returns [{date, base, quote, rate}], default base EUR). Retrieved 2026-12-12.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const fx = JSON.parse(readFileSync(new URL('./fixtures/frankfurter-docs-sample.json', import.meta.url), 'utf8'));

function parseRates(rows) {
  if (!Array.isArray(rows)) throw new Error('Unexpected Frankfurter shape');
  const out = new Map();
  for (const r of rows) {
    if (typeof r.rate !== 'number' || !/^[A-Z]{3}$/.test(r.base) || !/^[A-Z]{3}$/.test(r.quote)) throw new Error('Bad row');
    out.set(`${r.base}/${r.quote}`, { rate: r.rate, date: r.date });
  }
  return out;
}

/** USD per 1 unit of `ccy`, derived from EUR-based rates (cross rate). */
function usdPer(ccy, rates) {
  const usd = rates.get('EUR/USD');
  if (ccy === 'USD') return { rate: 1, date: usd.date };
  if (ccy === 'EUR') return { rate: usd.rate, date: usd.date };
  const q = rates.get(`EUR/${ccy}`);
  if (!q) throw new Error(`No rate for ${ccy}`);
  return { rate: usd.rate / q.rate, date: q.date < usd.date ? q.date : usd.date };
}

const rates = parseRates(fx.rows);
// Synthetic AOG quotes for SYN-FCV-20418-02 from fictional suppliers.
const quotes = [
  { supplier: 'Synthetic Aero Parts GmbH', ccy: 'EUR', amount: 4200 },
  { supplier: 'Example Rotables Ltd', ccy: 'GBP', amount: 3700 },
  { supplier: 'Demo Aviation Supply Inc', ccy: 'USD', amount: 4650 },
];
const normalised = quotes.map((q) => {
  const { rate, date } = usdPer(q.ccy, rates);
  return { ...q, usd: Math.round(q.amount * rate * 100) / 100, fxRate: rate, fxDate: date, fxSource: 'Frankfurter v2 (docs sample)' };
}).sort((a, b) => a.usd - b.usd);

assert.equal(normalised[0].supplier, 'Synthetic Aero Parts GmbH'); // 4200 EUR = 4545.24 USD
assert.equal(normalised[0].usd, 4545.24);
assert.equal(normalised[1].supplier, 'Demo Aviation Supply Inc');
assert.equal(normalised[2].usd, 4801.36); // 3700 GBP * (1.0822/0.83396)
assert.throws(() => parseRates({ error: 'x' }));
console.log('PASS cheapest in USD:', normalised.map((n) => `${n.supplier} ${n.usd}`).join(' | '));

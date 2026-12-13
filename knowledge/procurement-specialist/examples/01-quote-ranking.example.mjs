// Worked example 1 (Sofia): rank AOG quotes by USD price, then lead time, excluding quotes without required trace documents.
// Uses the Frankfurter docs-sample rates (knowledge/api-integration-engineer/examples/fixtures, retrieved 2026-12-12).
import assert from 'node:assert/strict';
const EURUSD = 1.0822, EURGBP = 0.83396;
const toUsd = (ccy, amt) => ccy === 'USD' ? amt : ccy === 'EUR' ? amt * EURUSD : ccy === 'GBP' ? amt * (EURUSD / EURGBP) : NaN;
const quotes = [
  { id: 'Q1', supplier: 'Synthetic Aero Parts GmbH', ccy: 'EUR', amount: 4200, leadDays: 5, docs: true },
  { id: 'Q2', supplier: 'Example Rotables Ltd', ccy: 'GBP', amount: 3300, leadDays: 2, docs: false },
  { id: 'Q3', supplier: 'Demo Aviation Supply Inc', ccy: 'USD', amount: 4545, leadDays: 1, docs: true },
];
const ranked = quotes.filter((q) => q.docs).map((q) => ({ ...q, usd: Math.round(toUsd(q.ccy, q.amount) * 100) / 100 }))
  .sort((a, b) => a.usd - b.usd || a.leadDays - b.leadDays);
assert.deepEqual(ranked.map((q) => q.id), ['Q3', 'Q1']); // 4545.00 < 4545.24; Q2 excluded (missing trace docs)
console.log('PASS ranking (USD, then lead time; incomplete documents excluded):', ranked.map((q) => `${q.id} ${q.usd}`).join(', '));

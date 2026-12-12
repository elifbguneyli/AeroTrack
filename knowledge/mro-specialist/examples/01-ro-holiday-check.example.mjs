// Worked example 1 (Kenji): repair-order expected completion vs supplier-country public holidays; add working days for a
// realistic re-promise. Fixture: live Nager.Date v4 TR/2026 (captured 2026-12-12).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const hol = new Set(JSON.parse(readFileSync(new URL('../../api-integration-engineer/examples/fixtures/nager-tr-2026.json', import.meta.url), 'utf8'))
  .filter((h) => h.holidayTypes.includes('Public')).map((h) => h.date));
const iso = (d) => d.toISOString().slice(0, 10);
const isWorking = (d) => d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !hol.has(iso(d));
function addWorkingDays(start, n) { const d = new Date(start + 'T00:00:00Z'); while (n > 0) { d.setUTCDate(d.getUTCDate() + 1); if (isWorking(d)) n--; } return iso(d); }
// Synthetic RO at a fictional TR repair shop: unit received 2026-05-20, quoted 5 working days for teardown inspection.
const due = addWorkingDays('2026-05-20', 5);
assert.equal(due, '2026-06-01'); // Wed 20 May + 5 working days: 21, 22, 25, 26, (Eid al-Adha 27-29, weekend 30-31) 1 Jun
assert.equal(addWorkingDays('2026-06-01', 1), '2026-06-02');
console.log('PASS teardown due (working days, TR holidays):', due, '— calendar-day TAT per docs/07 is still reported separately');

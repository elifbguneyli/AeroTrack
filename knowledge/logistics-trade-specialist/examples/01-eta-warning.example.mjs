// Worked example 1 (Amara): shipment ETA warning when the destination or origin country has a public holiday within
// the clearance window (ETA day and the next working day). Fixture: Nager.Date v4 TR/2026, captured 2026-12-12.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const tr = JSON.parse(readFileSync(new URL('../../api-integration-engineer/examples/fixtures/nager-tr-2026.json', import.meta.url), 'utf8'));
const byDate = new Map(tr.filter((h) => h.holidayTypes.includes('Public')).map((h) => [h.date, h.name]));
function clearanceWarnings(eta, holidays) {
  const out = []; const d = new Date(eta + 'T00:00:00Z');
  for (let i = 0; i < 2; i++) { const k = d.toISOString().slice(0, 10); if (holidays.has(k)) out.push(`${k} ${holidays.get(k)}`); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}
// Synthetic inbound shipment SH-SYN-0042 to IST arriving 2026-10-28 (day before Republic Day).
assert.deepEqual(clearanceWarnings('2026-10-28', byDate), ['2026-10-29 Republic Day']);
assert.deepEqual(clearanceWarnings('2026-11-02', byDate), []);
console.log('PASS customs clearance window warning:', clearanceWarnings('2026-10-28', byDate)[0]);

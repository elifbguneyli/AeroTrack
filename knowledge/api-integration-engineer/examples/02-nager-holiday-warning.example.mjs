// Worked example 2 (Ines): parse a Nager.Date v4 response and warn when a promised date falls on a public holiday.
// Source: https://nagerholidays.com/api (v4 /Holidays/{CountryCode}/{Year}); fixture captured live 2026-12-12.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const raw = JSON.parse(readFileSync(new URL('./fixtures/nager-tr-2026.json', import.meta.url), 'utf8'));

function parseHolidays(rows, cc) {
  if (!Array.isArray(rows)) throw new Error('Unexpected Nager shape');
  return rows
    .filter((h) => h.countryCode === cc && /^\d{4}-\d{2}-\d{2}$/.test(h.date) && Array.isArray(h.holidayTypes))
    .filter((h) => h.holidayTypes.includes('Public'))
    .map((h) => ({ date: h.date, name: h.name, national: h.nationalHoliday === true }));
}

function holidayWarning(promisedDate, supplierCountry, holidays) {
  const hit = holidays.find((h) => h.date === promisedDate);
  return hit ? `Promised date ${promisedDate} is a public holiday in ${supplierCountry} (${hit.name}). Delivery may slip; confirm with the supplier.` : null;
}

const tr = parseHolidays(raw, 'TR');
assert.equal(tr.length, 14);
assert.match(holidayWarning('2026-05-27', 'TR', tr), /Eid al-Adha First Day/);
assert.equal(holidayWarning('2026-05-26', 'TR', tr), null);
console.log('PASS', holidayWarning('2026-05-27', 'TR', tr));

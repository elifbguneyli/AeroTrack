import { describe, expect, it } from 'vitest';
import { computeHolidayAdvisories } from './alerts';
import { HOLIDAY_RUN_MIN_DAYS, holidayWarnings, type CountryHolidays, type HolidayCheck, type HolidayData, type HolidayRecord } from './holidays';
import { po, ro, shipment, supplier } from './fixtures.test-util';

const RETRIEVED = '2026-12-13T08:00:00.000Z';
const row = (date: string, name: string, over: Partial<HolidayRecord> = {}): HolidayRecord => ({
  date,
  name,
  countryCode: 'DE',
  nationalHoliday: true,
  holidayTypes: ['Public'],
  ...over,
});
// 2026-12-24 Thu, 25 Fri (holiday), 26 Sat, 27 Sun, 28 Mon
const DE: CountryHolidays = {
  retrievedAt: RETRIEVED,
  coveredYears: [2026],
  holidays: [row('2026-12-25', 'Christmas Day'), row('2026-12-26', 'St. Stephen’s Day', { nationalHoliday: false }), row('2026-12-31', 'New Year’s Eve', { holidayTypes: ['Bank'] })],
};
const data: HolidayData = { DE };
const check = (over: Partial<HolidayCheck> = {}): HolidayCheck => ({
  entity: 'PURCHASE_ORDER',
  entityId: 'po_1',
  entityLabel: 'PO-26-0001',
  field: 'promisedDeliveryDate',
  date: '2026-12-25',
  country: 'DE',
  ...over,
});
const FORBIDDEN_CAUSAL = /delayed because|caused|because of|due to|will be late|is late/i;

describe('holidayWarnings (pure, advisory)', () => {
  it('a date on a public national holiday is a WARNING with "may" wording, the holiday and the source', () => {
    const { warnings, missing } = holidayWarnings([check()], data);
    expect(missing).toEqual([]);
    expect(warnings).toHaveLength(1);
    const w = warnings[0]!;
    expect(w).toMatchObject({ kind: 'ON_PUBLIC_HOLIDAY', severity: 'WARNING', date: '2026-12-25', country: 'DE', holidayNames: ['Christmas Day'] });
    expect(w.message).toMatch(/\bmay\b/);
    expect(w.message).toContain('Christmas Day');
    expect(w.message).toContain('2026-12-25');
    expect(w.message).not.toMatch(FORBIDDEN_CAUSAL);
    expect(w.source).toBe(`Public holidays: Nager.Date, retrieved ${RETRIEVED}`);
  });

  it('AOG priority adds "confirm AOG desk availability"', () => {
    const { warnings } = holidayWarnings([check({ priority: 'AOG' })], data);
    expect(warnings[0]!.message).toContain('confirm AOG desk availability');
    expect(holidayWarnings([check({ priority: 'ROUTINE' })], data).warnings[0]!.message).not.toContain('AOG');
  });

  it('a regional holiday is INFO, "regional, may apply"', () => {
    const { warnings } = holidayWarnings([check({ date: '2026-12-26' })], data);
    expect(warnings.map((w) => w.kind)).toEqual(['ON_REGIONAL_HOLIDAY']);
    expect(warnings[0]).toMatchObject({ severity: 'INFO' });
    expect(warnings[0]!.message).toMatch(/regional, may apply/);
  });

  it('only holidayTypes containing "Public" produce warnings', () => {
    expect(holidayWarnings([check({ date: '2026-12-31' })], data).warnings).toEqual([]);
  });

  it('the last working day before a run of 3+ closure days (with a holiday in it) is INFO', () => {
    const { warnings } = holidayWarnings([check({ date: '2026-12-24' })], data);
    expect(warnings.map((w) => w.kind)).toEqual(['BEFORE_CLOSURE_RUN']);
    expect(warnings[0]).toMatchObject({ severity: 'INFO', holidayNames: ['Christmas Day'] });
    expect(warnings[0]!.message).toMatch(/last working day before 3 closure days/);
    expect(warnings[0]!.message).toMatch(/\bmay\b/);
    expect(HOLIDAY_RUN_MIN_DAYS).toBe(3);
  });

  it('a plain weekend never warns on its own (no holiday in the run)', () => {
    // Fri 2026-12-18 is followed by Sat/Sun only: 2 closure days and no holiday
    expect(holidayWarnings([check({ date: '2026-12-18' })], data).warnings).toEqual([]);
    expect(holidayWarnings([check({ date: '2026-12-23' })], data).warnings).toEqual([]);
  });

  it('a window notice counts and names the public holidays inside it', () => {
    const { warnings } = holidayWarnings([check({ entity: 'REPAIR_ORDER', entityLabel: 'RO-26-0001', field: 'expectedCompletionDate', date: '2026-12-30', windowStart: '2026-12-20' })], data);
    const win = warnings.find((w) => w.kind === 'HOLIDAYS_IN_WINDOW');
    expect(win).toBeTruthy();
    expect(win!.message).toMatch(/1 public holiday in DE fall from 2026-12-20 up to 2026-12-30/);
    expect(win!.message).toContain('Christmas Day');
    expect(win!.message).toMatch(/\bmay\b/);
  });

  it('missing country or uncovered year is reported as missing, never as "no holidays"', () => {
    const res = holidayWarnings([check({ country: 'FR' }), check({ entityId: 'po_2', date: '2027-01-04' })], data);
    expect(res.warnings).toEqual([]);
    expect(res.missing).toEqual([
      { country: 'DE', year: 2027 },
      { country: 'FR', year: 2026 },
    ]);
  });

  it('skips dates before today and is deterministic and total on malformed input', () => {
    expect(holidayWarnings([check()], data, '2026-12-26').warnings).toEqual([]);
    const junk = [check({ date: 'nope' }), check({ country: 'de' }), null as never, {} as never];
    expect(() => holidayWarnings(junk, data)).not.toThrow();
    const dirty: HolidayData = { DE: { retrievedAt: RETRIEVED, holidays: [row('2026-12-25', 'Day\u202E\u200B Off'), { date: 'x' } as never, null as never, row('2026-12-25', '   ')] } };
    const w = holidayWarnings([check()], dirty).warnings;
    expect(w[0]!.holidayNames).toEqual(['Day Off']);
    expect(JSON.stringify(holidayWarnings([check(), check({ entityId: 'po_2', date: '2026-12-24' })], data))).toBe(
      JSON.stringify(holidayWarnings([check(), check({ entityId: 'po_2', date: '2026-12-24' })], data)),
    );
    expect(holidayWarnings([check({ countryCode: 'DE' } as never)], { DE: { retrievedAt: 'bad', holidays: [] } }).missing).toHaveLength(1);
  });

  it('never states a cause: no warning text contains causal wording', () => {
    const all = holidayWarnings(
      [check(), check({ date: '2026-12-24', entityId: 'a' }), check({ date: '2026-12-26', entityId: 'b' }), check({ entityId: 'c', date: '2026-12-30', windowStart: '2026-12-20' })],
      data,
    ).warnings;
    expect(all.length).toBeGreaterThanOrEqual(4);
    for (const w of all) {
      expect(w.message).toMatch(/\bmay\b/);
      expect(w.message).not.toMatch(FORBIDDEN_CAUSAL);
    }
  });

  it('orders WARNING before INFO', () => {
    const { warnings } = holidayWarnings([check({ date: '2026-12-24', entityId: 'a' }), check({ date: '2026-12-25', entityId: 'b' })], data);
    expect(warnings.map((w) => w.severity)).toEqual(['WARNING', 'INFO']);
  });
});

describe('computeHolidayAdvisories (derived from stored inputs, nothing stored)', () => {
  const sup = supplier({ id: 'sup_1', country: 'DE' });
  const db = {
    suppliers: [sup, supplier({ id: 'sup_4', country: 'DE' })],
    purchaseOrders: [
      po({ id: 'po_1', number: 'PO-26-0001', status: 'ACKNOWLEDGED', priority: 'AOG', promisedDeliveryDate: '2026-12-25' }),
      po({ id: 'po_closed', number: 'PO-26-0002', status: 'CLOSED', promisedDeliveryDate: '2026-12-25' }),
    ],
    repairOrders: [ro({ id: 'ro_1', number: 'RO-26-0001', status: 'IN_REPAIR', vendorId: 'sup_4', sentDate: '2026-12-20', expectedCompletionDate: '2026-12-30' })],
    shipments: [
      shipment({ id: 'sh_1', number: 'SH-26-0001', direction: 'INBOUND', status: 'IN_TRANSIT', shipDate: '2026-12-24', expectedDeliveryDate: '2026-12-25', originCountry: 'DE', destinationCountry: 'DE' }),
      shipment({ id: 'sh_2', number: 'SH-26-0002', status: 'DELIVERED', shipDate: '2026-12-24', expectedDeliveryDate: '2026-12-25', originCountry: 'DE', destinationCountry: 'DE' }),
    ],
  };

  it('checks open POs, ROs and shipments in the right countries and skips closed ones', () => {
    const res = computeHolidayAdvisories(db, { homeCountry: 'TR' }, data, '2026-12-13');
    const ids = res.warnings.map((w) => `${w.entityLabel}:${w.kind}`);
    expect(ids).toContain('PO-26-0001:ON_PUBLIC_HOLIDAY');
    expect(ids).toContain('RO-26-0001:HOLIDAYS_IN_WINDOW');
    expect(ids).toContain('SH-26-0001:ON_PUBLIC_HOLIDAY');
    expect(ids).toContain('SH-26-0001:BEFORE_CLOSURE_RUN');
    expect(res.warnings.some((w) => w.entityLabel === 'PO-26-0002' || w.entityLabel === 'SH-26-0002')).toBe(false);
    // home country has no data: reported, not silently "no holidays"
    expect(res.missing).toContainEqual({ country: 'TR', year: 2026 });
    const aog = res.warnings.find((w) => w.entityLabel === 'PO-26-0001')!;
    expect(aog.message).toContain('confirm AOG desk availability');
  });

  it('works without settings and does not touch records', () => {
    const before = JSON.stringify(db);
    const res = computeHolidayAdvisories(db, undefined, data, '2026-12-13');
    expect(res.warnings.length).toBeGreaterThan(0);
    expect(JSON.stringify(db)).toBe(before);
  });
});

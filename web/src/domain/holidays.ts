/**
 * Holiday context (ADR-0011 D6, OD-6, docs/data-model.md s11.8). PURE and ADVISORY.
 * Input: holiday records already fetched and validated by the integration layer (no network here), plus the dates to
 * check. Output: advisory warnings that use "may" wording. A holiday is a potential operational risk, never a
 * recorded or confirmed delay reason: nothing here is stored on a record, blocks a transition, or feeds
 * `documentedReasons`, OTD or TAT (those stay calendar-day, docs/07).
 * Weekend = Saturday and Sunday [ASSUMPTION]; it varies by country, so a plain weekend never produces a warning on
 * its own: a "run of closure days" needs at least one public holiday in it.
 */
import { addDays, daysBetween, isIsoDate, isIsoDateTime } from './dates';
import { sanitizeText } from './money';
import type { CountryCode, EntityType, IsoDate, IsoDateTime, Priority } from './types';

export const HOLIDAY_SOURCE_NAME = 'Nager.Date';
export const HOLIDAY_NAME_MAX = 120;
/** Closure run (weekend and/or public holidays) that triggers the "last working day before" notice. */
export const HOLIDAY_RUN_MIN_DAYS = 3;
const MAX_RUN_LOOKAHEAD = 14;

/** One provider row (shape of Nager.Date v4 after strict parsing by the integration layer). */
export interface HolidayRecord {
  date: IsoDate;
  name: string;
  countryCode: CountryCode;
  /** false = regional (subdivision) holiday: shown as "may apply" at info level. */
  nationalHoliday: boolean;
  holidayTypes: readonly string[];
  subdivisionCodes?: readonly string[] | null;
}
/** Holidays for one country, with provenance for the label "Public holidays: Nager.Date, retrieved <time>". */
export interface CountryHolidays {
  holidays: readonly HolidayRecord[];
  retrievedAt: IsoDateTime;
  /** Years the data covers. When given, a check in another year reports the country/year as missing instead of "no holiday". */
  coveredYears?: readonly number[];
}
export type HolidayData = Readonly<Record<CountryCode, CountryHolidays | undefined>>;

export type HolidayField = 'promisedDeliveryDate' | 'expectedCompletionDate' | 'shipDate' | 'expectedDeliveryDate';
export const HOLIDAY_FIELD_LABELS: Record<HolidayField, string> = {
  promisedDeliveryDate: 'promised delivery date',
  expectedCompletionDate: 'expected completion date',
  shipDate: 'ship date',
  expectedDeliveryDate: 'expected delivery date',
};

/** A date to check, in the country where it matters. `windowStart` turns on the "holidays inside the window" notice. */
export interface HolidayCheck {
  entity: EntityType;
  entityId: string;
  entityLabel: string;
  field: HolidayField;
  date: IsoDate;
  country: CountryCode;
  priority?: Priority;
  windowStart?: IsoDate;
}

export type HolidayWarningKind = 'ON_PUBLIC_HOLIDAY' | 'ON_REGIONAL_HOLIDAY' | 'BEFORE_CLOSURE_RUN' | 'HOLIDAYS_IN_WINDOW';
export interface HolidayWarning {
  /** `${kind}:${entityId}:${field}` */
  id: string;
  kind: HolidayWarningKind;
  severity: 'WARNING' | 'INFO';
  entity: EntityType;
  entityId: string;
  entityLabel: string;
  field: HolidayField;
  date: IsoDate;
  country: CountryCode;
  holidayNames: string[];
  /** Advisory text; always contains "may". Never says "delayed because" or "caused". */
  message: string;
  /** "Public holidays: Nager.Date, retrieved <time>". */
  source: string;
}
export interface HolidayAdvisories {
  warnings: HolidayWarning[];
  /** Countries/years that were needed but not covered by the data: show "Holiday data unavailable", never "no holidays". */
  missing: Array<{ country: CountryCode; year: number }>;
}

const SEVERITY_ORDER = { WARNING: 0, INFO: 1 } as const;

// ------------------------------------------------------------ helpers
const weekday = (d: IsoDate): number => new Date(`${d}T00:00:00.000Z`).getUTCDay(); // 0 Sun .. 6 Sat
const isWeekend = (d: IsoDate): boolean => weekday(d) === 0 || weekday(d) === 6;
const isPublic = (h: HolidayRecord): boolean => h.holidayTypes.includes('Public');
const fmtNames = (names: readonly string[]): string => names.join(', ');
const sourceLabel = (retrievedAt: IsoDateTime): string => `Public holidays: ${HOLIDAY_SOURCE_NAME}, retrieved ${retrievedAt}`;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Defensive re-check of provider rows (the cache is validated upstream, but this module must never trust or throw). */
function cleanRows(rows: readonly HolidayRecord[] | undefined, country: CountryCode): HolidayRecord[] {
  if (!Array.isArray(rows)) return [];
  const out: HolidayRecord[] = [];
  for (const r of rows as HolidayRecord[]) {
    if (!r || typeof r !== 'object' || !isIsoDate(r.date) || r.countryCode !== country) continue;
    if (!Array.isArray(r.holidayTypes) || !r.holidayTypes.every((t) => typeof t === 'string')) continue;
    const name = typeof r.name === 'string' ? sanitizeText(r.name).slice(0, HOLIDAY_NAME_MAX) : '';
    if (!name) continue;
    out.push({ date: r.date, name, countryCode: country, nationalHoliday: r.nationalHoliday === true, holidayTypes: r.holidayTypes });
  }
  return out;
}

interface CountryIndex {
  national: Map<IsoDate, string[]>;
  regional: Map<IsoDate, string[]>;
  retrievedAt: IsoDateTime;
  years?: readonly number[];
}
function indexCountry(country: CountryCode, data: CountryHolidays | undefined): CountryIndex | undefined {
  if (!data || !isIsoDateTime(data.retrievedAt)) return undefined;
  const national = new Map<IsoDate, string[]>();
  const regional = new Map<IsoDate, string[]>();
  for (const h of cleanRows(data.holidays, country)) {
    if (!isPublic(h)) continue; // only holidayTypes containing "Public" produce warnings
    const target = h.nationalHoliday ? national : regional;
    const names = target.get(h.date) ?? [];
    if (!names.includes(h.name)) names.push(h.name);
    target.set(h.date, names);
  }
  return { national, regional, retrievedAt: data.retrievedAt, ...(Array.isArray(data.coveredYears) ? { years: data.coveredYears } : {}) };
}

const isClosure = (idx: CountryIndex, d: IsoDate): boolean => isWeekend(d) || idx.national.has(d);

/** Closure days directly after `date` (weekend or national public holiday), and the holiday names among them. */
function closureRunAfter(idx: CountryIndex, date: IsoDate): { days: number; names: string[] } {
  let days = 0;
  const names: string[] = [];
  for (let i = 1; i <= MAX_RUN_LOOKAHEAD; i++) {
    const d = addDays(date, i);
    if (!isClosure(idx, d)) break;
    days++;
    for (const n of idx.national.get(d) ?? []) if (!names.includes(n)) names.push(n);
  }
  return { days, names };
}

// ------------------------------------------------------------ main
/**
 * Advisory warnings for `checks`. Dates before `today` (when given) are skipped. Deterministic order: severity, date,
 * entity label, field. Pure and total: malformed input is ignored, never thrown.
 */
export function holidayWarnings(checks: readonly HolidayCheck[], data: HolidayData, today?: IsoDate): HolidayAdvisories {
  const warnings: HolidayWarning[] = [];
  const missing = new Map<string, { country: CountryCode; year: number }>();
  const indexes = new Map<CountryCode, CountryIndex | undefined>();
  const idxFor = (country: CountryCode) => {
    if (!indexes.has(country)) indexes.set(country, indexCountry(country, data[country]));
    return indexes.get(country);
  };
  const seen = new Set<string>();
  const push = (w: Omit<HolidayWarning, 'id'>) => {
    const id = `${w.kind}:${w.entityId}:${w.field}`;
    if (seen.has(id)) return;
    seen.add(id);
    warnings.push({ id, ...w });
  };

  for (const c of checks) {
    if (!c || typeof c !== 'object' || !isIsoDate(c.date) || typeof c.country !== 'string' || !/^[A-Z]{2}$/.test(c.country)) continue;
    if (today !== undefined && c.date < today) continue;
    const idx = idxFor(c.country);
    const year = Number(c.date.slice(0, 4));
    if (!idx || (idx.years && !idx.years.includes(year))) {
      missing.set(`${c.country}:${year}`, { country: c.country, year });
      continue;
    }
    const base = { entity: c.entity, entityId: c.entityId, entityLabel: c.entityLabel, field: c.field, date: c.date, country: c.country, source: sourceLabel(idx.retrievedAt) };
    const what = `${c.entityLabel}: the ${HOLIDAY_FIELD_LABELS[c.field]} ${c.date}`;
    const aog = c.priority === 'AOG' ? ' AOG priority: confirm AOG desk availability.' : '';

    const nat = idx.national.get(c.date);
    if (nat) {
      push({
        ...base,
        kind: 'ON_PUBLIC_HOLIDAY',
        severity: 'WARNING',
        holidayNames: nat,
        message: `${what} falls on a public holiday in ${c.country} (${fmtNames(nat)}). Offices may be closed; confirm availability with the other party.${aog}`,
      });
    }
    const reg = idx.regional.get(c.date);
    if (reg) {
      push({
        ...base,
        kind: 'ON_REGIONAL_HOLIDAY',
        severity: 'INFO',
        holidayNames: reg,
        message: `${what} is a regional public holiday in ${c.country} (${fmtNames(reg)}), regional, may apply to some locations.${aog}`,
      });
    }
    if (!nat && !isClosure(idx, c.date)) {
      const run = closureRunAfter(idx, c.date);
      if (run.days >= HOLIDAY_RUN_MIN_DAYS && run.names.length > 0) {
        push({
          ...base,
          kind: 'BEFORE_CLOSURE_RUN',
          severity: 'INFO',
          holidayNames: run.names,
          message: `${what} is the last working day before ${plural(run.days, 'closure day')} in ${c.country} (weekend and public holidays: ${fmtNames(run.names)}). Handling may be limited; confirm availability.${aog}`,
        });
      }
    }
    if (c.windowStart !== undefined && isIsoDate(c.windowStart) && c.windowStart <= c.date) {
      const names: string[] = [];
      let count = 0;
      const span = daysBetween(c.windowStart, c.date);
      for (let i = 0; i < span; i++) {
        const d = addDays(c.windowStart, i);
        const n = idx.national.get(d);
        if (n) {
          count += 1;
          names.push(`${d} ${fmtNames(n)}`);
        }
      }
      if (count > 0) {
        push({
          ...base,
          kind: 'HOLIDAYS_IN_WINDOW',
          severity: 'INFO',
          holidayNames: names,
          message: `${c.entityLabel}: ${plural(count, 'public holiday')} in ${c.country} fall from ${c.windowStart} up to ${c.date} (${names.join('; ')}). They may affect handling time in that window.${aog}`,
        });
      }
    }
  }
  warnings.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.date.localeCompare(b.date) ||
      a.entityLabel.localeCompare(b.entityLabel) ||
      a.id.localeCompare(b.id),
  );
  return { warnings, missing: [...missing.values()].sort((a, b) => a.country.localeCompare(b.country) || a.year - b.year) };
}

import type { IsoDate } from './types';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/** True for a real calendar date written as YYYY-MM-DD. */
export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string') return false;
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** True for a full ISO 8601 UTC timestamp (as produced by Date#toISOString). */
export function isIsoDateTime(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    isIsoDate(value.slice(0, 10))
  );
}

function utcDay(value: string): number {
  const day = value.slice(0, 10);
  const m = DATE_RE.exec(day);
  if (!m) return Number.NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / MS_PER_DAY;
}

/**
 * Calendar days from `from` to `to` (positive when `to` is later). Accepts YYYY-MM-DD or a full ISO timestamp
 * (only the date part is used). Parsed as UTC midnight, so DST never shifts the result.
 */
export function daysBetween(from: string, to: string): number {
  return Math.round(utcDay(to) - utcDay(from));
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const t = (utcDay(date) + days) * MS_PER_DAY;
  return new Date(t).toISOString().slice(0, 10);
}

/** Local calendar date of `now` as YYYY-MM-DD ("today" for the user). */
export function localToday(now: Date = new Date()): IsoDate {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Deterministic check of figures in AI-generated text against the computed (documented) data. Small local models
 * sometimes invent numbers even when the exact figures are in their prompt; any figure that does not occur in the
 * data is reported so the UI can warn the user to rely on the tables. No React imports.
 */
import type { QueryResult } from './dataQuery';

/** Matches 1,234,567 / 1, 234, 567 / 1 234 567 / 1234.5 */
const NUMBER_RE = /\d{1,3}(?:(?:,\s?|\s)\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;

function normalise(token: string): number {
  return Number(token.replace(/[,\s]/g, ''));
}

export function numbersIn(text: string): { raw: string; value: number }[] {
  return [...text.matchAll(NUMBER_RE)].map((m) => ({ raw: m[0], value: normalise(m[0]) })).filter((n) => Number.isFinite(n.value));
}

/**
 * Returns the figures in `aiText` that do not appear in the data. Numbers up to `ignoreBelow` (list numbering,
 * "2-4 steps", small counts) are not checked.
 */
export function findUnsupportedNumbers(aiText: string, results: Pick<QueryResult, 'summary' | 'rows' | 'notes'>[], ignoreBelow = 10): string[] {
  const corpus = results.map((r) => [r.summary, ...r.notes, ...r.rows.flat()].join(' ')).join(' ');
  const known = new Set(numbersIn(corpus).map((n) => Math.round(n.value * 100) / 100));
  const unsupported: string[] = [];
  for (const n of numbersIn(aiText)) {
    if (n.value <= ignoreBelow) continue;
    if (!known.has(Math.round(n.value * 100) / 100) && !unsupported.includes(n.raw.trim())) unsupported.push(n.raw.trim());
  }
  return unsupported.slice(0, 6);
}

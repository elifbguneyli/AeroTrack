import type { IsoDate } from './types';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** Record id `<prefix>_<12 chars [a-z0-9]>`. Uses crypto when available. */
export function newId(prefix: string): string {
  const bytes = new Uint8Array(12);
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return `${prefix}_${out}`;
}

export const ID_PREFIX = { supplier: 'sup', po: 'po', line: 'pol', part: 'sp', doc: 'doc', ro: 'ro', shipment: 'sh', activity: 'act' } as const;

/** Next business number: highest existing sequence for prefix+year + 1, zero padded to 4. */
export function nextBusinessNumber(prefix: 'PO' | 'RO' | 'SH', date: IsoDate, existing: readonly string[]): string {
  const yy = date.slice(2, 4);
  const re = new RegExp(`^${prefix}-${yy}-(\\d{4})$`);
  let max = 0;
  for (const n of existing) {
    const m = re.exec(n);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${yy}-${String(max + 1).padStart(4, '0')}`;
}

export function nextSupplierNumber(existing: readonly string[]): string {
  let max = 0;
  for (const n of existing) {
    const m = /^SUP-(\d{4})$/.exec(n);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `SUP-${String(max + 1).padStart(4, '0')}`;
}

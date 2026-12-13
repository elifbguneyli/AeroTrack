/**
 * Deterministic line diff for agent proposals (ADR-0012 step 3). Computed by code from the base text and the result
 * text, never written by the model. Rendered as plain text (React text nodes), never as HTML.
 */
export interface DiffLine {
  kind: 'same' | 'del' | 'add';
  text: string;
  oldNo: number | null;
  newNo: number | null;
}

export type DiffRow = DiffLine | { kind: 'gap'; count: number };

/** Above this many LCS cells the changed block is shown as "all removed, then all added" (still exact, just coarser). */
export const MAX_LCS_CELLS = 4_000_000;

export function diffLines(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split('\n');
  const b = newText.split('\n');
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const am = a.slice(pre, a.length - suf);
  const bm = b.slice(pre, b.length - suf);

  const out: DiffLine[] = [];
  let o = 0;
  let n = 0;
  const same = (text: string) => out.push({ kind: 'same', text, oldNo: ++o, newNo: ++n });
  const del = (text: string) => out.push({ kind: 'del', text, oldNo: ++o, newNo: null });
  const add = (text: string) => out.push({ kind: 'add', text, oldNo: null, newNo: ++n });

  a.slice(0, pre).forEach(same);
  const rows = am.length + 1;
  const cols = bm.length + 1;
  if (am.length * bm.length > MAX_LCS_CELLS) {
    am.forEach(del);
    bm.forEach(add);
  } else {
    // L[i][j] = LCS length of am[i..] and bm[j..]; walk forward, preferring deletions on ties (deterministic).
    const L = new Uint32Array(rows * cols);
    const at = (r: number, c: number) => L[r * cols + c] ?? 0;
    for (let i = am.length - 1; i >= 0; i--) {
      for (let j = bm.length - 1; j >= 0; j--) {
        L[i * cols + j] = am[i] === bm[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
      }
    }
    let i = 0;
    let j = 0;
    while (i < am.length && j < bm.length) {
      const x = am[i] as string;
      const y = bm[j] as string;
      if (x === y) {
        same(x);
        i++;
        j++;
      } else if (at(i + 1, j) >= at(i, j + 1)) {
        del(x);
        i++;
      } else {
        add(y);
        j++;
      }
    }
    am.slice(i).forEach(del);
    bm.slice(j).forEach(add);
  }
  a.slice(a.length - suf).forEach(same);
  return out;
}

/** Keeps `context` unchanged lines around each change; longer unchanged runs collapse into a gap row. */
export function withContext(lines: DiffLine[], context = 3): DiffRow[] {
  if (!Number.isFinite(context)) return lines;
  const keep = lines.map(() => false);
  lines.forEach((l, idx) => {
    if (l.kind === 'same') return;
    for (let k = Math.max(0, idx - context); k <= Math.min(lines.length - 1, idx + context); k++) keep[k] = true;
  });
  const rows: DiffRow[] = [];
  let gap = 0;
  lines.forEach((l, idx) => {
    if (keep[idx]) {
      if (gap) rows.push({ kind: 'gap', count: gap });
      gap = 0;
      rows.push(l);
    } else gap++;
  });
  if (gap) rows.push({ kind: 'gap', count: gap });
  return rows;
}

export function diffStats(lines: DiffLine[]): { added: number; removed: number } {
  return { added: lines.filter((l) => l.kind === 'add').length, removed: lines.filter((l) => l.kind === 'del').length };
}

const MARK = { same: ' ', del: '-', add: '+' } as const;

/** Unified-style text, one row per line (used by the view and by tests). */
export function formatRow(row: DiffRow): string {
  return row.kind === 'gap' ? `@@ ${row.count} unchanged line${row.count === 1 ? '' : 's'} @@` : `${MARK[row.kind]} ${row.text}`;
}

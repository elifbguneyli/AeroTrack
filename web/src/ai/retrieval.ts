import { isInternalPath } from './sanitize';

/**
 * Keyword (BM25) retrieval over the real project knowledge: research docs (docs/01–13), v1 requirement and design
 * deliverables, skills (.claude/skills) and knowledge folders (knowledge/). Pure functions plus a lazy loader so
 * the text is only bundled into the AI Experts chunk. No React imports.
 */

export interface Passage {
  /** Repository-relative path, e.g. "docs/03-mro-workflows.md". */
  path: string;
  heading: string;
  text: string;
}

export interface ScoredPassage extends Passage {
  score: number;
}

const STOP = new Set(
  'a an and are as at be by can do does for from has have how i in is it its of on or our should that the their this to was we what when which who why will with you your'.split(' '),
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t));
}

/** Splits markdown into passages by ## / ### headings, then by size (~1,200 characters). */
export function chunkMarkdown(path: string, markdown: string, maxChars = 1200): Passage[] {
  const out: Passage[] = [];
  const title = /^# (.+)$/m.exec(markdown)?.[1]?.trim() ?? path;
  const parts = markdown.replace(/\r\n/g, '\n').split(/^(?=#{2,3} )/m);
  for (const part of parts) {
    const heading = /^#{2,3} (.+)$/m.exec(part)?.[1]?.trim() ?? title;
    const body = part.replace(/^---\n[\s\S]*?\n---\n/, '').trim();
    if (body.length < 40) continue;
    for (let i = 0; i < body.length; i += maxChars) {
      out.push({ path, heading, text: body.slice(i, i + maxChars) });
    }
  }
  return out;
}

export class Bm25Index {
  private readonly docs: { passage: Passage; tf: Map<string, number>; len: number }[];
  private readonly df = new Map<string, number>();
  private readonly avgLen: number;

  constructor(passages: Passage[]) {
    this.docs = passages.map((passage) => {
      const tokens = tokenize(`${passage.heading} ${passage.text}`);
      const tf = new Map<string, number>();
      for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
      return { passage, tf, len: tokens.length };
    });
    this.avgLen = this.docs.reduce((s, d) => s + d.len, 0) / Math.max(1, this.docs.length);
  }

  get size(): number {
    return this.docs.length;
  }

  /** Top-k passages; `boost(path)` multiplies scores (e.g. for an agent's own research and skills). */
  search(query: string, k = 4, boost: (path: string) => number = () => 1): ScoredPassage[] {
    const terms = Array.from(new Set(tokenize(query)));
    if (terms.length === 0) return [];
    const n = this.docs.length;
    const k1 = 1.4;
    const b = 0.75;
    const scored: ScoredPassage[] = [];
    for (const d of this.docs) {
      let score = 0;
      for (const t of terms) {
        const f = d.tf.get(t);
        if (!f) continue;
        const df = this.df.get(t) ?? 0;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / this.avgLen)));
      }
      if (score > 0) scored.push({ ...d.passage, score: score * boost(d.passage.path) });
    }
    return scored.sort((x, y) => y.score - x.score).slice(0, k);
  }
}

/** Lazily loads and indexes the knowledge corpus once (the text is code-split into the AI Experts chunk). */
let indexPromise: Promise<Bm25Index> | null = null;

export function loadKnowledgeIndex(): Promise<Bm25Index> {
  indexPromise ??= (async () => {
    const sources = {
      ...import.meta.glob('../../../docs/[01][0-9]-*.md', { query: '?raw', import: 'default' }),
      ...import.meta.glob('../../../docs/{product-requirements,data-model,software-architecture,local-ai-architecture}.md', { query: '?raw', import: 'default' }),
      ...import.meta.glob('../../../docs/{requirements,analytics,design}/*.md', { query: '?raw', import: 'default' }),
      ...import.meta.glob('../../../.claude/skills/*/SKILL.md', { query: '?raw', import: 'default' }),
      ...import.meta.glob('../../../knowledge/**/*.md', { query: '?raw', import: 'default' }),
    } as Record<string, () => Promise<string>>;
    const passages: Passage[] = [];
    await Promise.all(
      Object.entries(sources)
        .map(([path, load]) => [path.replace(/^(\.\.\/)+/, ''), load] as const)
        .filter(([path]) => !isInternalPath(path)) // internal team-protocol skills never reach user answers
        .map(async ([path, load]) => {
          passages.push(...chunkMarkdown(path, await load()));
        }),
    );
    passages.sort((a, b) => a.path.localeCompare(b.path));
    return new Bm25Index(passages);
  })();
  return indexPromise;
}

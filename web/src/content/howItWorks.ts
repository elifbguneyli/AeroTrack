import raw from './how-it-works.json';

export interface HowItWorksSection { heading: string; body: string }
export interface ReleaseNote { date: string; text: string }
export interface HowItWorksContent {
  title: string;
  intro: string;
  sections: HowItWorksSection[];
  releaseNotes: ReleaseNote[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, at: string): string => {
  if (typeof v !== 'string') throw new Error(`${at} must be a string`);
  return v;
};
const list = (v: unknown, at: string): unknown[] => {
  if (!Array.isArray(v)) throw new Error(`${at} must be an array`);
  return v;
};

/** Strict parser: throws on any shape mismatch or unexpected key. */
export function parseHowItWorks(input: unknown): HowItWorksContent {
  if (!isObj(input)) throw new Error('content must be an object');
  const known = (o: Record<string, unknown>, keys: string[], at: string) => {
    for (const k of Object.keys(o)) if (!keys.includes(k)) throw new Error(`${at}: unexpected key ${k}`);
  };
  known(input, ['title', 'intro', 'sections', 'releaseNotes'], 'content');
  return {
    title: str(input.title, 'title'),
    intro: str(input.intro, 'intro'),
    sections: list(input.sections, 'sections').map((s, i) => {
      if (!isObj(s)) throw new Error(`sections[${i}] must be an object`);
      known(s, ['heading', 'body'], `sections[${i}]`);
      return { heading: str(s.heading, `sections[${i}].heading`), body: str(s.body, `sections[${i}].body`) };
    }),
    releaseNotes: list(input.releaseNotes, 'releaseNotes').map((n, i) => {
      if (!isObj(n)) throw new Error(`releaseNotes[${i}] must be an object`);
      known(n, ['date', 'text'], `releaseNotes[${i}]`);
      const date = str(n.date, `releaseNotes[${i}].date`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`releaseNotes[${i}].date must be YYYY-MM-DD`);
      return { date, text: str(n.text, `releaseNotes[${i}].text`) };
    }),
  };
}

/** Newest first; stable for equal dates. */
export const sortNewestFirst = (notes: ReleaseNote[]): ReleaseNote[] =>
  [...notes].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

export const HOW_IT_WORKS: HowItWorksContent = parseHowItWorks(raw);

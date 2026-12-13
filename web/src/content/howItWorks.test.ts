import { readFileSync } from 'node:fs';
import { contentJsonProblem } from '../../shared/agentPolicy.mjs';
import { HOW_IT_WORKS, parseHowItWorks, sortNewestFirst } from './howItWorks';

const text = readFileSync('src/content/how-it-works.json', 'utf8');

describe('how-it-works content', () => {
  it('passes the shared agent content policy', () => {
    expect(contentJsonProblem(text)).toBeNull();
    expect(contentJsonProblem(text, text)).toBeNull();
  });
  it('has at least one release note and no forbidden wording', () => {
    expect(HOW_IT_WORKS.releaseNotes.length).toBeGreaterThan(0);
    expect(text).not.toMatch(/airworthy|certified aviation/i);
  });
  it('parser rejects bad shapes', () => {
    const ok = JSON.parse(text);
    expect(() => parseHowItWorks({ ...ok, extra: 1 })).toThrow();
    expect(() => parseHowItWorks({ ...ok, title: 3 })).toThrow();
    expect(() => parseHowItWorks({ ...ok, releaseNotes: [{ date: '13/12/2026', text: 'x' }] })).toThrow();
    expect(() => parseHowItWorks(null)).toThrow();
  });
  it('sorts release notes newest first', () => {
    const s = sortNewestFirst([{ date: '2026-01-01', text: 'a' }, { date: '2026-03-01', text: 'b' }]);
    expect(s.map((n) => n.text)).toEqual(['b', 'a']);
  });
});

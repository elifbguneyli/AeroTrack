// Worked example 1 (Maya): compute parallel waves from the Assignment 2 roadmap dependency graph (docs/assignment-2-roadmap.md §1).
import assert from 'node:assert/strict';
const deps = { P0: [], P1: ['P0'], P2: ['P1'], P3: ['P2'], P4: ['P3'], P5: ['P4'], P6: ['P4'], P8: ['P4'], P7: ['P4'], P9: ['P5', 'P6', 'P7', 'P8'] };
function waves(g) {
  const done = new Set(), out = [];
  while (done.size < Object.keys(g).length) {
    const w = Object.keys(g).filter((t) => !done.has(t) && g[t].every((d) => done.has(d))).sort();
    if (!w.length) throw new Error('cycle');
    w.forEach((t) => done.add(t)); out.push(w);
  }
  return out;
}
const w = waves(deps);
assert.deepEqual(w[5], ['P5', 'P6', 'P7', 'P8']); // PWA, API, Agent Console and pages run in parallel after auth
assert.deepEqual(w.at(-1), ['P9']);
assert.throws(() => waves({ a: ['b'], b: ['a'] }), /cycle/);
console.log('PASS waves:', w.map((x) => x.join('+')).join(' -> '));

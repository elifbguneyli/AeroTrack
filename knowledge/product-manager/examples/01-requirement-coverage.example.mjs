// Worked example 1 (Priya): every Assignment 2 requirement R1-R16 maps to at least one roadmap phase.
import assert from 'node:assert/strict';
const map = { R1: ['P1'], R2: ['P6'], R3: ['P0', 'P9'], R4: ['P1'], R5: ['P2'], R6: ['P2'], R7: ['P2'], R8: ['P2'], R9: ['P3'],
  R10: ['P4'], R11: ['P5'], R12: ['P7'], R13: ['P0', 'P7'], R14: ['P4', 'P7'], R15: ['P8'], R16: ['P9'] };
const missing = Array.from({ length: 16 }, (_, i) => `R${i + 1}`).filter((r) => !map[r]?.length);
assert.deepEqual(missing, []);
const perPhase = {};
for (const [r, ps] of Object.entries(map)) for (const p of ps) (perPhase[p] ??= []).push(r);
assert.ok(perPhase.P7.includes('R12'));
console.log('PASS all 16 requirements mapped; phase load:', Object.entries(perPhase).map(([p, r]) => `${p}:${r.length}`).join(' '));

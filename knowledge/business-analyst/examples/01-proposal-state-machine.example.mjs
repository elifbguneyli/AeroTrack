// Worked example 1 (Lucas): agent-proposal lifecycle transition table with guards (state-machine-design skill).
import assert from 'node:assert/strict';
const T = {
  draft: { validate: 'validated', reject: 'rejected' },
  validated: { approve: 'approved', reject: 'rejected' },
  approved: { open_pr: 'pr_open' },
  pr_open: { checks_pass: 'checks_passed', checks_fail: 'checks_failed', reject: 'rejected' },
  checks_failed: { reject: 'rejected' },
  checks_passed: { merge: 'merged', reject: 'rejected' },
  merged: {}, rejected: {},
};
const GUARD = { approve: (ctx) => ctx.role === 'super_admin', merge: (ctx) => ctx.role === 'super_admin' && ctx.checksGreen, reject: (ctx) => ctx.role === 'super_admin' };
function fire(state, event, ctx) {
  const next = T[state]?.[event];
  if (!next) throw new Error(`illegal ${event} in ${state}`);
  if (GUARD[event] && !GUARD[event](ctx)) throw new Error(`guard failed: ${event}`);
  return next;
}
const admin = { role: 'super_admin', checksGreen: true };
let s = 'draft';
for (const e of ['validate', 'approve', 'open_pr', 'checks_pass', 'merge']) s = fire(s, e, admin);
assert.equal(s, 'merged');
assert.throws(() => fire('validated', 'approve', { role: 'viewer' }), /guard/);
assert.throws(() => fire('pr_open', 'merge', admin), /illegal/);
assert.throws(() => fire('checks_passed', 'merge', { role: 'super_admin', checksGreen: false }), /guard/);
console.log('PASS lifecycle draft→validated→approved→pr_open→checks_passed→merged; viewer and unchecked merges blocked');

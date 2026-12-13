// Worked example 1 (Rafael): generate the expected-status matrix for role × endpoint authorization tests (D-10).
import assert from 'node:assert/strict';
const endpoints = { 'GET /proposals': 'super_admin', 'POST /approve-proposal': 'super_admin', 'POST /commit-proposal': 'super_admin', 'POST /merge-proposal': 'super_admin', 'GET /me': 'any' };
const actors = { anonymous: null, viewer: 'viewer', super_admin: 'super_admin' };
const expected = (need, role) => role === null ? 401 : need === 'any' || need === role ? 200 : 403;
const matrix = Object.entries(endpoints).flatMap(([ep, need]) => Object.entries(actors).map(([a, r]) => ({ ep, actor: a, status: expected(need, r) })));
assert.equal(matrix.length, 15);
assert.equal(matrix.filter((m) => m.actor === 'viewer' && m.status === 403).length, 4);
assert.equal(matrix.filter((m) => m.actor === 'anonymous').every((m) => m.status === 401), true);
console.log('PASS authorization test matrix: 15 cases (anonymous 401 ×5, viewer 403 ×4 + 200 ×1, super_admin 200 ×5)');

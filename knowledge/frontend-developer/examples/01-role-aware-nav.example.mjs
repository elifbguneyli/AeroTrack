// Worked example 1 (Nina): role-aware navigation and agent list (UI convenience only; the server enforces, D-10).
import assert from 'node:assert/strict';
const PRIVILEGED_AGENTS = new Set(['agent-console-engineer', 'meta-agent', 'orchestrator']);
function visible({ role, online }) {
  const nav = ['Dashboard', 'Procurement', 'Spare Parts', 'Repairs', 'Logistics', 'Suppliers', 'Alerts', 'AI Experts', 'How It Works', 'Resources', 'Settings'];
  const consoleActions = role === 'super_admin' && online ? ['Propose change', 'Approve', 'Merge'] : [];
  const agentFilter = (id) => role === 'super_admin' || !PRIVILEGED_AGENTS.has(id);
  return { nav, consoleActions, agentFilter };
}
const viewer = visible({ role: 'viewer', online: true });
assert.deepEqual(viewer.consoleActions, []);
assert.equal(viewer.agentFilter('meta-agent'), false);
assert.equal(viewer.agentFilter('procurement-specialist'), true);
assert.deepEqual(visible({ role: 'super_admin', online: false }).consoleActions, []);
assert.deepEqual(visible({ role: 'super_admin', online: true }).consoleActions, ['Propose change', 'Approve', 'Merge']);
console.log('PASS viewer sees no privileged actions/agents; super_admin offline sees none either');

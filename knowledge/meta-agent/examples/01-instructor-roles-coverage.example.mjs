// Worked example 1 (Quinn): every instructor-required role maps to an existing agent file (docs/expert-roster.md §2a).
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const REQUIRED = {
  'Orchestrator': 'orchestrator', 'Meta agent / agent builder': 'meta-agent', 'Software architect': 'software-architect',
  'API integration expert': 'api-integration-engineer', 'Mobile / PWA engineer': 'pwa-mobile-engineer', 'Security engineer': 'security-reviewer',
  'Agent Console engineer': 'agent-console-engineer', 'Apple Liquid Glass UI designer (Sable)': 'liquid-glass-ui-designer',
  'Apple HIG UX designer (Wren)': 'ux-ui-designer', 'QA engineer': 'qa-tester', 'Netlify engineer': 'devops-engineer',
  'Supabase Auth engineer': 'supabase-auth-engineer',
};
const missing = Object.entries(REQUIRED).filter(([, id]) => !existsSync(resolve(root, `.claude/agents/${id}.md`))).map(([r]) => r);
assert.deepEqual(missing, []);
assert.equal(new Set(Object.values(REQUIRED)).size, 12, 'one agent per required role, no duplicates');
console.log('PASS 12 instructor-required roles map to 12 distinct agent files');

// Worked example 1 (Owen): lint a planned Netlify env var table (research 04): secrets Functions-only, production-only;
// public values Builds scope. Values are never part of the plan.
import assert from 'node:assert/strict';
const SENSITIVE = new Set(['SUPABASE_SECRET_KEY', 'GITHUB_TOKEN']);
function lint(plan) {
  const issues = [];
  for (const v of plan) {
    if ('value' in v) issues.push(`${v.name}: plan must not contain values`);
    if (SENSITIVE.has(v.name)) {
      if (v.scopes.join() !== 'Functions') issues.push(`${v.name}: scope must be Functions only`);
      if (v.contexts.join() !== 'production') issues.push(`${v.name}: production context only`);
    } else if (v.name.startsWith('VITE_') && !v.scopes.includes('Builds')) issues.push(`${v.name}: needs Builds scope`);
  }
  return issues;
}
const plan = [
  { name: 'VITE_SUPABASE_URL', scopes: ['Builds'], contexts: ['production', 'deploy-preview'] },
  { name: 'VITE_SUPABASE_PUBLISHABLE_KEY', scopes: ['Builds'], contexts: ['production', 'deploy-preview'] },
  { name: 'SUPABASE_SECRET_KEY', scopes: ['Functions'], contexts: ['production'] },
  { name: 'GITHUB_TOKEN', scopes: ['Functions'], contexts: ['production'] },
];
assert.deepEqual(lint(plan), []);
assert.deepEqual(lint([{ name: 'GITHUB_TOKEN', scopes: ['Builds', 'Functions'], contexts: ['all'] }]), ['GITHUB_TOKEN: scope must be Functions only', 'GITHUB_TOKEN: production context only']);
console.log('PASS env var plan: secrets Functions+production only; public VITE_ values Builds');

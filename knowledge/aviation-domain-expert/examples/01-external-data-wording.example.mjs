// Worked example 1 (Harald): guardrail scan for labels that external data or AI proposals may add to the UI.
// Forbidden: airworthiness/approval determinations (aviation-compliance-guardrails skill).
import assert from 'node:assert/strict';
const FORBIDDEN = [/\bairworthy\b/i, /\bapproved for (installation|use)\b/i, /\bcertified\b/i, /\bcustoms[- ]cleared\b/i, /\bexport[- ]approved\b/i];
const scan = (s) => FORBIDDEN.filter((r) => r.test(s)).map(String);
const ok = [
  'Reference rate (ECB via Frankfurter), 2026-12-12',
  'Promised date falls on a public holiday in TR (Republic Day). Delivery may slip; confirm with the supplier.',
  'Documents complete',
];
const bad = ['Part is airworthy after holiday', 'Customs cleared automatically (API)'];
ok.forEach((s) => assert.deepEqual(scan(s), [], s));
bad.forEach((s) => assert.ok(scan(s).length > 0, s));
console.log('PASS neutral labels accepted; determinations rejected');

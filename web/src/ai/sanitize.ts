/**
 * Removes internal agent-handoff boilerplate (task briefs, REPORT blocks, "Knowledge to file" etc.) that small
 * models sometimes copy from the team's internal protocol, so user-facing answers contain only the answer.
 * No React imports.
 */

const HANDOFF_LINE = [
  /^\s*(?:#+\s*)?(?:REPORT|TASK)\s+[A-Z]?\d*[a-z]?\b.*$/i,
  /^\s*(?:[-*]\s*)?\**(?:Owner|Depends on|Inputs|Output|Acceptance criteria|Constraints|Files created(?:\/changed)?|Files changed|Decisions made|Assumptions|Open questions(?: \(for whom\))?|Risks \/ guardrail notes|Suggested next steps|Knowledge to file|Status)\**\s*:.*$/i,
  /^\s*(?:[-*]\s*)?.*\b(?:agent-handoff-protocol|knowledge-folder-protocol|task-orchestration|handoff format|brief format)\b.*$/i,
  /^\s*(?:[-*]\s*)?.*\b(?:knowledge\/[a-z-]+\/README\.md|\.claude\/agent-memory|agent memory)\b.*$/i,
];

export function sanitizeAnswer(text: string): string {
  const kept = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !HANDOFF_LINE.some((re) => re.test(line)));
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Skills that describe the team's internal working protocol, not domain knowledge. Excluded from answers. */
export const INTERNAL_SKILLS = new Set([
  'agent-handoff-protocol',
  'knowledge-folder-protocol',
  'task-orchestration',
  'agent-skill-authoring',
  'validate-agent-team',
  'documentation-standards',
]);

export function isInternalPath(path: string): boolean {
  const m = /\.claude\/skills\/([^/]+)\//.exec(path);
  return Boolean(m && INTERNAL_SKILLS.has(m[1] ?? ''));
}

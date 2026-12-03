/**
 * Builds the text that the Agent Console hands to an AI runtime. In this version no model runs in the
 * browser: the user copies a Claude Code command or a context bundle. The same context bundle is the
 * planned input for the local in-browser engine (docs/local-ai-architecture.md). No React imports.
 */
import type { AgentProfile } from './agentParser';

export const REPO_URL = 'https://github.com/elifbguneyli/AeroTrack';

export const CORE_SKILLS = [
  'aerotrack-domain-primer',
  'aviation-compliance-guardrails',
  'knowledge-folder-protocol',
  'agent-handoff-protocol',
] as const;

/** POSIX single-quote escaping so the command can be pasted into a shell safely. */
export function shellQuote(text: string): string {
  return `'${text.replace(/'/g, `'"'"'`)}'`;
}

export function buildClaudeCommand(agentId: string, question: string): string {
  return `claude --agent ${agentId} ${shellQuote(question.trim())}`;
}

export function knowledgePath(agentId: string): string {
  return `knowledge/${agentId}/`;
}

export function repoFileUrl(path: string): string {
  const clean = path.replace(/^\/+/, '');
  return `${REPO_URL}/${clean.endsWith('/') ? 'tree' : 'blob'}/main/${clean}`;
}

/**
 * The context bundle for one agent: its persona and rules, preloaded skills, the knowledge folder and the
 * research to read, then the user's question. Used for "Copy prompt with context" today and as the system +
 * user messages for the local engine later.
 */
export function buildContextBundle(agent: AgentProfile, question: string): string {
  const lines = [
    `# Role: ${agent.firstName} — ${agent.role} (AeroTrack agent "${agent.id}")`,
    '',
    `Personality: ${agent.personality}`,
    `Communication style: ${agent.communicationStyle}`,
    `Working approach: ${agent.workingApproach}`,
    '',
    'Responsibilities:',
    ...agent.responsibilities.map((r) => `- ${r}`),
    '',
    `Preloaded skills (.claude/skills/<name>/SKILL.md): ${agent.skills.join(', ')}`,
    `Knowledge folder to read first: ${knowledgePath(agent.id)}`,
    `Research to read first: ${agent.research.join(', ') || 'docs/README.md'}`,
    '',
    'Rules: AeroTrack is an educational prototype using synthetic data only. Do not make airworthiness,',
    'customs, export-control or dangerous-goods determinations. Cite docs/ sources and tag assumptions.',
    '',
    '# Question',
    question.trim(),
  ];
  return lines.join('\n');
}

export type ModelChoice = 'opus' | 'sonnet' | 'haiku';

export interface NewAgentSpec {
  id: string;
  firstName: string;
  role: string;
  purpose: string;
  model: ModelChoice;
  skills: string[];
}

export function validateNewAgent(spec: NewAgentSpec, existingIds: string[]): Partial<Record<keyof NewAgentSpec, string>> {
  const errors: Partial<Record<keyof NewAgentSpec, string>> = {};
  if (!/^[a-z][a-z0-9-]{1,40}$/.test(spec.id)) errors.id = 'Use 2–41 lowercase letters, digits or hyphens, starting with a letter.';
  else if (existingIds.includes(spec.id)) errors.id = 'An agent with this id already exists. Reuse it instead of creating a duplicate.';
  if (!spec.firstName.trim()) errors.firstName = 'First name is required.';
  if (!spec.role.trim()) errors.role = 'Role is required.';
  if (spec.purpose.trim().length < 20) errors.purpose = 'Describe the purpose and responsibilities (at least 20 characters).';
  return errors;
}

/** The request handed to the meta agent (Quinn), who creates the files and runs the team validator. */
export function buildCreateAgentRequest(spec: NewAgentSpec): string {
  const skills = Array.from(new Set([...CORE_SKILLS, ...spec.skills]));
  return [
    `Create a new AeroTrack project subagent "${spec.id}".`,
    `Persona first name: ${spec.firstName.trim()}. Role: ${spec.role.trim()}. Model: ${spec.model}.`,
    `Purpose and responsibilities: ${spec.purpose.trim()}`,
    `Preload skills: ${skills.join(', ')}.`,
    'Follow the agent-skill-authoring skill: least-privilege tools, team prompt template, knowledge folder',
    `knowledge/${spec.id}/README.md, add it to the orchestrator allowlist, update docs/expert-roster.md,`,
    'docs/skills-matrix.md and docs/agent-brains.md, log it in docs/agent-changelog.md, and run the',
    'validate-agent-team script. Synthetic data only; no secrets.',
  ].join(' ');
}

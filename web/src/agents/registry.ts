/**
 * Loads the real agent team definitions at build time (single source of truth, no duplicated agents):
 *   .claude/agents/*.md            -> agent profiles
 *   .claude/skills/<name>/SKILL.md -> skill descriptions
 *   knowledge/<agent>/README.md    -> knowledge-folder indexes
 * Vite inlines the file contents with `?raw`; nothing is fetched at runtime.
 */
import {
  baseName,
  parentDirName,
  parseAgentMarkdown,
  parseKnowledgeIndex,
  parseSkillMarkdown,
  type AgentProfile,
  type KnowledgeIndexRow,
  type SkillInfo,
} from '../lib/agentParser';

const agentFiles = import.meta.glob('../../../.claude/agents/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const skillFiles = import.meta.glob('../../../.claude/skills/*/SKILL.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const knowledgeFiles = import.meta.glob('../../../knowledge/*/README.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Display order: orchestrator first, meta agent last, the rest as in the roster. */
const ORDER = [
  'orchestrator', 'product-manager', 'aviation-domain-expert', 'business-analyst', 'procurement-specialist',
  'mro-specialist', 'logistics-trade-specialist', 'software-architect', 'ux-ui-designer', 'data-modeler',
  'frontend-developer', 'backend-developer', 'analytics-dashboard-developer', 'qa-tester', 'security-reviewer',
  'devops-engineer', 'api-integration-engineer', 'supabase-auth-engineer', 'pwa-mobile-engineer',
  'agent-console-engineer', 'liquid-glass-ui-designer', 'knowledge-librarian', 'meta-agent',
];

function rank(id: string): number {
  const i = ORDER.indexOf(id);
  return i === -1 ? ORDER.length : i;
}

export const AGENTS: AgentProfile[] = Object.entries(agentFiles)
  .map(([path, text]) => parseAgentMarkdown(text, `.claude/agents/${baseName(path)}.md`))
  .filter((a): a is AgentProfile => a !== null)
  .sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));

export const SKILLS: Record<string, SkillInfo> = Object.fromEntries(
  Object.entries(skillFiles).map(([path, text]) => {
    const info = parseSkillMarkdown(text, parentDirName(path));
    return [info.name, info];
  }),
);

export const KNOWLEDGE: Record<string, KnowledgeIndexRow[]> = Object.fromEntries(
  Object.entries(knowledgeFiles).map(([path, text]) => [parentDirName(path), parseKnowledgeIndex(text)]),
);

export function findAgent(id: string | null | undefined): AgentProfile | undefined {
  return AGENTS.find((a) => a.id === id);
}

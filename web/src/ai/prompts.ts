/**
 * Prompt construction for the local model, grounded in the real agent definitions, skills, knowledge folders,
 * research passages and synthetic business data. Every grounding item is returned as a source so the UI can show
 * what the answer was based on. No React imports.
 */
import type { AgentProfile, SkillInfo } from '../lib/agentParser';
import type { Bm25Index, ScoredPassage } from './retrieval';
import type { ChatMessage } from './types';

export const MAX_HISTORY_MESSAGES = 6;

export interface PromptBundle {
  messages: ChatMessage[];
  sources: string[];
}

const GUARDRAILS = [
  'AeroTrack is an educational prototype that uses synthetic data only.',
  'Never state that a part is airworthy, eligible for installation or approved for return to service, and never make customs, export-control or dangerous-goods determinations; say a qualified professional must decide.',
  'Use only the context below and general aviation knowledge; if the context does not answer the question, say so.',
  'Cite the sources you used by their [S#] tags. Keep the answer under 200 words.',
].join(' ');

function trim(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

export function agentBoost(agent: AgentProfile): (path: string) => number {
  const own = new Set([...agent.research.map((r) => r.replace(/\s.*$/, '')), ...agent.skills.map((s) => `.claude/skills/${s}/SKILL.md`)]);
  return (path) => (own.has(path) || path.startsWith(`knowledge/${agent.id}/`) ? 1.6 : 1);
}

export function retrieveFor(agent: AgentProfile, index: Bm25Index | null, question: string, k = 4): ScoredPassage[] {
  if (!index) return [];
  return index.search(`${question} ${agent.role}`, k, agentBoost(agent));
}

/** System prompt + history + question for one agent persona. */
export function buildAgentPrompt(
  agent: AgentProfile,
  skills: Record<string, SkillInfo>,
  passages: ScoredPassage[],
  business: { text: string; sources: string[] } | null,
  history: ChatMessage[],
  question: string,
): PromptBundle {
  const sources: string[] = [`Agent definition: ${agent.sourcePath}`];
  const skillLines = agent.skills.map((s) => `- ${s}: ${trim(skills[s]?.description ?? '', 160)}`);
  sources.push(`Skills: ${agent.skills.join(', ')}`);
  sources.push(`Knowledge folder: knowledge/${agent.id}/`);
  const contextLines: string[] = [];
  passages.forEach((p, i) => {
    const tag = `S${i + 1}`;
    contextLines.push(`[${tag}] ${p.path} — ${p.heading}\n${trim(p.text, 1100)}`);
    sources.push(`[${tag}] ${p.path} — ${p.heading}`);
  });
  if (business) {
    const tag = `S${passages.length + 1}`;
    contextLines.push(`[${tag}] AeroTrack synthetic business data\n${business.text}`);
    sources.push(...business.sources.map((s) => `[${tag}] ${s}`));
  }
  const system = [
    `You are ${agent.firstName}, the ${agent.role} on the AeroTrack team (aviation procurement and repair management).`,
    agent.personality ? `Personality: ${agent.personality}` : '',
    agent.communicationStyle ? `Communication style: ${agent.communicationStyle}` : '',
    agent.workingApproach ? `Working approach: ${agent.workingApproach}` : '',
    agent.responsibilities.length ? `Responsibilities:\n${agent.responsibilities.slice(0, 6).map((r) => `- ${trim(r, 200)}`).join('\n')}` : '',
    `Skills you apply:\n${skillLines.join('\n')}`,
    `Rules: ${GUARDRAILS}`,
    contextLines.length ? `Context:\n${contextLines.join('\n\n')}` : 'Context: (no matching documents found)',
  ]
    .filter(Boolean)
    .join('\n\n');
  const recent = history.slice(-MAX_HISTORY_MESSAGES).map((m) => ({ role: m.role, content: trim(m.content, 700) }));
  return { messages: [{ role: 'system', content: system }, ...recent, { role: 'user', content: question.trim() }], sources };
}

/** Picks the specialists most relevant to a question by keyword overlap with their role and responsibilities. */
export function pickSpecialists(agents: AgentProfile[], question: string, max = 3): AgentProfile[] {
  const words = new Set(question.toLowerCase().match(/[a-z0-9]+/g) ?? []);
  const excluded = new Set(['orchestrator', 'meta-agent', 'knowledge-librarian']);
  const scored = agents
    .filter((a) => !excluded.has(a.id))
    .map((a) => {
      const text = `${a.role} ${a.description} ${a.responsibilities.join(' ')}`.toLowerCase();
      let score = 0;
      for (const w of words) if (w.length > 3 && text.includes(w)) score += 1;
      return { a, score };
    })
    .sort((x, y) => y.score - x.score || x.a.id.localeCompare(y.a.id));
  const picked = scored.filter((s) => s.score > 0).slice(0, max).map((s) => s.a);
  if (picked.length >= 2) return picked;
  // Default panel for broad questions.
  const fallback = ['product-manager', 'aviation-domain-expert', 'procurement-specialist'];
  return agents.filter((a) => fallback.includes(a.id)).slice(0, max);
}

export function buildConsolidationPrompt(orchestrator: AgentProfile, question: string, contributions: { agent: AgentProfile; answer: string }[]): ChatMessage[] {
  const parts = contributions.map((c) => `${c.agent.firstName} (${c.agent.role}):\n${trim(c.answer, 900)}`).join('\n\n');
  return [
    {
      role: 'system',
      content:
        `You are ${orchestrator.firstName}, the ${orchestrator.role} of the AeroTrack team. Personality: ${orchestrator.personality} ` +
        `Combine the specialists' contributions into one consolidated answer: agreements, differences, and recommended next steps with owners. ` +
        `Do not invent facts that the contributions do not contain. ${GUARDRAILS}`,
    },
    { role: 'user', content: `Question: ${question.trim()}\n\nSpecialist contributions:\n${parts}` },
  ];
}

// ----------------------------------------------------------------- agent generator

export interface GeneratedAgentDraft {
  firstName: string;
  role: string;
  personality: string;
  communicationStyle: string;
  workingApproach: string;
  responsibilities: string[];
  expertise: string[];
  instructions: string;
}

export function buildGeneratorPrompt(description: string): ChatMessage[] {
  return [
    {
      role: 'system',
      content:
        'You design AI expert personas for AeroTrack, an educational aviation procurement and repair management prototype. ' +
        'Reply with ONE JSON object only, no markdown, with exactly these keys: ' +
        '"firstName" (a single first name), "role" (job title), "personality" (one sentence), "communicationStyle" (one sentence), ' +
        '"workingApproach" (one sentence), "responsibilities" (array of 3-5 short strings), "expertise" (array of 3-5 short strings), ' +
        '"instructions" (2-4 sentences telling the expert how to answer, including that it must not make airworthiness or customs determinations).',
    },
    { role: 'user', content: `Create an expert for this need: ${description.trim()}` },
  ];
}

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function list(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => str(x, 200)).filter(Boolean).slice(0, 6);
  if (typeof v === 'string') return v.split(/[;\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 6);
  return [];
}

/** Parses the model's JSON reply. Returns null when no usable JSON object is present. */
export function parseGeneratedAgent(raw: string): GeneratedAgentDraft | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
  const draft: GeneratedAgentDraft = {
    firstName: str(data.firstName, 40).split(/\s+/)[0] ?? '',
    role: str(data.role, 80),
    personality: str(data.personality, 300),
    communicationStyle: str(data.communicationStyle, 300),
    workingApproach: str(data.workingApproach, 300),
    responsibilities: list(data.responsibilities),
    expertise: list(data.expertise),
    instructions: str(data.instructions, 800),
  };
  return draft.firstName && draft.role ? draft : null;
}

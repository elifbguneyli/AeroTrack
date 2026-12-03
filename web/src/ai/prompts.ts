/**
 * Prompt construction for the local model, grounded in the real agent definitions, skills, knowledge folders,
 * research passages and synthetic business data. Every grounding item is returned as a source so the UI can show
 * what the answer was based on. No React imports.
 */
import type { AgentProfile, SkillInfo } from '../lib/agentParser';
import type { Bm25Index, ScoredPassage } from './retrieval';
import { INTERNAL_SKILLS } from './sanitize';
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
  'Cite the sources you used by their [S#] tags. Keep the answer under 200 words. Use Markdown (short headings, bullet lists, tables) where it helps.',
  'Answer the user directly. Never output task briefs, REPORT blocks, handoff formats, file lists or instructions addressed to other agents.',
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
  const domainSkills = agent.skills.filter((s) => !INTERNAL_SKILLS.has(s));
  const skillLines = domainSkills.map((s) => `- ${s}: ${trim(skills[s]?.description ?? '', 160)}`);
  sources.push(`Skills: ${domainSkills.join(', ')}`);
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

export function buildConsolidationPrompt(orchestrator: AgentProfile, question: string, contributions: { agent: AgentProfile; answer: string }[], data?: string): ChatMessage[] {
  const parts = contributions.map((c) => `${c.agent.firstName} (${c.agent.role}):\n${trim(c.answer, 900)}`).join('\n\n');
  return [
    {
      role: 'system',
      content:
        `You are ${orchestrator.firstName}, the ${orchestrator.role} of the AeroTrack team. Personality: ${orchestrator.personality} ` +
        `Combine the specialists' contributions into one consolidated answer in Markdown: agreements, differences, and recommended next steps with owners. ` +
        `Label recommendations as AI-generated. Do not invent facts that the contributions or the computed data do not contain. ${GUARDRAILS}`,
    },
    { role: 'user', content: `Question: ${question.trim()}\n\n${data ? `Computed data (exact):\n${data}\n\n` : ''}Specialist contributions:\n${parts}` },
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

const GENERATOR_EXAMPLE_REQUEST = 'Create an expert for this need: someone who keeps warehouse stock counts accurate';
const GENERATOR_EXAMPLE_REPLY = JSON.stringify({
  firstName: 'Mira',
  role: 'Inventory Control Analyst',
  personality: 'Careful, patient and quietly persistent about data accuracy.',
  communicationStyle: 'Short numbered checklists followed by one clear recommendation.',
  workingApproach: 'Compares system stock with physical counts and explains every difference.',
  responsibilities: ['Plan cycle counts for high-value parts', 'Investigate stock discrepancies', 'Report inventory accuracy monthly'],
  expertise: ['Cycle counting', 'Bin and location control', 'Shelf-life tracking'],
  instructions: 'Answer as Mira using AeroTrack synthetic data. Cite sources. Never make airworthiness or customs determinations.',
});

/** Few-shot prompt: small local models follow a worked example far more reliably than a schema description. */
export function buildGeneratorPrompt(description: string): ChatMessage[] {
  return [
    {
      role: 'system',
      content:
        'You design AI expert personas for AeroTrack, an educational aviation procurement and repair management prototype. ' +
        'Reply with ONE JSON object only (no markdown, no extra text) using exactly the keys firstName, role, personality, ' +
        'communicationStyle, workingApproach, responsibilities (array), expertise (array), instructions. ' +
        'firstName is a single human first name (not a company). The instructions must say the expert never makes airworthiness or customs determinations.',
    },
    { role: 'user', content: GENERATOR_EXAMPLE_REQUEST },
    { role: 'assistant', content: GENERATOR_EXAMPLE_REPLY },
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

function pick(data: Record<string, unknown>, keys: string[]): unknown {
  const lower = Object.fromEntries(Object.entries(data).map(([k, v]) => [k.toLowerCase().replace(/[_\s-]/g, ''), v]));
  for (const k of keys) if (lower[k] !== undefined) return lower[k];
  return undefined;
}

/**
 * Parses the model's JSON reply, tolerating markdown fences and common key synonyms. Returns null when no usable
 * object with at least a role is present. Missing fields stay empty for the user to complete in the review step.
 */
export function parseGeneratedAgent(raw: string): GeneratedAgentDraft | null {
  const cleaned = raw.replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(cleaned.slice(start, end + 1).replace(/,\s*([}\]])/g, '$1')) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const name = str(pick(data, ['firstname', 'name', 'expertname', 'persona']), 60);
  const firstName = /^[A-Z][a-z]+$/.test(name.split(/\s+/)[0] ?? '') && !/aerotrack/i.test(name) ? (name.split(/\s+/)[0] ?? '') : '';
  const draft: GeneratedAgentDraft = {
    firstName,
    role: str(pick(data, ['role', 'title', 'jobtitle', 'position']), 80),
    personality: str(pick(data, ['personality', 'traits']), 300),
    communicationStyle: str(pick(data, ['communicationstyle', 'style', 'tone']), 300),
    workingApproach: str(pick(data, ['workingapproach', 'approach', 'method']), 300),
    responsibilities: list(pick(data, ['responsibilities', 'duties', 'tasks'])),
    expertise: list(pick(data, ['expertise', 'skills', 'specialty', 'specialties', 'areasofexpertise'])),
    instructions: str(pick(data, ['instructions', 'guidelines', 'systemprompt']), 800),
  };
  return draft.role ? draft : null;
}

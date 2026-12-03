/**
 * Browser persistence for generated agents and chat history (localStorage, per browser, synthetic data only).
 * Values are validated on read so tampered storage cannot crash the console. No React imports.
 */
import type { AgentProfile } from '../lib/agentParser';
import { CORE_SKILLS } from '../lib/agentPrompts';
import type { GeneratedAgentDraft } from './prompts';
import type { ChatMessage } from './types';

export const CUSTOM_AGENTS_KEY = 'aerotrack:custom-agents';
export const CHATS_KEY = 'aerotrack:ai-chats';
const MAX_MESSAGES_PER_CHAT = 40;

export interface StoredChatMessage extends ChatMessage {
  role: 'user' | 'assistant';
  sources?: string[];
  modelId?: string;
  /** Persona name for "Ask the Whole Team" contributions. */
  speaker?: string;
  at: string;
}

function read(storage: Storage | undefined, key: string): unknown {
  try {
    const raw = storage?.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function write(storage: Storage | undefined, key: string, value: unknown): void {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    /* quota or disabled storage: keep working in memory */
  }
}

const defaultStorage = (): Storage | undefined => (typeof localStorage === 'undefined' ? undefined : localStorage);

function isStr(v: unknown): v is string {
  return typeof v === 'string';
}

function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter(isStr).slice(0, 12) : [];
}

export function slugify(name: string, role: string): string {
  const base = `${name}-${role}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return `custom-${base || 'agent'}`;
}

export function draftToProfile(draft: GeneratedAgentDraft, id: string, skills: string[]): AgentProfile {
  return {
    id,
    firstName: draft.firstName,
    role: draft.role,
    description: `${draft.instructions} Expertise: ${draft.expertise.join(', ')}.`.trim(),
    model: 'local',
    color: '',
    tools: [],
    skills: Array.from(new Set([...CORE_SKILLS, ...skills])),
    personality: draft.personality,
    communicationStyle: draft.communicationStyle,
    workingApproach: draft.workingApproach,
    responsibilities: [...draft.responsibilities, ...draft.expertise.map((e) => `Expertise: ${e}`)],
    deliverables: [],
    collaboration: 'Works with Maya (orchestrator) and the AeroTrack specialists.',
    research: [],
    sourcePath: 'Generated locally in this browser (localStorage)',
  };
}

function toProfile(v: unknown): AgentProfile | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!isStr(o.id) || !o.id.startsWith('custom-') || !isStr(o.firstName) || !isStr(o.role)) return null;
  return {
    id: o.id,
    firstName: o.firstName.slice(0, 40),
    role: o.role.slice(0, 80),
    description: isStr(o.description) ? o.description.slice(0, 1200) : '',
    model: 'local',
    color: '',
    tools: [],
    skills: strList(o.skills),
    personality: isStr(o.personality) ? o.personality : '',
    communicationStyle: isStr(o.communicationStyle) ? o.communicationStyle : '',
    workingApproach: isStr(o.workingApproach) ? o.workingApproach : '',
    responsibilities: strList(o.responsibilities),
    deliverables: [],
    collaboration: isStr(o.collaboration) ? o.collaboration : '',
    research: [],
    sourcePath: 'Generated locally in this browser (localStorage)',
  };
}

export function loadCustomAgents(storage = defaultStorage()): AgentProfile[] {
  const data = read(storage, CUSTOM_AGENTS_KEY);
  return Array.isArray(data) ? data.map(toProfile).filter((a): a is AgentProfile => a !== null) : [];
}

export function saveCustomAgents(agents: AgentProfile[], storage = defaultStorage()): void {
  write(storage, CUSTOM_AGENTS_KEY, agents);
}

function toMessage(v: unknown): StoredChatMessage | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if ((o.role !== 'user' && o.role !== 'assistant') || !isStr(o.content)) return null;
  return {
    role: o.role,
    content: o.content.slice(0, 8000),
    sources: strList(o.sources),
    modelId: isStr(o.modelId) ? o.modelId : undefined,
    speaker: isStr(o.speaker) ? o.speaker : undefined,
    at: isStr(o.at) ? o.at : '',
  };
}

export function loadChats(storage = defaultStorage()): Record<string, StoredChatMessage[]> {
  const data = read(storage, CHATS_KEY);
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  const out: Record<string, StoredChatMessage[]> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (!/^[a-z0-9-]{1,60}$/.test(key) || !Array.isArray(value)) continue;
    out[key] = value.map(toMessage).filter((m): m is StoredChatMessage => m !== null).slice(-MAX_MESSAGES_PER_CHAT);
  }
  return out;
}

export function saveChats(chats: Record<string, StoredChatMessage[]>, storage = defaultStorage()): void {
  const trimmed = Object.fromEntries(Object.entries(chats).map(([k, v]) => [k, v.slice(-MAX_MESSAGES_PER_CHAT)]));
  write(storage, CHATS_KEY, trimmed);
}

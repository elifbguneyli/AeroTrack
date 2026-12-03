/**
 * Pure parsers for the agent team definitions in `.claude/agents/*.md`, `.claude/skills/<name>/SKILL.md`
 * and `knowledge/<agent>/README.md`. The Agent Console reads the real files at build time (see
 * src/agents/registry.ts), so these parsers are the only place the file format is interpreted.
 * No React imports (architecture rule for src/lib).
 */

export interface AgentProfile {
  /** Subagent id, e.g. "procurement-specialist" (frontmatter `name`). */
  id: string;
  /** Persona first name from the H1, e.g. "Sofia". */
  firstName: string;
  /** Role title from the H1, e.g. "Aviation Procurement Specialist". */
  role: string;
  description: string;
  model: string;
  color: string;
  tools: string[];
  skills: string[];
  personality: string;
  communicationStyle: string;
  workingApproach: string;
  responsibilities: string[];
  deliverables: { name: string; location: string }[];
  collaboration: string;
  /** Research files the agent must read before tasks (from "Before every task"). */
  research: string[];
  /** Path of the source file, for linking. */
  sourcePath: string;
}

export interface SkillInfo {
  name: string;
  description: string;
}

export interface KnowledgeIndexRow {
  file: string;
  purpose: string;
}

/** Minimal frontmatter reader for the subset of YAML used by the team files (scalars and string lists). */
export function parseFrontmatter(text: string): { data: Record<string, string | string[]>; body: string } {
  const normalised = text.replace(/\r\n/g, '\n');
  if (!normalised.startsWith('---\n')) return { data: {}, body: normalised };
  const end = normalised.indexOf('\n---', 4);
  if (end === -1) return { data: {}, body: normalised };
  const block = normalised.slice(4, end);
  const body = normalised.slice(end + 4).replace(/^\n/, '');
  const data: Record<string, string | string[]> = {};
  let currentList: string[] | null = null;
  for (const raw of block.split('\n')) {
    const listItem = /^\s+-\s+(.*)$/.exec(raw);
    if (listItem && currentList) {
      currentList.push(unquote(listItem[1] ?? ''));
      continue;
    }
    const kv = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(raw);
    if (!kv) continue;
    const key = kv[1] as string;
    const value = kv[2] ?? '';
    if (value === '') {
      currentList = [];
      data[key] = currentList;
    } else {
      currentList = null;
      data[key] = unquote(value);
    }
  }
  return { data, body };
}

function unquote(value: string): string {
  const v = value.trim();
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) {
    return v.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  return v;
}

function asString(v: string | string[] | undefined): string {
  return typeof v === 'string' ? v : '';
}

function asList(v: string | string[] | undefined): string[] {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string' && v) return v.split(',').map((s) => s.trim()).filter(Boolean);
  return [];
}

/** Splits a tools string such as "Agent(a, b), Read, Write" without breaking the parenthesised list. */
export function splitTools(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of value) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      if (current.trim()) out.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

function section(body: string, heading: string): string {
  const re = new RegExp(`^## ${heading}\\s*$`, 'm');
  const match = re.exec(body);
  if (!match) return '';
  const rest = body.slice(match.index + match[0].length);
  const next = /^## /m.exec(rest);
  return (next ? rest.slice(0, next.index) : rest).trim();
}

function bullet(identity: string, label: string): string {
  const re = new RegExp(`^- \\*\\*${label}:\\*\\*\\s*(.+)$`, 'm');
  return (re.exec(identity)?.[1] ?? '').trim();
}

export function parseAgentMarkdown(text: string, sourcePath: string): AgentProfile | null {
  const { data, body } = parseFrontmatter(text);
  const id = asString(data.name);
  if (!id) return null;
  const h1 = /^# (.+)$/m.exec(body)?.[1] ?? id;
  const [firstName, ...roleParts] = h1.split(' — ');
  const identity = section(body, 'Identity');
  const personality = bullet(identity, 'Personality').replace(/^You are /, '');
  const responsibilities = section(body, 'Responsibilities')
    .split('\n')
    .map((l) => /^- (.+)$/.exec(l.trim())?.[1])
    .filter((l): l is string => Boolean(l));
  const deliverables = section(body, 'Deliverables')
    .split('\n')
    .filter((l) => l.startsWith('|') && !/^\|\s*-/.test(l) && !/^\|\s*Deliverable\s*\|/.test(l))
    .map((l) => l.split('|').map((c) => c.trim()))
    .map((cells) => ({ name: cells[1] ?? '', location: (cells[2] ?? '').replace(/`/g, '') }))
    .filter((d) => d.name);
  const collaboration = section(body, 'Collaboration').split('\n')[0]?.trim() ?? '';
  const before = section(body, 'Before every task \\(mandatory\\)');
  const research = [...before.matchAll(/^\s+- `([^`]+)`/gm)].map((m) => m[1] as string);
  return {
    id,
    firstName: (firstName ?? id).trim(),
    role: roleParts.join(' — ').trim() || id,
    description: asString(data.description),
    model: asString(data.model) || 'inherit',
    color: asString(data.color),
    tools: splitTools(asString(data.tools)),
    skills: asList(data.skills),
    personality,
    communicationStyle: bullet(identity, 'Communication style'),
    workingApproach: bullet(identity, 'Working approach'),
    responsibilities,
    deliverables,
    collaboration,
    research,
    sourcePath,
  };
}

export function parseSkillMarkdown(text: string, dirName: string): SkillInfo {
  const { data } = parseFrontmatter(text);
  return { name: asString(data.name) || dirName, description: asString(data.description) };
}

/** Reads the "Index of documents in this folder" table of a knowledge README. */
export function parseKnowledgeIndex(text: string): KnowledgeIndexRow[] {
  const idx = text.indexOf('## Index of documents');
  if (idx === -1) return [];
  return text
    .slice(idx)
    .split('\n')
    .filter((l) => l.startsWith('|') && !/^\|\s*-/.test(l) && !/^\|\s*File\s*\|/.test(l))
    .map((l) => l.split('|').map((c) => c.trim()))
    .map((cells) => ({ file: cells[1] ?? '', purpose: cells[2] ?? '' }))
    .filter((r) => r.file);
}

/** Path segment helpers: "../../../.claude/agents/x.md" -> "x". */
export function baseName(path: string): string {
  const file = path.split('/').pop() ?? path;
  return file.replace(/\.md$/, '');
}

export function parentDirName(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 2] ?? '';
}

import { AGENTS, KNOWLEDGE, SKILLS } from '../agents/registry';
import { SUGGESTED_QUESTIONS } from '../agents/suggestedQuestions';
import { parseAgentMarkdown, parseFrontmatter, parseKnowledgeIndex, splitTools } from './agentParser';
import { CORE_SKILLS, buildClaudeCommand, buildContextBundle, buildCreateAgentRequest, repoFileUrl, shellQuote, validateNewAgent } from './agentPrompts';
import { detectWebGpu } from './webgpu';

const SAMPLE = `---
name: sample-agent
description: "Does \\"quoted\\" things"
tools: Agent(a, b), Read, Skill
model: haiku
skills:
  - aerotrack-domain-primer
  - kpi-definitions
---

# Kim — Sample Role

## Identity
- **Personality:** You are calm and precise.
- **Communication style:** Short tables.
- **Working approach:** Read first.

## Before every task (mandatory)
3. Read the research relevant to your role:
   - \`docs/07-kpis.md\`
   - \`docs/design/ (when it exists)\`

## Responsibilities
- First duty.
- Second duty.

## Deliverables
| Deliverable | Location |
|---|---|
| Report | \`docs/x.md\` |

## Collaboration
Works with Maya.
`;

describe('agent file parsing', () => {
  it('parses frontmatter scalars, quoted strings and lists', () => {
    const { data } = parseFrontmatter(SAMPLE);
    expect(data.name).toBe('sample-agent');
    expect(data.description).toBe('Does "quoted" things');
    expect(data.skills).toEqual(['aerotrack-domain-primer', 'kpi-definitions']);
  });

  it('keeps parenthesised tool allowlists together', () => {
    expect(splitTools('Agent(a, b), Read, Skill')).toEqual(['Agent(a, b)', 'Read', 'Skill']);
  });

  it('extracts persona, responsibilities, deliverables and research', () => {
    const a = parseAgentMarkdown(SAMPLE, '.claude/agents/sample-agent.md');
    expect(a).toMatchObject({
      id: 'sample-agent', firstName: 'Kim', role: 'Sample Role', model: 'haiku',
      personality: 'calm and precise.', communicationStyle: 'Short tables.', workingApproach: 'Read first.',
      responsibilities: ['First duty.', 'Second duty.'], collaboration: 'Works with Maya.',
      research: ['docs/07-kpis.md', 'docs/design/ (when it exists)'],
    });
    expect(a?.deliverables).toEqual([{ name: 'Report', location: 'docs/x.md' }]);
  });

  it('returns null without a name and reads knowledge indexes', () => {
    expect(parseAgentMarkdown('# no frontmatter', 'x.md')).toBeNull();
    expect(parseKnowledgeIndex('## Index of documents in this folder\n| File | Purpose |\n|---|---|\n| README.md | This index |')).toEqual([
      { file: 'README.md', purpose: 'This index' },
    ]);
  });
});

describe('agent registry (real .claude/agents files)', () => {
  it('loads all 18 agents with persona, model and skills, orchestrator first and meta agent last', () => {
    expect(AGENTS).toHaveLength(18);
    expect(AGENTS[0]?.id).toBe('orchestrator');
    expect(AGENTS.at(-1)?.id).toBe('meta-agent');
    for (const a of AGENTS) {
      expect(a.firstName).toMatch(/^[A-Z]/);
      expect(['opus', 'sonnet', 'haiku']).toContain(a.model);
      expect(a.personality.length).toBeGreaterThan(10);
      expect(a.responsibilities.length).toBeGreaterThan(0);
      for (const core of CORE_SKILLS) expect(a.skills).toContain(core);
      for (const s of a.skills) expect(SKILLS[s]?.description, `skill ${s}`).toBeTruthy();
      expect(KNOWLEDGE[a.id], `knowledge/${a.id}`).toBeDefined();
      expect(SUGGESTED_QUESTIONS[a.id]?.length, `questions for ${a.id}`).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('prompt builders', () => {
  it('quotes questions safely for the shell', () => {
    expect(shellQuote("it's")).toBe(`'it'"'"'s'`);
    expect(buildClaudeCommand('mro-specialist', "  What's BER?  ")).toBe(`claude --agent mro-specialist 'What'"'"'s BER?'`);
  });

  it('builds a context bundle with persona, knowledge folder and research', () => {
    const agent = AGENTS.find((a) => a.id === 'procurement-specialist');
    if (!agent) throw new Error('missing agent');
    const bundle = buildContextBundle(agent, 'Compare quotes');
    expect(bundle).toContain('Sofia');
    expect(bundle).toContain('knowledge/procurement-specialist/');
    expect(bundle).toContain('docs/01-aviation-procurement.md');
    expect(bundle.endsWith('Compare quotes')).toBe(true);
  });

  it('validates new agents and refuses duplicates of existing agents', () => {
    const spec = { id: 'qa-tester', firstName: 'X', role: 'Y', purpose: 'short', model: 'sonnet' as const, skills: [] };
    const errors = validateNewAgent(spec, AGENTS.map((a) => a.id));
    expect(errors.id).toMatch(/already exists/);
    expect(errors.purpose).toBeDefined();
    const ok = { ...spec, id: 'technical-writer', purpose: 'Writes user help pages for every module.' };
    expect(validateNewAgent(ok, AGENTS.map((a) => a.id))).toEqual({});
    const req = buildCreateAgentRequest({ ...ok, skills: ['documentation-standards'] });
    expect(req).toContain('"technical-writer"');
    expect(req).toContain('aerotrack-domain-primer');
    expect(req).toContain('documentation-standards');
  });

  it('builds repository links for files and folders', () => {
    expect(repoFileUrl('docs/07-kpis.md')).toBe('https://github.com/elifbguneyli/AeroTrack/blob/main/docs/07-kpis.md');
    expect(repoFileUrl('knowledge/qa-tester/')).toBe('https://github.com/elifbguneyli/AeroTrack/tree/main/knowledge/qa-tester/');
  });
});

describe('WebGPU detection', () => {
  it('reports unsupported when navigator.gpu is missing', async () => {
    expect((await detectWebGpu({} as Navigator)).supported).toBe(false);
  });

  it('reports supported with adapter limits', async () => {
    const nav = { gpu: { requestAdapter: async () => ({ limits: { maxBufferSize: 1024 } }) } } as unknown as Navigator;
    expect(await detectWebGpu(nav)).toMatchObject({ supported: true, maxBufferBytes: 1024 });
  });

  it('reports unsupported when no adapter is returned or the request throws', async () => {
    const none = { gpu: { requestAdapter: async () => null } } as unknown as Navigator;
    const fail = { gpu: { requestAdapter: async () => { throw new Error('x'); } } } as unknown as Navigator;
    expect((await detectWebGpu(none)).supported).toBe(false);
    expect((await detectWebGpu(fail)).supported).toBe(false);
  });
});

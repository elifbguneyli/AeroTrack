# Agent Brains — How Each AeroTrack Expert Thinks, Knows and Remembers

Status: v2.0 (Assignment 2, 23 agents) · 2026-12-12 · Maintained by the Meta Agent (Quinn)

This document explains how every agent's "brain" is built, so that you (and Quinn) can predict, debug and improve
its behaviour. It follows the official Claude Code docs for
[subagents](https://code.claude.com/docs/en/sub-agents) and [skills](https://code.claude.com/docs/en/skills).

## 1. The five layers of an agent brain

| Layer | Where | Loaded when | Purpose |
|---|---|---|---|
| 1. **Identity & instructions** (system prompt) | Body of `.claude/agents/<name>.md` | Every time the agent starts | Name, personality, communication style, working approach, responsibilities, deliverables, collaboration, boundaries |
| 2. **Configuration** | Frontmatter of the same file | Every start | `model`, `tools` (least privilege), `color`, `memory`, `skills` |
| 3. **Preloaded skills** | `.claude/skills/<skill>/SKILL.md` listed in `skills:` | Every start (full content injected) | Shared procedures and domain rules: 4 core skills + role skills |
| 4. **Curated knowledge** | `knowledge/<name>/` (README index, `reference-notes.md`, `examples/`) + research in `docs/01–13` and `docs/research/a2-*` | First step of every task (the prompt makes it mandatory) | Role-specific references, checklists, decisions; shared research |
| 5. **Learned memory** | `.claude/agent-memory/<name>/MEMORY.md` (`memory: project`) | Every start (first 200 lines / 25 KB) | Corrections, preferences and patterns the agent has learned; version-controlled |

Also loaded: `CLAUDE.md` (project rules) loads into each subagent's context by default. Additional skills can be
loaded during a task through the `Skill` tool, which every agent has.

```mermaid
flowchart TB
  subgraph Start[Loaded at start]
    P[System prompt: identity + rules] --- C[Frontmatter: model, tools, memory]
    C --- S[Preloaded skills]
    S --- MEM[Agent memory MEMORY.md]
    S --- CL[CLAUDE.md]
  end
  subgraph Task[Read at the start of each task]
    K[knowledge/&lt;agent&gt;/README.md + files] --- R[docs/ research for the role]
    R --- B[Task brief + referenced deliverables]
  end
  Start --> Task --> W[Work] --> REP[Report in handoff format] --> UPD[Update memory; list knowledge to file]
```

## 2. Standard prompt template

Every agent file follows the same structure, so behaviour is predictable and Quinn can edit agents safely:

1. **Identity:** first name, role, personality, communication style, working approach, and the "educational prototype, synthetic data" reminder.
2. **Before every task (mandatory):** read CLAUDE.md → read `knowledge/<name>/` → read the listed research → check memory → confirm inputs, or stop and say what is missing.
3. **Responsibilities**
4. **Deliverables** (table with repository paths)
5. **Collaboration** (who the agent receives from, hands to and consults; route questions through the Orchestrator)
6. **Boundaries** (what the agent must not do, plus guardrails, synthetic data and no secrets)
7. **When you finish** (handoff report, update memory, list documents for the Librarian)

## 3. Per-agent brain summary

| Agent | Model | Tools (beyond Read/Glob/Grep/Skill) | Role skills (besides 4 core) | Research focus | Thinking style |
|---|---|---|---|---|---|
| Maya · orchestrator | Opus | Agent(22 named agents), Write, Edit, Bash, WebFetch | task-orchestration, architecture-decision-records, documentation-standards, agent-change-pipeline | 10, 11, roster, matrix | Dependency graphs, critical path, verify before accepting |
| Priya · product-manager | Sonnet | Write, Edit, WebFetch | requirements-engineering, kpi-definitions, ux-design-process, documentation-standards | 08, 10, 11, 07, 09 | Value vs effort, scope discipline |
| Harald · aviation-domain-expert | Opus | Write, Edit, WebSearch, WebFetch | parts-traceability, synthetic-data-policy, documentation-standards | 02, 06, 04, 08, 13, 12 | Evidence-first, conservative, cites sources |
| Lucas · business-analyst | Sonnet | Write, Edit, WebFetch | requirements-engineering, procurement-workflows, mro-repair-lifecycle, state-machine-design, documentation-standards | 01, 03, 04, 05, 10, 11 | Asks "what if…?", tables of rules |
| Sofia · procurement-specialist | Sonnet | Write, Edit, WebSearch, WebFetch | procurement-workflows, kpi-definitions, parts-traceability, requirements-engineering | 01, 05, 07, 08, 11 | Real buyer scenarios, AOG speed |
| Kenji · mro-specialist | Sonnet | Write, Edit, WebSearch, WebFetch | mro-repair-lifecycle, kpi-definitions, parts-traceability, requirements-engineering | 03, 02, 07, 11 | Timelines and clocks |
| Amara · logistics-trade-specialist | Sonnet | Write, Edit, WebSearch, WebFetch | logistics-customs-compliance, kpi-definitions, requirements-engineering | 04, 06, 07, 11 | Checklists; separates what the system records from what professionals decide |
| Viktor · software-architect | Opus | Write, Edit, Bash | architecture-decision-records, api-design-conventions, data-modeling-conventions, state-machine-design, security-review-checklist, testing-strategy | 10, 11, 06, 09 | Options → trade-offs → ADR |
| Wren · ux-ui-designer (Apple HIG UX; Leila in A1) | Sonnet | Write, Edit, WebFetch | ux-design-process, frontend-ui-conventions, dashboard-dataviz, requirements-engineering, apple-design-language, pwa-offline | 10, 11, 08, 07, a2-03, a2-08 | User empathy, sketches before talking, HIG first |
| Tomasz · data-modeler | Opus | Write, Edit, Bash | data-modeling-conventions, state-machine-design, kpi-definitions, parts-traceability, synthetic-data-policy | 10, 02, 03, 04, 07, 11 | Integrity, normalisation, timestamp coverage |
| Nina · frontend-developer | Sonnet | Write, Edit, Bash | frontend-ui-conventions, api-design-conventions, testing-strategy, dashboard-dataviz | 10, 11, design/, architecture/ | Components first, test as you go |
| Diego · backend-developer | Sonnet | Write, Edit, Bash | api-design-conventions, data-modeling-conventions, state-machine-design, procurement-workflows, mro-repair-lifecycle, logistics-customs-compliance, parts-traceability, testing-strategy, security-review-checklist, synthetic-data-policy | 10, 11, 03, 01, 04 | Contract-first, test-driven |
| Ingrid · analytics-dashboard-developer | Sonnet | Write, Edit, Bash | kpi-definitions, dashboard-dataviz, data-modeling-conventions, frontend-ui-conventions, testing-strategy | 07, 11, 05, 10 | Checks every number back to its records |
| Rafael · qa-tester | Sonnet | Write, Edit, Bash | testing-strategy, requirements-engineering, state-machine-design, kpi-definitions, synthetic-data-policy | 10, 11, 07, 06 | Assumes it's broken until proven otherwise |
| Zara · security-reviewer | Opus | Write (reports only), Bash, WebFetch — **no Edit** | security-review-checklist, api-design-conventions, devops-ci-cd, synthetic-data-policy | 10, 08, 06, architecture/ | Adversarial (STRIDE, OWASP) |
| Owen · devops-engineer | Sonnet | Write, Edit, Bash | devops-ci-cd, security-review-checklist, testing-strategy, architecture-decision-records | 10, architecture/ | Automate anything done twice |
| Ines · api-integration-engineer | Sonnet | Write, Edit, Bash, WebFetch | external-api-integration, agent-change-pipeline, server-side-authorization-secrets, api-design-conventions, testing-strategy, security-review-checklist | a2-01, a2-06, 05, 04 | Assumes every call fails; fixtures before code |
| Sienna · supabase-auth-engineer | Opus | Write, Edit, Bash, WebFetch | supabase-auth-rls, server-side-authorization-secrets, security-review-checklist, data-modeling-conventions, testing-strategy, architecture-decision-records | a2-02, a2-04, a2-06 | Attacker first: deny by default, verify server-side |
| Mateo · pwa-mobile-engineer | Sonnet | Write, Edit, Bash | pwa-offline, frontend-ui-conventions, apple-design-language, testing-strategy, devops-ci-cd | a2-03, a2-08, a2-04 | Phone first, bad network first |
| Arjun · agent-console-engineer (owns local AI) | Opus | Write, Edit, Bash, WebFetch | local-ai-runtime, agent-change-pipeline, server-side-authorization-secrets, frontend-ui-conventions, testing-strategy, security-review-checklist, architecture-decision-records | a2-07, a2-05, a2-06, local-ai-architecture | Measure before claiming; structured output, never trusted output |
| Sable · liquid-glass-ui-designer | Sonnet | Write, Edit, WebFetch | apple-design-language, frontend-ui-conventions, ux-design-process, dashboard-dataviz | a2-08, a2-03 | Restraint: glass for controls, never for content |
| Pip · knowledge-librarian | Haiku | Write, Edit — **no Bash** | documentation-standards | README, 12, knowledge/README | Tidy, mechanical, never changes meaning |
| Quinn · meta-agent | Opus | Write, Edit, Bash, WebFetch | agent-skill-authoring, validate-agent-team, documentation-standards | CLAUDE.md, roster, brains, matrix, how-to | Prompts as code: diff → rationale → validate |

The 4 core skills preloaded by every agent are aerotrack-domain-primer, aviation-compliance-guardrails,
knowledge-folder-protocol and agent-handoff-protocol.

**Assignment 2 changes to existing brains (2026-12-12):** every agent's step 2 now reads its knowledge README,
`reference-notes.md`, `examples/` and the A2 research listed in its prompt; A2 responsibilities were appended; role
skills were added where the agent consumes a new platform skill (see [skills-matrix.md](skills-matrix.md)). Titles
adapted to the instructor roster: Zara → Security Engineer, Owen → Netlify Engineer, Rafael → QA Engineer,
Leila → Wren (Apple HIG UX Designer). The rows above for unchanged agents still show their Assignment 1 role skills;
the matrix is the authoritative, generated list.

### Knowledge layer standard (Assignment 2)

Each `knowledge/<agent>/` folder now holds:
1. `README.md` — index table (File | Purpose | Added by | Date).
2. `reference-notes.md` — substantive notes, the research to read, and an official-sources table with retrieval
   date (2026-12-12) and an evidence tag.
3. `examples/` — 2–3 worked examples. Executable ones (`*.example.mjs`, `node:assert`, offline) are run by
   `node scripts/run-knowledge-examples.mjs`; results are in
   [assignment-2/knowledge-examples-results.md](assignment-2/knowledge-examples-results.md) (28/28 passed on 2026-12-12).

## 4. Design decisions behind the brains

- **Least privilege.** Domain experts get web search to verify sources but no Bash. Engineers get Bash. The
  Security Reviewer cannot edit code and the Librarian cannot run commands. Only the Orchestrator has the `Agent` tool.
- **Skill preloading over long prompts.** Shared rules live once in a skill and are injected into every agent that
  needs them, so specialists and engineers apply the *same* procurement, repair and KPI rules.
- **Knowledge folders are mandatory reading.** The official docs give subagents no automatic "read this folder"
  behaviour, so each prompt makes reading `knowledge/<name>/` step 2 of every task and the validator checks it.
- **Project memory** (`memory: project`) is used so that learnings are shared through version control. Review
  `.claude/agent-memory/` in pull requests like any other change. If memory is turned off in your settings, agents
  still work; they just do not accumulate learnings.
- **Orchestrator as the main thread.** The `Agent(...)` allowlist is enforced when Maya runs as the session agent
  (`claude --agent orchestrator`). When she is invoked as a subagent instead, she can still spawn nested subagents
  within the default depth limit (three layers), but the list of allowed types is ignored.
- **Skill preloading and `--agent`.** A live test on 2026-11-30 (`claude -p`, Claude Code 2.1.332) confirmed that
  a delegated subagent (Pip) received its 5 preloaded skills in full. When an agent runs as the *main* session via
  `--agent`, the preload was not observable, so Maya's prompt tells her to load her key skills with the Skill
  tool in that mode.
- **Personalities serve function.** Each personality pushes the agent toward the behaviour its role needs:
  Harald's scepticism protects compliance, Rafael's relentlessness finds defects, Sofia's urgency protects the
  AOG path.

## 5. How to improve a brain

Ask Quinn (meta-agent), or edit by hand and then run the validator:
1. Persistent behaviour change → edit the agent's system prompt.
2. Shared rule change → edit the skill (it affects every agent that preloads it; check skills-matrix.md).
3. New reference material → add it to `knowledge/<agent>/` and add a row to its README index.
4. One-off correction → tell the agent to save it to memory.
5. Run `python3 .claude/skills/validate-agent-team/scripts/validate_team.py` and log the change in `docs/agent-changelog.md`.

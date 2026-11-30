---
name: agent-skill-authoring
description: "How to create and improve Claude Code project subagents (.claude/agents/*.md) and skills (.claude/skills/<name>/SKILL.md) for the AeroTrack team, following the official docs, team template and least-privilege rules. Use when adding, changing or reviewing agents or skills."
---
# Agent & skill authoring (per code.claude.com/docs/en/sub-agents and /skills)

## Subagent file `.claude/agents/<name>.md`
- Frontmatter must start on line 1. Required: `name` (lowercase-hyphen, no `:`), `description` (when to delegate).
- Team defaults: `tools` (least privilege; include `Skill` so it can load more skills), `model` (opus | sonnet |
  haiku with justification), `color`, `memory: project`, `skills` (preloaded, full content injected — keep ≤ ~10;
  always include the 4 core skills: aerotrack-domain-primer, aviation-compliance-guardrails,
  knowledge-folder-protocol, agent-handoff-protocol).
- Unknown frontmatter fields are silently ignored — spell them exactly (camelCase: maxTurns, disallowedTools).
- Body sections (team template): Identity (first name, personality, communication style, working approach),
  Before every task, Responsibilities, Deliverables, Collaboration, Boundaries, When you finish.
- Must instruct reading `knowledge/<name>/` and relevant docs before tasks.
- Orchestrator's `tools` contains `Agent(<allowlist>)`; add every new agent there.
  (The allowlist is enforced when it runs via `claude --agent orchestrator`.)

## Skill `.claude/skills/<name>/SKILL.md`
- Directory name = command name (lowercase-hyphen). Frontmatter: `name`, `description` (key use case first;
  ≤ 1,536 chars with when_to_use). Optional: `disable-model-invocation`, `user-invocable`, `allowed-tools`,
  `context: fork` + `agent`.
- Keep the body concise (< 500 lines; ours ~20–60); move long reference into sibling files.
- Skills with side effects: `disable-model-invocation: true`. Skills preloaded into agents must NOT set it.

## Checklist for every change
1. Create/update the file(s). 2. Create `knowledge/<name>/README.md` for new agents.
3. Update docs/expert-roster.md, docs/skills-matrix.md, docs/agent-brains.md, CLAUDE.md team table.
4. Append to docs/agent-changelog.md. 5. Run `/validate-agent-team` and fix every error.
6. Never add secrets or real data; Zara reviews any tool-permission expansion.

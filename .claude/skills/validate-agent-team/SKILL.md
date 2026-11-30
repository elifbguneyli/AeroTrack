---
name: validate-agent-team
description: "Validate the AeroTrack agent team configuration: agent frontmatter, model values, preloaded skill references, orchestrator allowlist, knowledge folders, required docs and secret patterns. Use after creating or changing any agent, skill or knowledge folder."
---
# Validate the agent team

Run from the repository root:

```bash
python3 .claude/skills/validate-agent-team/scripts/validate_team.py
```

The script checks:
1. Every `.claude/agents/*.md` has parseable YAML frontmatter on line 1 with `name`, `description`, a `model` of
   opus/sonnet/haiku, and a name matching the file name.
2. Every skill listed under `skills:` exists at `.claude/skills/<skill>/SKILL.md` and is model-invocable.
3. Every skill has frontmatter with a `description`; reports skills used by no agent.
4. `knowledge/<agent>/README.md` exists for every agent and the agent prompt references it.
5. The orchestrator's `Agent(...)` allowlist lists every other agent and only existing ones.
6. Required docs exist (CLAUDE.md, docs/expert-roster.md, docs/agent-brains.md, docs/skills-matrix.md,
   docs/how-to-talk-to-your-experts.md).
7. No obvious secrets (API-key/token/private-key patterns) in agent, skill, knowledge or docs files.

Exit code 0 = all checks passed. Fix every ERROR; review WARNINGs. Optionally also run
`claude plugin validate .claude/agents` to check frontmatter parsing with Claude Code itself.

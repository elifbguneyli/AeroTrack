# Knowledge folder — Maya (Orchestrator / Delivery Lead)

Agent file: [`.claude/agents/orchestrator.md`](../../.claude/agents/orchestrator.md)

This folder is Maya's curated, version-controlled knowledge. Maya reads this README, `reference-notes.md`, the
worked examples in `examples/` and every document listed below **before every task**.

## What belongs here
- Role-specific reference notes, checklists and templates that are too detailed for the agent prompt or a skill.
- Summaries of official sources with URL and retrieval date, and worked examples (executable where feasible).
- Decisions and conventions that affect this role (or links to them in `docs/decisions/`).
- Lessons learned that should be shared with the team (personal, ephemeral learnings go to agent memory in
  `.claude/agent-memory/orchestrator/` instead).

## What does NOT belong here
- Credentials, API keys, tokens, real hostnames, or any confidential company/customer data.
- Real certificates (8130-3, EASA Form 1) or real part/serial numbers — synthetic data only.
- Copies of whole research files: link to `docs/` instead of duplicating.
- Final deliverables: those live in `docs/` (see the agent's Deliverables table); link them here if useful.
- Anything non-public: this folder is bundled into the public site's AI Experts retrieval.

## Always-relevant research (read before tasks)
- `docs/assignment-2-roadmap.md`
- `docs/research/README.md`

## Index of documents in this folder
| File | Purpose | Added by | Date |
|---|---|---|---|
| README.md | This index | Meta Agent (Quinn) | 2026-11-30 |
| reference-notes.md | Assignment 2 reference notes, official sources and retrieval dates | Maya (A2 preparation) | 2026-12-12 |
| examples/01-phase-waves.example.mjs | Executable: Worked example 1 (Maya): compute parallel waves from the Assignment 2 roadmap dependency graph (docs/assignment-2-roadmap.md §1). | Maya (A2 preparation) | 2026-12-12 |
| examples/02-brief-example.md | Worked example 2 (Maya): a self-contained brief (agent-handoff-protocol) | Maya (A2 preparation) | 2026-12-12 |

*Add one row per document. Keep file names lowercase-kebab-case; executable examples end in `.example.mjs`.*

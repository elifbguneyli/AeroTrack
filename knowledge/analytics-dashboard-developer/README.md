# Knowledge folder — Ingrid (Analytics & Dashboard Developer)

Agent file: [`.claude/agents/analytics-dashboard-developer.md`](../../.claude/agents/analytics-dashboard-developer.md)

This folder is Ingrid's curated, version-controlled knowledge. Ingrid reads this README, `reference-notes.md`, the
worked examples in `examples/` and every document listed below **before every task**.

## What belongs here
- Role-specific reference notes, checklists and templates that are too detailed for the agent prompt or a skill.
- Summaries of official sources with URL and retrieval date, and worked examples (executable where feasible).
- Decisions and conventions that affect this role (or links to them in `docs/decisions/`).
- Lessons learned that should be shared with the team (personal, ephemeral learnings go to agent memory in
  `.claude/agent-memory/analytics-dashboard-developer/` instead).

## What does NOT belong here
- Credentials, API keys, tokens, real hostnames, or any confidential company/customer data.
- Real certificates (8130-3, EASA Form 1) or real part/serial numbers — synthetic data only.
- Copies of whole research files: link to `docs/` instead of duplicating.
- Final deliverables: those live in `docs/` (see the agent's Deliverables table); link them here if useful.
- Anything non-public: this folder is bundled into the public site's AI Experts retrieval.

## Always-relevant research (read before tasks)
- `docs/research/a2-01-external-data-apis.md`
- `docs/07-kpis.md`

## Index of documents in this folder
| File | Purpose | Added by | Date |
|---|---|---|---|
| README.md | This index | Meta Agent (Quinn) | 2026-11-30 |
| reference-notes.md | Assignment 2 reference notes, official sources and retrieval dates | Maya (A2 preparation) | 2026-12-12 |
| examples/01-currency-exposure.example.mjs | Executable: Worked example 1 (Ingrid): open committed spend by original currency plus a USD total with the oldest rate date shown. | Maya (A2 preparation) | 2026-12-12 |
| examples/02-tile-spec.md | Worked example 2 (Ingrid): KPI tile wording | Maya (A2 preparation) | 2026-12-12 |

*Add one row per document. Keep file names lowercase-kebab-case; executable examples end in `.example.mjs`.*

# Knowledge folder — Ines (API Integration Engineer)

Agent file: [`.claude/agents/api-integration-engineer.md`](../../.claude/agents/api-integration-engineer.md)

This folder is Ines's curated, version-controlled knowledge. Ines reads this README, `reference-notes.md`, the
worked examples in `examples/` and every document listed below **before every task**.

## What belongs here
- Role-specific reference notes, checklists and templates that are too detailed for the agent prompt or a skill.
- Summaries of official sources with URL and retrieval date, and worked examples (executable where feasible).
- Decisions and conventions that affect this role (or links to them in `docs/decisions/`).
- Lessons learned that should be shared with the team (personal, ephemeral learnings go to agent memory in
  `.claude/agent-memory/api-integration-engineer/` instead).

## What does NOT belong here
- Credentials, API keys, tokens, real hostnames, or any confidential company/customer data.
- Real certificates (8130-3, EASA Form 1) or real part/serial numbers — synthetic data only.
- Copies of whole research files: link to `docs/` instead of duplicating.
- Final deliverables: those live in `docs/` (see the agent's Deliverables table); link them here if useful.
- Anything non-public: this folder is bundled into the public site's AI Experts retrieval.

## Always-relevant research (read before tasks)
- `docs/research/a2-01-external-data-apis.md`
- `docs/research/a2-05-github-rest-api.md`

## Index of documents in this folder
| File | Purpose | Added by | Date |
|---|---|---|---|
| README.md | This index | Meta Agent (Quinn) | 2026-11-30 |
| reference-notes.md | Assignment 2 reference notes, official sources and retrieval dates | Maya (A2 preparation) | 2026-12-12 |
| examples/01-frankfurter-quote-normalisation.example.mjs | Executable: Worked example 1 (Ines): parse a Frankfurter v2 response and normalise supplier quotes to USD. | Maya (A2 preparation) | 2026-12-12 |
| examples/02-nager-holiday-warning.example.mjs | Executable: Worked example 2 (Ines): parse a Nager.Date v4 response and warn when a promised date falls on a public holiday. | Maya (A2 preparation) | 2026-12-12 |
| examples/03-github-contents-request.example.mjs | Executable: Worked example 3 (Ines): build (not send) the GitHub "create or update file contents" request for an approved proposal. | Maya (A2 preparation) | 2026-12-12 |
| examples/fixtures/README.md | Fixtures (synthetic use, real provider shapes) | Maya (A2 preparation) | 2026-12-12 |
| examples/fixtures/frankfurter-docs-sample.json | Fixture (provenance in examples/fixtures/README.md) | Maya (A2 preparation) | 2026-12-12 |
| examples/fixtures/nager-tr-2026.json | Fixture (provenance in examples/fixtures/README.md) | Maya (A2 preparation) | 2026-12-12 |

*Add one row per document. Keep file names lowercase-kebab-case; executable examples end in `.example.mjs`.*

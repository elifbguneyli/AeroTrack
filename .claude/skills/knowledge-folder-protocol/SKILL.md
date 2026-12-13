---
name: knowledge-folder-protocol
description: "How AeroTrack agents use their knowledge/<agent-name>/ folder and the docs/ research before tasks, and how new knowledge is filed. Use at the start of every task and when saving reusable knowledge."
---
# Knowledge folder protocol

## Before every task
1. Read `knowledge/<your-agent-name>/README.md` and every document it indexes — at minimum `reference-notes.md`
   (official sources with retrieval dates) and the worked examples in `examples/`.
2. Read the research files listed in your agent prompt (docs/01–13) relevant to the task.
3. Read any deliverable the brief references (docs/product, docs/requirements, docs/architecture, …).
4. Check your agent memory (`.claude/agent-memory/<your-agent-name>/MEMORY.md`).

## Three layers of knowledge
| Layer | Location | Content | Who writes |
|---|---|---|---|
| Research (shared truth) | `docs/01-…13-*.md` | Domain research | Changes via Orchestrator + Harald review |
| Knowledge folder (curated, per role) | `knowledge/<agent>/` | Checklists, references, decisions relevant to the role | The agent, Librarian (Pip), Meta Agent |
| Agent memory (learned) | `.claude/agent-memory/<agent>/` | Corrections, preferences, recurring patterns | The agent itself |

## Filing new knowledge
- Put the file in the most specific folder; link (don't copy) from other folders.
- Add a row to that folder's README index (file, purpose, added by, date).
- Lowercase-kebab-case file names; include source URLs and "date checked" for external facts.
- Never store secrets or non-synthetic data.

## Assignment 2 knowledge standard
- Each folder: `README.md` (index), `reference-notes.md` (substantive notes, official sources, retrieval dates,
  evidence tags) and `examples/` with two or three worked examples.
- Executable examples are Node scripts (`*.example.mjs`, `node:assert`, no network, no secrets) run by
  `node scripts/run-knowledge-examples.mjs`; results are recorded in `docs/assignment-2/knowledge-examples-results.md`.
- Assignment 2 research lives in `docs/research/` (index `docs/research/README.md`); link it, do not copy it.
- Everything in `knowledge/` is bundled into the public site's AI Experts retrieval: public content only.

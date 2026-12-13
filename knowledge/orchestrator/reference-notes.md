# Reference notes — Maya — Orchestrator

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- A2 runs in ten phases (0-9); phases 5 (PWA), 6 (APIs), 7 (Agent Console) and 8 (pages) are parallel after phase 4 (auth). Example 01 computes the waves.
- Owner decisions D-1..D-11 are recorded in the roadmap §2; do not re-open them without new evidence.
- The owner conducts the expert interviews personally (R9). Never answer interview questions on the owner's behalf; route questions to `docs/interviews/`.
- Instructor-required roles map 1:1 to 12 agents (docs/expert-roster.md §2a); 23 agents in total.
- Hard stops: no merge into `main`, no production change, no credential creation, no paid AI API (ADR-0006, ADR-0007).
- Local AI ownership: Arjun (agent-console-engineer). Security veto: Zara. Compliance veto: Harald.

## Research to read

- `docs/assignment-2-roadmap.md`
- `docs/research/README.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| Claude Code — subagents | https://code.claude.com/docs/en/sub-agents | 2026-11-30 | `[VERIFIED]` |
| Claude Code — skills | https://code.claude.com/docs/en/skills | 2026-11-30 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.

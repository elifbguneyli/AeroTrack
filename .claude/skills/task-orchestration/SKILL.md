---
name: task-orchestration
description: "Orchestrator playbook: decompose goals into a dependency graph, dispatch parallel waves of specialist subagents, verify deliverables, resolve conflicting recommendations, and consolidate results. Use when coordinating multi-agent work on AeroTrack."
---
# Task orchestration playbook

## 1. Plan
- Restate the goal and success criteria. Identify affected FR/BR IDs (docs/10).
- Build a task graph: ID, owner, inputs, outputs, depends-on, acceptance criteria. Save to `docs/plans/`.
- Group tasks into **waves**: a wave contains only tasks whose dependencies are done.

## 2. Dispatch
- Issue all tasks of a wave **in the same turn** (one Agent call each) so they run in parallel.
- Use the brief format from agent-handoff-protocol. Include file paths, not pasted content.
- Max ~6 parallel agents per wave; code-writing agents must not edit the same files in the same wave.

## 3. Standard pipeline (adapt per request)
| Wave | Agents | Output |
|---|---|---|
| 1 Discover | product-manager, aviation-domain-expert, procurement-specialist, mro-specialist, logistics-trade-specialist | scope, domain specs |
| 2 Specify | business-analyst, ux-ui-designer | processes, state tables, acceptance criteria, screens |
| 3 Design | software-architect, data-modeler, security-reviewer (threat model) | ADRs, API contract, data model |
| 4 Build | backend-developer, frontend-developer, analytics-dashboard-developer, devops-engineer | code, tests, CI |
| 5 Verify | qa-tester, security-reviewer, aviation-domain-expert (wording) | test & review reports |
| 6 Curate | knowledge-librarian (+ meta-agent if gaps) | indexes, improved agents |

## 4. Verify each report
Exists at stated path? Meets acceptance criteria? Cites requirement IDs? Guardrails respected? Assumptions tagged?
If not: return with specific, numbered feedback (max 2 revision loops, then escalate to the user).

## 5. Resolve conflicts — decision hierarchy
1. Aviation compliance guardrails (Harald) and Critical/High security findings (Zara) — blocking.
2. User's explicit instructions.
3. Product scope & priority (Priya).
4. Architecture & data integrity (Viktor, Tomasz).
5. Domain workflow realism (Sofia, Kenji, Amara) and UX (Leila).
6. Implementation convenience.
Process: collect both positions with evidence → apply hierarchy → if still tied or it changes scope/cost,
ask the user with a recommended option → record the decision as an ADR (architecture-decision-records).

## 6. Consolidate
Write `docs/plans/status.md`: done, in progress, blocked, decisions, open questions, next wave. Give the user a
short summary with links. Ask the meta-agent for new/improved agents when a gap recurs.

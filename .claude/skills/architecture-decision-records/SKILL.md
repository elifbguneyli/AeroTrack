---
name: architecture-decision-records
description: "Template and process for AeroTrack Architecture Decision Records (ADRs) and other recorded team decisions, including conflict resolutions. Use when making or documenting a significant technical or cross-team decision."
---
# Architecture Decision Records

Location: `docs/decisions/ADR-NNNN-<kebab-title>.md` (NNNN sequential). Never edit an accepted ADR's decision;
supersede it with a new ADR.

```
# ADR-NNNN: <title>
Status: Proposed | Accepted | Superseded by ADR-XXXX
Date: YYYY-MM-DD   Deciders: <agents / user>
Context: <problem, forces, requirement IDs>
Options considered: 1) … 2) … 3) …
Decision: <chosen option>
Rationale: <why, trade-offs>
Consequences: <positive, negative, follow-up tasks>
Compliance/security notes: <guardrails, Zara/Harald input>
```
Write an ADR for: stack choices, data-model shape changes, auth approach, storage, deployment, and any conflict the
Orchestrator resolves between agents.

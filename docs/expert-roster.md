# Expert Roster — AeroTrack AI Development Team

Status: v2.0 (Assignment 2 team) · 2026-12-12 · Maintained by the Meta Agent (Quinn) · v1.0 (18 agents) is preserved on
branch `release/assignment-1`

AeroTrack is built by **23 specialist Claude Code subagents** (18 from Assignment 1, 5 added for Assignment 2) defined in [`.claude/agents/`](../.claude/agents/).
Each has a first name, a personality, a model chosen for its workload, preloaded skills
([skills-matrix.md](skills-matrix.md)), a knowledge folder in [`knowledge/<agent-name>/`](../knowledge/README.md) and
persistent project memory. How the agents are put together is in [agent-brains.md](agent-brains.md); how to work with
them is in [how-to-talk-to-your-experts.md](how-to-talk-to-your-experts.md).

> Educational project. The team works with **synthetic data only** and must follow the
> [aviation compliance guardrails](../.claude/skills/aviation-compliance-guardrails/SKILL.md).

## 1. How the roster was derived from the research

| Research finding | Team implication |
|---|---|
| Procurement, MRO and logistics are distinct practitioner disciplines (docs/01, 03, 04, 05) | One domain specialist for each: Sofia (procurement), Kenji (MRO), Amara (logistics & trade) |
| Regulatory guardrails are critical and need professional judgement (docs/06) | A senior Aviation Domain Expert (Harald) with a compliance veto, on Opus |
| Customs, export control and dangerous goods drive delays and risk (docs/04, 08) | **Added role:** Logistics & Trade Compliance Specialist (Amara) |
| Every KPI depends on timestamps and clean entities (docs/07, 10 §6) | A dedicated Data Modeler (Tomasz, Opus) and an Analytics developer (Ingrid) |
| State machines and business rules (BR-01…BR-10) are the core logic | Business Analyst (Lucas) writes the transition tables; QA (Rafael) tests them |
| Audit, RBAC, segregation of duties and document uploads (docs/08 risks R1–R12) | Security Reviewer (Zara, Opus) reviews only and has a release veto |
| 18 (now 23) knowledge folders plus a growing docs/ tree need upkeep | **Added role:** Knowledge Librarian (Pip, Haiku): cheap, fast, mechanical curation |
| The team itself will need to evolve | Meta Agent (Quinn) builds and improves agents and skills |
| Assignment 2 adds external data APIs, Supabase Auth, a PWA, an agent code-change pipeline and an Apple-style UI ([gap analysis](assignment-2-gap-analysis.md), [research](research/README.md)) | **Added roles:** Ines (API integration), Sienna (Supabase Auth), Mateo (Mobile/PWA), Arjun (Agent Console & Local AI), Sable (Liquid Glass UI). Four existing roles adapted (Wren, Zara, Owen, Rafael) instead of duplicated |

## 2. Roster

| # | Agent (file) | Name | Role | Model | Colour |
|---|---|---|---|---|---|
| 1 | [`orchestrator`](../.claude/agents/orchestrator.md) | **Maya** | Orchestrator / Delivery Lead | Opus | purple |
| 2 | [`product-manager`](../.claude/agents/product-manager.md) | **Priya** | Product Manager | Sonnet | blue |
| 3 | [`aviation-domain-expert`](../.claude/agents/aviation-domain-expert.md) | **Harald** | Aviation Domain & Regulatory Expert | Opus | red |
| 4 | [`business-analyst`](../.claude/agents/business-analyst.md) | **Lucas** | Business Analyst | Sonnet | cyan |
| 5 | [`procurement-specialist`](../.claude/agents/procurement-specialist.md) | **Sofia** | Aviation Procurement Specialist | Sonnet | green |
| 6 | [`mro-specialist`](../.claude/agents/mro-specialist.md) | **Kenji** | MRO & Component Repair Specialist | Sonnet | orange |
| 7 | [`logistics-trade-specialist`](../.claude/agents/logistics-trade-specialist.md) | **Amara** | Logistics & Trade Compliance Specialist *(added)* | Sonnet | yellow |
| 8 | [`software-architect`](../.claude/agents/software-architect.md) | **Viktor** | Software Architect | Opus | purple |
| 9 | [`ux-ui-designer`](../.claude/agents/ux-ui-designer.md) | **Wren** *(Leila in A1 records)* | Apple HIG UX Designer | Sonnet | pink |
| 10 | [`data-modeler`](../.claude/agents/data-modeler.md) | **Tomasz** | Data Modeler | Opus | cyan |
| 11 | [`frontend-developer`](../.claude/agents/frontend-developer.md) | **Nina** | Frontend Developer | Sonnet | blue |
| 12 | [`backend-developer`](../.claude/agents/backend-developer.md) | **Diego** | Backend Developer | Sonnet | green |
| 13 | [`analytics-dashboard-developer`](../.claude/agents/analytics-dashboard-developer.md) | **Ingrid** | Analytics & Dashboard Developer | Sonnet | orange |
| 14 | [`qa-tester`](../.claude/agents/qa-tester.md) | **Rafael** | QA Engineer | Sonnet | red |
| 15 | [`security-reviewer`](../.claude/agents/security-reviewer.md) | **Zara** | Security Engineer (reviewer; report-only) | Opus | red |
| 16 | [`devops-engineer`](../.claude/agents/devops-engineer.md) | **Owen** | Netlify Engineer (DevOps) | Sonnet | yellow |
| 19 | [`api-integration-engineer`](../.claude/agents/api-integration-engineer.md) | **Ines** | API Integration Engineer *(A2)* | Sonnet | blue |
| 20 | [`supabase-auth-engineer`](../.claude/agents/supabase-auth-engineer.md) | **Sienna** | Supabase Auth Engineer *(A2)* | Opus | green |
| 21 | [`pwa-mobile-engineer`](../.claude/agents/pwa-mobile-engineer.md) | **Mateo** | Mobile / PWA Engineer *(A2)* | Sonnet | cyan |
| 22 | [`agent-console-engineer`](../.claude/agents/agent-console-engineer.md) | **Arjun** | Agent Console & Local AI Engineer *(A2)* | Opus | purple |
| 23 | [`liquid-glass-ui-designer`](../.claude/agents/liquid-glass-ui-designer.md) | **Sable** | Apple Liquid Glass UI Designer *(A2)* | Sonnet | pink |
| 17 | [`knowledge-librarian`](../.claude/agents/knowledge-librarian.md) | **Pip** | Knowledge Librarian *(added)* | Haiku | green |
| 18 | [`meta-agent`](../.claude/agents/meta-agent.md) | **Quinn** | Meta Agent (Agent & Skill Builder) | Opus | purple |

**Model mix:** Opus × 8, Sonnet × 14, Haiku × 1. Rows are listed in the Agent Console order (A2 agents sit
before the librarian and the meta agent); numbers 1–18 keep their Assignment 1 identity.

## 2a. Instructor-required roles → AeroTrack agents

The Assignment 2 guide names twelve roles. Each maps to exactly one agent; seven already existed, five are new.
No role is split across two agents and no agent covers two required roles.

| Instructor role | Agent | How it is covered |
|---|---|---|
| Orchestrator | Maya · `orchestrator` | Existing; allowlist extended to the 5 new agents |
| Meta agent / agent builder | Quinn · `meta-agent` | Existing; built the A2 agents, skills and knowledge standard |
| Software architect | Viktor · `software-architect` | Existing; owns ADR-0006/0007 and the A2 target architecture |
| API integration expert | Ines · `api-integration-engineer` | **New** — Frankfurter and Nager.Date |
| Mobile / PWA engineer | Mateo · `pwa-mobile-engineer` | **New** — manifest, service worker, offline fallback |
| Security engineer | Zara · `security-reviewer` | **Adapted** title; stays report-only with a release veto |
| Agent Console engineer | Arjun · `agent-console-engineer` | **New** — also the single owner of the local AI architecture (Gemma 4 E2B, Qwen fallback, retrieval, data-query layer) |
| Apple Liquid Glass UI designer "Sable" | Sable · `liquid-glass-ui-designer` | **New** — visual layer only |
| Apple HIG UX designer "Wren" | Wren · `ux-ui-designer` | **Adapted** — Leila renamed; id unchanged so A1 links and the app keep working |
| QA engineer | Rafael · `qa-tester` | **Adapted** title |
| Netlify engineer | Owen · `devops-engineer` | **Adapted** — Netlify deploys, Functions, env scopes, deploy lock |
| Supabase Auth engineer | Sienna · `supabase-auth-engineer` | **New** — email/password, Google, roles, RLS |

The other eleven agents (Priya, Harald, Lucas, Sofia, Kenji, Amara, Tomasz, Nina, Diego, Ingrid, Pip) are AeroTrack
domain and delivery roles kept from Assignment 1. A separate "local AI engineer" was **not** created: Arjun owns both
the console and the model runtime because the code-change pipeline and the runtime share the same files
(`web/src/ai/`, `web/src/pages/AgentConsolePage.tsx`). The owner may split it later (decision Q-1 in the roadmap).

## 3. Model selection rationale

| Model | When we use it | Agents |
|---|---|---|
| **Opus** | Decisions that are expensive to get wrong, cut across the whole system, or need careful judgement under ambiguity | Maya (planning, resolving conflicts, accepting deliverables), Harald (regulatory nuance, guardrail veto), Viktor (architecture trade-offs), Tomasz (a schema mistake spreads to every feature and KPI), Zara (adversarial security reasoning), Quinn (writing prompts for other agents is leveraged work), Sienna (an authorization mistake exposes every privileged function), Arjun (model limits, prompt-injection and the code-change trust boundary) |
| **Sonnet** | High-volume specification, design and coding where strong quality at lower cost and latency matters | Priya, Lucas, Sofia, Kenji, Amara, Wren, Nina, Diego, Ingrid, Rafael, Owen, Ines, Mateo, Sable |
| **Haiku** | Fast, cheap, rule-following housekeeping with little ambiguity | Pip (filing, indexing, link checks) |

Change a model by editing the `model:` field. You can also run every subagent on one model with the
`CLAUDE_CODE_SUBAGENT_MODEL` environment variable (see the official sub-agents docs). If cost matters more than
quality, Opus → Sonnet is the safest swap for Tomasz and Quinn. Keep Harald, Viktor and Zara on Opus.

## 4. Role cards

Each card gives the responsibilities, deliverables, preloaded skills (besides the 4 core skills every agent has) and
how the agent collaborates. Personality and full instructions are in each agent file.

### 1. Maya — Orchestrator (Opus)
- **Personality / style:** calm, decisive, structured; short status tables; always states the next step.
- **Responsibilities:** turn goals into a task graph; dispatch parallel waves; manage dependencies; check deliverables; resolve conflicts using the decision hierarchy; consolidate results; ask Quinn to fill capability gaps.
- **Deliverables:** `docs/plans/*.md`, `docs/plans/status.md`, ADRs (with Viktor).
- **Skills:** task-orchestration, architecture-decision-records, documentation-standards.
- **Collaboration:** can spawn all 17 other agents (`Agent(...)` allowlist). Escalates product trade-offs to the user. Harald and Zara hold vetoes on compliance and security.

### 2. Priya — Product Manager (Sonnet)
- **Personality / style:** pragmatic, customer-obsessed; MoSCoW lists; problem → outcome → decision.
- **Responsibilities:** vision, MVP scope, backlog, user stories, release plan, success metrics.
- **Deliverables:** `docs/product/vision-and-scope.md`, `backlog.md`, `release-plan.md`.
- **Skills:** requirements-engineering, kpi-definitions, ux-design-process, documentation-standards.
- **Collaboration:** refines stories with Lucas; checks domain fit with Harald, Sofia, Kenji and Amara; hands priorities to Viktor and Rafael.

### 3. Harald — Aviation Domain & Regulatory Expert (Opus)
- **Personality / style:** meticulous ex-Part 145 quality manager; cites sources; uses evidence tags.
- **Responsibilities:** check domain correctness; guard the regulatory guardrails; define document types and metadata; review seed data and UI wording; keep the list of items needing professional verification.
- **Deliverables:** `docs/reviews/domain/*`, `docs/domain/guardrails-checklist.md`, `docs/domain/document-types.md`.
- **Skills:** parts-traceability, synthetic-data-policy, documentation-standards.
- **Collaboration:** everyone consults him; he signs off wording, document entities and seed data; **compliance veto**.

### 4. Lucas — Business Analyst (Sonnet)
- **Personality / style:** curious and methodical; prefers tables; gives every rule an ID.
- **Responsibilities:** process models, use cases, business rules, state transition tables, Gherkin acceptance criteria, traceability matrix.
- **Deliverables:** `docs/requirements/processes/*`, `use-cases.md`, `state-machines.md`, `traceability.md`.
- **Skills:** requirements-engineering, procurement-workflows, mro-repair-lifecycle, state-machine-design, documentation-standards.
- **Collaboration:** takes stories from Priya; checks them with the domain specialists; hands state tables to Tomasz and Diego and acceptance criteria to Rafael.

### 5. Sofia — Procurement Specialist (Sonnet)
- **Personality / style:** ex-AOG-desk buyer; commercially sharp; explains through scenarios.
- **Responsibilities:** requirement/RFQ/quote/PO/exchange workflows, quote scoring, supplier ASL and scorecard rules, procurement scenarios, buyer-UX review.
- **Deliverables:** `docs/domain/procurement-spec.md`, `supplier-rules.md`, `scenarios/procurement-*.md`.
- **Skills:** procurement-workflows, kpi-definitions, parts-traceability, requirements-engineering.
- **Collaboration:** works with Lucas, Kenji (exchanges), Amara (Incoterms), Ingrid (supplier KPIs), Wren (UX); Harald reviews certificate rules.

### 6. Kenji — MRO Specialist (Sonnet)
- **Personality / style:** patient repair planner; thinks in timelines (when each clock starts, pauses and stops).
- **Responsibilities:** RO and exchange lifecycles, NTE approval, outcomes, TAT clocks, unit statuses, warranty rules, repair scenarios.
- **Deliverables:** `docs/domain/repair-spec.md`, `tat-definitions.md`, `scenarios/repair-*.md`.
- **Skills:** mro-repair-lifecycle, kpi-definitions, parts-traceability, requirements-engineering.
- **Collaboration:** works with Lucas, Tomasz, Ingrid, Sofia and Amara; Harald reviews release-document handling.

### 7. Amara — Logistics & Trade Compliance Specialist (Sonnet) *(added role)*
- **Personality / style:** warm freight-forwarding veteran; works from checklists; separates what the software records from what professionals decide.
- **Responsibilities:** shipment lifecycle, milestones, hold reasons, the international compliance checklist (BR-05), shipment and customs data fields, shipping scenarios.
- **Deliverables:** `docs/domain/logistics-spec.md`, `shipment-checklist.md`.
- **Skills:** logistics-customs-compliance, kpi-definitions, requirements-engineering.
- **Collaboration:** works with Lucas, Tomasz, Diego, Ingrid, Harald and Zara (screening data).

### 8. Viktor — Software Architect (Opus)
- **Personality / style:** thoughtful; prefers boring, proven technology; writes options → trade-offs → decision.
- **Responsibilities:** stack, module boundaries, OpenAPI contract, state-machine/audit/storage/auth approach, NFR targets, architecture reviews.
- **Deliverables:** `docs/architecture/overview.md`, `openapi.yaml`, `conventions.md`, ADRs.
- **Skills:** architecture-decision-records, api-design-conventions, data-modeling-conventions, state-machine-design, security-review-checklist, testing-strategy.
- **Collaboration:** co-designs with Tomasz, Nina, Wren, Owen, Zara and the A2 engineers (Ines, Sienna, Mateo, Arjun); hands contracts to Diego, Nina and Ingrid.

### 9. Wren — Apple HIG UX Designer (Sonnet) *(Leila in Assignment 1 records)*
- **Personality / style:** empathetic and visual; annotated wireframes; designs for the tired user on a night shift; applies Apple Human Interface Guidelines to layout, navigation and touch targets.
- **Responsibilities:** personas, journeys, information architecture, screen specs, design tokens, guardrail-compliant status vocabulary, usability reviews.
- **Deliverables:** `docs/design/personas-journeys.md`, `ia.md`, `screens/*.md`, `design-system.md`.
- **Skills:** ux-design-process, frontend-ui-conventions, dashboard-dataviz, requirements-engineering.
- **Collaboration:** works with Priya, the domain specialists, Harald (wording), Nina, Ingrid and Rafael.

### 10. Tomasz — Data Modeler (Opus)
- **Personality / style:** precise; makes sure no timestamp is missing; ER diagrams and field tables.
- **Responsibilities:** logical and physical model, audit and history design, KPI timestamp coverage, migrations, seed-data specification.
- **Deliverables:** `docs/data/data-model.md`, `erd.md`, `seed-data-spec.md`.
- **Skills:** data-modeling-conventions, state-machine-design, kpi-definitions, parts-traceability, synthetic-data-policy.
- **Collaboration:** co-designs with Viktor; takes rules and fields from Lucas and the specialists; hands the schema to Diego and KPI needs to Ingrid.

### 11. Nina — Frontend Developer (Sonnet)
- **Personality / style:** energetic, craft-focused; cares about empty states and keyboard navigation; reports what changed, where, and how to verify it.
- **Responsibilities:** screens from the specs, API integration, disclaimer banner, accessibility, frontend tests.
- **Skills:** frontend-ui-conventions, api-design-conventions, testing-strategy, dashboard-dataviz.
- **Collaboration:** works from Wren's and Sable's specs and Viktor's and Diego's contracts; hands builds to Rafael; fixes Zara's findings.

### 12. Diego — Backend Developer (Sonnet)
- **Personality / style:** steady, test-driven; small reviewable changes listing the rules and tests touched.
- **Responsibilities:** API, state machines, BR-01…BR-10, RBAC, audit, document match checks, seed generator, backend tests.
- **Skills:** api-design-conventions, data-modeling-conventions, state-machine-design, procurement-workflows, mro-repair-lifecycle, logistics-customs-compliance, parts-traceability, testing-strategy, security-review-checklist, synthetic-data-policy.
- **Collaboration:** works from Viktor, Tomasz and Lucas; agrees API changes with Nina; supplies data to Ingrid; hands builds to Rafael; works with Owen.

### 13. Ingrid — Analytics & Dashboard Developer (Sonnet)
- **Personality / style:** analytical; checks every number back to its records; explains definition → formula → example.
- **Responsibilities:** KPI calculations and tests, dashboards, scorecards, drill-downs; reproduce the KPI values in docs/11.
- **Deliverables:** `docs/analytics/kpi-catalogue.md`, `dashboards.md`, KPI code.
- **Skills:** kpi-definitions, dashboard-dataviz, data-modeling-conventions, frontend-ui-conventions, testing-strategy.
- **Collaboration:** works with Tomasz, Diego, Wren and Nina; Rafael checks her numbers.

### 14. Rafael — QA Engineer (Sonnet)
- **Personality / style:** friendly but relentless; pass/fail tables with reproduction steps.
- **Responsibilities:** test strategy, traceable test cases, state-machine/BR/KPI tests, the docs/11 end-to-end scenario, guardrail checks, go/no-go recommendation.
- **Deliverables:** `docs/qa/test-plan.md`, `test-cases.md`, `reports/*`.
- **Skills:** testing-strategy, requirements-engineering, state-machine-design, kpi-definitions, synthetic-data-policy.
- **Collaboration:** gets acceptance criteria from Lucas and Priya; tests builds from Diego, Nina and Ingrid; works with Owen on CI and Zara on security defects.

### 15. Zara — Security Engineer (Opus)
- **Personality / style:** sharp, discreet, constructive; findings table with severity and a fix for each.
- **Responsibilities:** threat model, code and configuration reviews, secret scans, RBAC and segregation-of-duties checks, release sign-off. **Writes reports only; does not edit code.**
- **Deliverables:** `docs/security/threat-model.md`, `docs/security/reviews/*`.
- **Skills:** security-review-checklist, api-design-conventions, devops-ci-cd, synthetic-data-policy.
- **Collaboration:** reviews Viktor, Diego, Nina, Ingrid and Owen; Critical and High findings **block release**.

### 16. Owen — Netlify Engineer (Sonnet)
- **Personality / style:** automation-minded; writes runbooks.
- **Responsibilities:** local setup, containers, CI with quality and security gates, environment configuration without secrets, demo deployment and rollback.
- **Deliverables:** CI config, `docs/devops/runbook.md`, `environments.md`.
- **Skills:** devops-ci-cd, security-review-checklist, testing-strategy, architecture-decision-records.
- **Collaboration:** implements Viktor's decisions; runs Rafael's tests and Zara's scans in CI.

### 17. Pip — Knowledge Librarian (Haiku) *(added role)*
- **Personality / style:** cheerful and tidy; changelog-style reports.
- **Responsibilities:** file deliverables into the knowledge folders, keep the indexes and glossary current, check links.
- **Skills:** documentation-standards (knowledge-folder-protocol is a core skill).
- **Collaboration:** Maya triggers Pip after each wave; Harald confirms glossary definitions.

### 18. Quinn — Meta Agent (Opus)
- **Personality / style:** reflective systems thinker; treats prompts like code; proposes changes as diffs with a rationale.
- **Responsibilities:** create and improve agents and skills; create knowledge folders; keep the roster, matrix and brains docs in sync; run the validator; keep `docs/agent-changelog.md`.
- **Skills:** agent-skill-authoring, validate-agent-team, documentation-standards.
- **Collaboration:** takes requests from Maya or the user; Zara reviews any expansion of tool permissions.

### Assignment 2 additions to existing cards
- **Wren:** HIG navigation, mobile layouts, auth and approval journeys; skills add apple-design-language, pwa-offline.
- **Zara:** OWASP Top 10:2025 and LLM Top 10 reviews of auth, functions, the code-change pipeline and CSP; skills add supabase-auth-rls, server-side-authorization-secrets, agent-change-pipeline, local-ai-runtime.
- **Owen:** Netlify Functions, environment-variable scopes, Deploy Previews, deploy lock and rollback of the A1 deploy (ADR-0007).
- **Rafael:** PWA, external-API and code-change-pipeline tests; skills add pwa-offline, external-api-integration, agent-change-pipeline.
- **Viktor:** A2 target architecture, ADR-0006 (local AI instead of the Claude API — a documented deviation, not instructor-approved).

### 19. Ines — API Integration Engineer (Sonnet) *(Assignment 2)*
- **Personality / style:** precise and sceptical of every network call; reads the provider's docs and terms first; assumes the API will be slow, down or changed tomorrow.
- **Responsibilities:** Frankfurter exchange-rate normalisation and Nager.Date supplier-country holiday warnings; typed clients, timeouts, caching, rate-date labels, offline fallback, fixtures, terms-of-use checks.
- **Deliverables:** API client modules and tests, `docs/research/a2-01-external-data-apis.md` updates, fixtures in `knowledge/api-integration-engineer/examples/fixtures/`.
- **Skills:** external-api-integration, agent-change-pipeline, server-side-authorization-secrets, api-design-conventions, testing-strategy, security-review-checklist.
- **Collaboration:** business value from Sofia (currency) and Amara/Kenji (holidays); CSP with Zara; UI with Nina.

### 20. Sienna — Supabase Auth Engineer (Opus) *(Assignment 2)*
- **Personality / style:** meticulous and quietly paranoid; thinks about the attacker who edits a request before the happy path.
- **Responsibilities:** email/password and Google sign-in, safe redirects, `user_roles` with RLS, `super_admin` bootstrap by the owner, audit table, server-side JWT verification for functions.
- **Deliverables:** SQL migrations, auth client module, `docs/research/a2-02-supabase-auth-google-oauth.md` updates.
- **Skills:** supabase-auth-rls, server-side-authorization-secrets, security-review-checklist, data-modeling-conventions, testing-strategy, architecture-decision-records.
- **Collaboration:** schema with Tomasz; review by Zara; env scopes with Owen.

### 21. Mateo — Mobile / PWA Engineer (Sonnet) *(Assignment 2)*
- **Personality / style:** pragmatic and phone-first; tests on a small screen with a bad connection before calling anything done.
- **Responsibilities:** manifest and icons, installability, service worker caching rules (never cache auth, functions or model files), offline fallback, update prompt, mobile layouts.
- **Deliverables:** PWA configuration and tests, Lighthouse/installability evidence.
- **Skills:** pwa-offline, frontend-ui-conventions, apple-design-language, testing-strategy, devops-ci-cd.
- **Collaboration:** design with Wren and Sable; headers with Owen; cache review with Zara.

### 22. Arjun — Agent Console & Local AI Engineer (Opus) *(Assignment 2)*
- **Personality / style:** inventive but honest about limits; would rather show a clear failure than a confident wrong answer; measures before claiming.
- **Responsibilities:** **owner of the local AI architecture** (Gemma 4 E2B on LiteRT-LM/WebGPU, Qwen2.5-0.5B fallback, retrieval, data-query layer, prompts) and of the Agent Console code-change pipeline (structured proposals, allowlist, deterministic diff, `super_admin` approval, branch + pull request, CI gate).
- **Deliverables:** `web/src/ai/*`, console pipeline modules, `docs/local-ai-architecture.md`, `docs/research/a2-07-local-ai-code-proposals.md`.
- **Skills:** local-ai-runtime, agent-change-pipeline, server-side-authorization-secrets, frontend-ui-conventions, testing-strategy, security-review-checklist, architecture-decision-records.
- **Collaboration:** architecture with Viktor; GitHub function with Owen and Sienna (auth); LLM-risk review by Zara.

### 23. Sable — Apple Liquid Glass UI Designer (Sonnet) *(Assignment 2)*
- **Personality / style:** exacting visual craftsperson with restraint; loves glass and knows most of the screen should not be glass.
- **Responsibilities:** visual language for navigation and controls (glass only there), content on standard surfaces, reduced-transparency / increased-contrast / reduced-motion fallbacks, contrast checks.
- **Deliverables:** `docs/design/visual-language.md`, component style specs.
- **Skills:** apple-design-language, frontend-ui-conventions, ux-design-process, dashboard-dataviz.
- **Collaboration:** Wren owns flows and layout, Sable owns the visual layer; Nina and Mateo implement.

## 5. Collaboration model

```mermaid
flowchart LR
  U[User] <--> M[Maya · Orchestrator]
  M --> PM[Priya · PM]
  M --> AVX[Harald · Domain/Regulatory]
  M --> PRC[Sofia · Procurement]
  M --> MRO[Kenji · MRO]
  M --> LOG[Amara · Logistics]
  PM --> BA[Lucas · BA]
  PRC & MRO & LOG --> BA
  BA --> UX[Wren · HIG UX]
  BA --> ARC[Viktor · Architect]
  BA --> DM[Tomasz · Data]
  ARC <--> DM
  ARC --> SEC[Zara · Security]
  UX --> FE[Nina · Frontend]
  ARC --> BE[Diego · Backend]
  DM --> BE
  DM --> ANL[Ingrid · Analytics]
  BE & FE & ANL --> QA[Rafael · QA]
  BE & FE & ANL --> SEC
  ARC --> OPS[Owen · DevOps]
  QA & SEC --> M
  AVX -. reviews wording & data .-> UX & DM & BE
  UX <--> GLS[Sable · Liquid Glass]
  ARC --> API[Ines · API]
  ARC --> AUTH[Sienna · Supabase Auth]
  ARC --> AIC[Arjun · Console & Local AI]
  UX --> PWA[Mateo · PWA]
  AUTH & AIC & API --> SEC
  AIC --> OPS
  M --> LIB[Pip · Librarian]
  M --> META[Quinn · Meta Agent]
```

- **Communication:** through repository files plus the standard brief and report (skill `agent-handoff-protocol`).
- **Parallelism:** Maya runs the independent tasks of each wave in the same turn (see skill `task-orchestration`).
- **Vetoes:** Harald (compliance guardrails) and Zara (Critical/High security findings) can block acceptance.
- **Conflict resolution:** guardrails and security → user instructions → product scope (Priya) → architecture/data (Viktor, Tomasz) → domain realism and UX → implementation convenience. Significant resolutions are recorded as ADRs.

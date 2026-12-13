# Skills Matrix

Which reusable skills exist in `.claude/skills/<skill-name>/SKILL.md`, what each one does, and which agents **preload** it
(via the `skills:` frontmatter field, which injects the full skill content when the agent starts). Every agent also has the
`Skill` tool, so it can load any other skill on demand. Generated from the agent frontmatter on 2026-12-12 (Assignment 2:
23 agents, 32 skills); the Meta Agent (Quinn) keeps it in sync and `/validate-agent-team` checks the references.

## Agent abbreviations

| Abbr | Agent | Name | Model |
|---|---|---|---|
| ORC | `orchestrator` | Maya | opus |
| PM | `product-manager` | Priya | sonnet |
| AVX | `aviation-domain-expert` | Harald | opus |
| BA | `business-analyst` | Lucas | sonnet |
| PRC | `procurement-specialist` | Sofia | sonnet |
| MRO | `mro-specialist` | Kenji | sonnet |
| LOG | `logistics-trade-specialist` | Amara | sonnet |
| ARC | `software-architect` | Viktor | opus |
| UX | `ux-ui-designer` | Wren | sonnet |
| DM | `data-modeler` | Tomasz | opus |
| FE | `frontend-developer` | Nina | sonnet |
| BE | `backend-developer` | Diego | sonnet |
| ANL | `analytics-dashboard-developer` | Ingrid | sonnet |
| QA | `qa-tester` | Rafael | sonnet |
| SEC | `security-reviewer` | Zara | opus |
| OPS | `devops-engineer` | Owen | sonnet |
| API | `api-integration-engineer` | Ines | sonnet |
| AUTH | `supabase-auth-engineer` | Sienna | opus |
| PWA | `pwa-mobile-engineer` | Mateo | sonnet |
| AIC | `agent-console-engineer` | Arjun | opus |
| GLS | `liquid-glass-ui-designer` | Sable | sonnet |
| LIB | `knowledge-librarian` | Pip | haiku |
| META | `meta-agent` | Quinn | opus |

## Matrix (● = preloaded)

| Skill | ORC | PM | AVX | BA | PRC | MRO | LOG | ARC | UX | DM | FE | BE | ANL | QA | SEC | OPS | API | AUTH | PWA | AIC | GLS | LIB | META | # |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Core (all agents)** | | | | | | | | | | | | | | | | | | | | | | | | |
| `aerotrack-domain-primer` | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | 23 |
| `aviation-compliance-guardrails` | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | 23 |
| `knowledge-folder-protocol` | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | 23 |
| `agent-handoff-protocol` | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● | 23 |
| **Coordination & documentation** | | | | | | | | | | | | | | | | | | | | | | | | |
| `task-orchestration` | ● |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   | 1 |
| `architecture-decision-records` | ● |   |   |   |   |   |   | ● |   |   |   |   |   |   |   | ● |   | ● |   | ● |   |   |   | 5 |
| `documentation-standards` | ● | ● | ● | ● |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   | ● | ● | 6 |
| **Domain** | | | | | | | | | | | | | | | | | | | | | | | | |
| `procurement-workflows` |   |   |   | ● | ● |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |   |   | 3 |
| `mro-repair-lifecycle` |   |   |   | ● |   | ● |   |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |   |   | 3 |
| `parts-traceability` |   |   | ● |   | ● | ● |   |   |   | ● |   | ● |   |   |   |   |   |   |   |   |   |   |   | 5 |
| `logistics-customs-compliance` |   |   |   |   |   |   | ● |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |   |   | 2 |
| `kpi-definitions` |   | ● |   |   | ● | ● | ● |   |   | ● |   |   | ● | ● |   |   |   |   |   |   |   |   |   | 7 |
| `synthetic-data-policy` |   |   | ● |   |   |   |   |   |   | ● |   | ● |   | ● | ● |   |   |   |   |   |   |   |   | 5 |
| **Analysis & design** | | | | | | | | | | | | | | | | | | | | | | | | |
| `requirements-engineering` |   | ● |   | ● | ● | ● | ● |   | ● |   |   |   |   | ● |   |   |   |   |   |   |   |   |   | 7 |
| `ux-design-process` |   | ● |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |   |   | ● |   |   | 3 |
| `state-machine-design` |   |   |   | ● |   |   |   | ● |   | ● |   | ● |   | ● |   |   |   |   |   |   |   |   |   | 5 |
| `data-modeling-conventions` |   |   |   |   |   |   |   | ● |   | ● |   | ● | ● |   |   |   |   | ● |   |   |   |   |   | 5 |
| `api-design-conventions` |   |   |   |   |   |   |   | ● |   |   | ● | ● |   |   | ● |   | ● |   |   |   |   |   |   | 5 |
| `apple-design-language` |   |   |   |   |   |   |   |   | ● |   | ● |   |   |   |   |   |   |   | ● |   | ● |   |   | 4 |
| **Engineering & delivery** | | | | | | | | | | | | | | | | | | | | | | | | |
| `frontend-ui-conventions` |   |   |   |   |   |   |   |   | ● |   | ● |   | ● |   |   |   |   |   | ● | ● | ● |   |   | 6 |
| `dashboard-dataviz` |   |   |   |   |   |   |   |   | ● |   | ● |   | ● |   |   |   |   |   |   |   | ● |   |   | 4 |
| `testing-strategy` |   |   |   |   |   |   |   | ● |   |   | ● | ● | ● | ● |   | ● | ● | ● | ● | ● |   |   |   | 10 |
| `security-review-checklist` |   |   |   |   |   |   |   | ● |   |   |   | ● |   |   | ● | ● | ● | ● |   | ● |   |   |   | 7 |
| `devops-ci-cd` |   |   |   |   |   |   |   |   |   |   |   |   |   |   | ● | ● |   |   | ● |   |   |   |   | 3 |
| **Assignment 2 platform** | | | | | | | | | | | | | | | | | | | | | | | | |
| `supabase-auth-rls` |   |   |   |   |   |   |   | ● |   | ● |   | ● |   |   | ● |   |   | ● |   |   |   |   |   | 5 |
| `server-side-authorization-secrets` |   |   |   |   |   |   |   | ● |   |   |   | ● |   |   | ● | ● | ● | ● |   | ● |   |   |   | 7 |
| `pwa-offline` |   |   |   |   |   |   |   |   | ● |   | ● |   |   | ● |   | ● |   |   | ● |   |   |   |   | 5 |
| `external-api-integration` |   |   |   |   | ● |   | ● |   |   |   |   | ● | ● | ● |   |   | ● |   |   |   |   |   |   | 6 |
| `agent-change-pipeline` | ● |   |   |   |   |   |   | ● |   |   |   |   |   | ● | ● |   | ● |   |   | ● |   |   |   | 6 |
| `local-ai-runtime` |   |   |   |   |   |   |   | ● |   |   |   |   |   |   | ● |   |   |   |   | ● |   |   |   | 3 |
| **Team building** | | | | | | | | | | | | | | | | | | | | | | | | |
| `agent-skill-authoring` |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   | ● | 1 |
| `validate-agent-team` |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   | ● | 1 |
| **Skills per agent** | 8 | 8 | 7 | 9 | 9 | 8 | 8 | 14 | 10 | 10 | 10 | 17 | 10 | 12 | 12 | 10 | 10 | 10 | 9 | 11 | 8 | 5 | 7 | |

## Skill catalogue

| Skill | Category | Purpose | Invoke manually |
|---|---|---|---|
| [`aerotrack-domain-primer`](../.claude/skills/aerotrack-domain-primer/SKILL.md) | Core (all agents) | Core AeroTrack domain primer: what the product does, the order types (PO, RO, EO), serialized units, release documents, AOG, and where each topic lives in docs/. Use whenever working on any AeroTrack task. | `/aerotrack-domain-primer` |
| [`aviation-compliance-guardrails`](../.claude/skills/aviation-compliance-guardrails/SKILL.md) | Core (all agents) | Non-negotiable regulatory and safety guardrails for AeroTrack (no airworthiness determinations, no issued certificates, neutral status wording, synthetic data, no secrets). Use before writing any requirement, UI text, data, code or document. | `/aviation-compliance-guardrails` |
| [`knowledge-folder-protocol`](../.claude/skills/knowledge-folder-protocol/SKILL.md) | Core (all agents) | How AeroTrack agents use their knowledge/<agent-name>/ folder and the docs/ research before tasks, and how new knowledge is filed. Use at the start of every task and when saving reusable knowledge. | `/knowledge-folder-protocol` |
| [`agent-handoff-protocol`](../.claude/skills/agent-handoff-protocol/SKILL.md) | Core (all agents) | Standard brief and report formats for handing work between AeroTrack agents and back to the Orchestrator. Use whenever you receive a task, delegate a task, or report results. | `/agent-handoff-protocol` |
| [`task-orchestration`](../.claude/skills/task-orchestration/SKILL.md) | Coordination & documentation | Orchestrator playbook: decompose goals into a dependency graph, dispatch parallel waves of specialist subagents, verify deliverables, resolve conflicting recommendations, and consolidate results. Use when coordinating multi-agent work on AeroTrack. | `/task-orchestration` |
| [`architecture-decision-records`](../.claude/skills/architecture-decision-records/SKILL.md) | Coordination & documentation | Template and process for AeroTrack Architecture Decision Records (ADRs) and other recorded team decisions, including conflict resolutions. Use when making or documenting a significant technical or cross-team decision. | `/architecture-decision-records` |
| [`documentation-standards`](../.claude/skills/documentation-standards/SKILL.md) | Coordination & documentation | AeroTrack documentation standards: file locations, naming, Markdown structure, evidence tags, linking, diagrams and changelogs. Use when writing or filing any project document. | `/documentation-standards` |
| [`procurement-workflows`](../.claude/skills/procurement-workflows/SKILL.md) | Domain | AeroTrack procurement domain rules: requirement/AOG, RFQ, quote normalisation and scoring, PO lifecycle and approvals, exchanges and core returns, supplier ASL rules. Use when specifying, building or testing procurement features. | `/procurement-workflows` |
| [`mro-repair-lifecycle`](../.claude/skills/mro-repair-lifecycle/SKILL.md) | Domain | AeroTrack repair-order and serialized-unit lifecycle: RO states, teardown quote and NTE approval, outcomes (BER, NFF, RAI, warranty), TAT clock definitions and unit statuses. Use when specifying, building, analysing or testing repair features. | `/mro-repair-lifecycle` |
| [`parts-traceability`](../.claude/skills/parts-traceability/SKILL.md) | Domain | AeroTrack rules for part identification, release/trace documents (8130-3, EASA Form 1, CoC), document metadata, P/N-S/N match checks, condition codes and suspect-part handling. Use whenever parts, inventory units or documents are designed, built or tested. | `/parts-traceability` |
| [`logistics-customs-compliance`](../.claude/skills/logistics-customs-compliance/SKILL.md) | Domain | AeroTrack shipment lifecycle, milestones, customs status, Incoterms, international compliance checklist (export classification, screening reference, DG declaration) and its blocking rule. Use when specifying, building or testing shipment and customs features. | `/logistics-customs-compliance` |
| [`kpi-definitions`](../.claude/skills/kpi-definitions/SKILL.md) | Domain | Authoritative AeroTrack KPI formulas (TAT, OTD, OTIF, AOG, procurement, quality, inventory, supplier scorecard) and the timestamps they need. Use when defining, implementing, displaying or verifying KPIs. | `/kpi-definitions` |
| [`synthetic-data-policy`](../.claude/skills/synthetic-data-policy/SKILL.md) | Domain | Rules and naming conventions for AeroTrack synthetic data (part numbers, serials, companies, registrations, people, documents, prices). Use when creating seed data, fixtures, examples or test data. | `/synthetic-data-policy` |
| [`requirements-engineering`](../.claude/skills/requirements-engineering/SKILL.md) | Analysis & design | Techniques and templates for AeroTrack requirements: epics, user stories, acceptance criteria in Gherkin, business-rule IDs and traceability to docs/10. Use when writing or reviewing requirements, stories or acceptance criteria. | `/requirements-engineering` |
| [`ux-design-process`](../.claude/skills/ux-design-process/SKILL.md) | Analysis & design | AeroTrack UX process and artifacts: personas from roles, journey maps, information architecture, wireframe and screen-spec templates, usability heuristics. Use when designing or reviewing user experience. | `/ux-design-process` |
| [`state-machine-design`](../.claude/skills/state-machine-design/SKILL.md) | Analysis & design | How AeroTrack specifies, implements and tests state machines (transition tables with events, guards, actions, timestamps and audit). Use when designing or coding PO, RO, EO, requirement, shipment or inventory-unit status flows. | `/state-machine-design` |
| [`data-modeling-conventions`](../.claude/skills/data-modeling-conventions/SKILL.md) | Analysis & design | AeroTrack data conventions: naming, keys, UTC timestamps, money and currency, enums, soft delete, audit log, document links, migrations and KPI-ready history. Use when designing schemas, writing migrations, queries or seed data. | `/data-modeling-conventions` |
| [`api-design-conventions`](../.claude/skills/api-design-conventions/SKILL.md) | Analysis & design | AeroTrack API conventions: resource naming, OpenAPI contract-first, state transitions as action endpoints, validation, error format, pagination, filtering, auth and RBAC. Use when designing, implementing or consuming the API. | `/api-design-conventions` |
| [`apple-design-language`](../.claude/skills/apple-design-language/SKILL.md) | Analysis & design | AeroTrack adaptation of Apple Human Interface Guidelines and Liquid Glass for the web PWA: glass only on navigation/controls, standard surfaces for content, accessibility fallbacks (reduced transparency, increased contrast, reduced motion), contrast and touch targets. Use when designing or reviewing screens, components or visual style. | `/apple-design-language` |
| [`frontend-ui-conventions`](../.claude/skills/frontend-ui-conventions/SKILL.md) | Engineering & delivery | AeroTrack UI conventions: layout, components, status chips and neutral wording, disclaimer banner, forms, tables, AOG fast path, accessibility (WCAG 2.1 AA) and responsive behaviour. Use when designing or implementing any screen. | `/frontend-ui-conventions` |
| [`dashboard-dataviz`](../.claude/skills/dashboard-dataviz/SKILL.md) | Engineering & delivery | AeroTrack dashboard and chart guidance: exception-first dashboards, KPI tiles, chart selection, colour use, definitions and drill-down. Use when designing or building dashboards, KPI pages or charts. | `/dashboard-dataviz` |
| [`testing-strategy`](../.claude/skills/testing-strategy/SKILL.md) | Engineering & delivery | AeroTrack test strategy: test pyramid, traceability to requirements, state-machine and business-rule tests, KPI verification against docs/11, e2e scenario, guardrail checks and CI gates. Use when planning, writing or reviewing tests. | `/testing-strategy` |
| [`security-review-checklist`](../.claude/skills/security-review-checklist/SKILL.md) | Engineering & delivery | AeroTrack application security checklist: threat modelling (STRIDE), authentication, RBAC and segregation of duties, input validation, file uploads, secrets, dependencies, audit integrity, logging and data protection. Use when designing, reviewing or shipping code and infrastructure. | `/security-review-checklist` |
| [`devops-ci-cd`](../.claude/skills/devops-ci-cd/SKILL.md) | Engineering & delivery | AeroTrack DevOps conventions: local setup, containers, CI pipeline stages and quality/security gates, environment configuration without secrets, demo deployment and rollback. Use for build, CI/CD, environment or deployment tasks. | `/devops-ci-cd` |
| [`supabase-auth-rls`](../.claude/skills/supabase-auth-rls/SKILL.md) | Assignment 2 platform | AeroTrack Supabase Auth conventions: email/password and Google sign-in, publishable vs secret keys, roles (viewer, super_admin), RLS policies, role bootstrap and safe redirects. Use when designing, building, testing or reviewing authentication, roles or Supabase tables. | `/supabase-auth-rls` |
| [`server-side-authorization-secrets`](../.claude/skills/server-side-authorization-secrets/SKILL.md) | Assignment 2 platform | AeroTrack rules for server-side authorization and secret handling in Netlify Functions: requireRole, deny-by-default, public vs sensitive configuration, env var scopes, secret scanning and CSP changes. Use for any function, credential, configuration or security-gate task. | `/server-side-authorization-secrets` |
| [`pwa-offline`](../.claude/skills/pwa-offline/SKILL.md) | Assignment 2 platform | AeroTrack PWA conventions: manifest and icons, installability, vite-plugin-pwa service worker, caching rules (what never to cache), offline fallback and update prompt. Use when designing, building or testing installability, offline behaviour or mobile layouts. | `/pwa-offline` |
| [`external-api-integration`](../.claude/skills/external-api-integration/SKILL.md) | Assignment 2 platform | AeroTrack conventions for no-key external data APIs (Frankfurter exchange rates, Nager.Date public holidays): typed clients, timeouts, caching, labelling, offline fallback, fixtures and terms of use. Use when adding, testing or reviewing any external data source. | `/external-api-integration` |
| [`agent-change-pipeline`](../.claude/skills/agent-change-pipeline/SKILL.md) | Assignment 2 platform | AeroTrack Agent Console code-change pipeline: proposal JSON format, validation, path allow/denylist, deterministic diff, super_admin approval, GitHub branch and pull request, CI gate, controlled merge and Netlify redeploy, audit. Use when designing, building, testing or reviewing agent-proposed changes. | `/agent-change-pipeline` |
| [`local-ai-runtime`](../.claude/skills/local-ai-runtime/SKILL.md) | Assignment 2 platform | AeroTrack local in-browser AI architecture: Gemma 4 E2B on LiteRT-LM (WebGPU), Qwen2.5-0.5B fallback on Transformers.js, consent-gated downloads, retrieval, prompts, data-query layer, recovery, CSP, and the limits of small models. Use when changing or reviewing anything in web/src/ai or the Agent Console. | `/local-ai-runtime` |
| [`agent-skill-authoring`](../.claude/skills/agent-skill-authoring/SKILL.md) | Team building | How to create and improve Claude Code project subagents (.claude/agents/*.md) and skills (.claude/skills/<name>/SKILL.md) for the AeroTrack team, following the official docs, team template and least-privilege rules. Use when adding, changing or reviewing agents or skills. | `/agent-skill-authoring` |
| [`validate-agent-team`](../.claude/skills/validate-agent-team/SKILL.md) | Team building | Validate the AeroTrack agent team configuration: agent frontmatter, model values, preloaded skill references, orchestrator allowlist, knowledge folders, required docs and secret patterns. Use after creating or changing any agent, skill or knowledge folder. | `/validate-agent-team` |

## Shared-skill design notes

- **Four core skills are preloaded by all 23 agents** so every expert shares the same domain vocabulary, guardrails, knowledge routine and handoff format.
- Domain skills (`procurement-workflows`, `mro-repair-lifecycle`, `parts-traceability`, `logistics-customs-compliance`, `kpi-definitions`) are shared between the specialists who *define* the rules and the engineers/testers who *implement and verify* them, so specification and code use the same source.
- **Assignment 2 platform skills** (added 2026-12-12) each have one owning agent and several consumers: `supabase-auth-rls` (Sienna), `server-side-authorization-secrets` (Zara reviews, Sienna/Owen/Arjun apply), `pwa-offline` (Mateo), `external-api-integration` (Ines), `agent-change-pipeline` (Arjun), `local-ai-runtime` (Arjun). `apple-design-language` is shared by Sable and Wren so visual and interaction design use one rule set. Each cites official documentation filed under `docs/research/a2-*`.
- Skills are short (about 20–80 lines) because preloaded content stays in each agent's context.
- `validate-agent-team` includes a script (`scripts/validate_team.py`); `agent-skill-authoring` contains the template the Meta Agent follows.
- No skill sets `disable-model-invocation`, because skills that set it cannot be preloaded into subagents.

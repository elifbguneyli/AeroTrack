# CLAUDE.md — AeroTrack

AeroTrack — Aviation Procurement & Repair Management. A web application that digitises aviation procurement,
spare-parts tracking, component/engine repair (MRO) and international logistics.

## Project status
- Research knowledge base: done (`docs/01–13`, index `docs/README.md`).
- AI development team: **23 subagents, 32 skills, 23 knowledge folders** (Assignment 2 team, 2026-12-12; the
  18-agent Assignment 1 team is preserved on branch `release/assignment-1`).
- **Assignment 2 (in progress):** gap analysis `docs/assignment-2-gap-analysis.md`, roadmap
  `docs/assignment-2-roadmap.md`, official-docs research `docs/research/README.md`, interview questions
  `docs/interviews/`. Phase status: research and team preparation done; no A2 application features yet.
- **Architectural deviation (ADR-0006):** the instructor's guide uses the Claude API; AeroTrack keeps local in-browser
  AI (Gemma 4 E2B primary, Qwen fallback) plus Claude Code proposal branches. Not instructor-approved; documented as
  a deviation. Do not add a paid AI API.
- **Assignment 1 preservation (ADR-0007, D-12):** two Netlify sites. aerotrack-mro.netlify.app = Assignment 1 (`2eecc76`, tag
  `v1.0-assignment-1`): builds stopped and deploy locked, never given A2 credentials. Assignment 2 =
  https://aerotrack-v2.netlify.app (separate project built from `main`, PR previews on). The owner configures both manually (`docs/devops/netlify-two-site-setup.md`). Never merge to
  `main` or change either site without the owner's explicit approval; A2 work goes through pull requests.
- Application: **v1 built** in `web/` (React + TypeScript + Vite, localStorage persistence, Netlify-ready via
  root `netlify.toml`). See `README.md`, `docs/product-requirements.md`, `docs/software-architecture.md`,
  `docs/data-model.md`, `docs/test-report.md`, `docs/security-review.md`, `docs/agent-execution-log.md`.
- Quality gate: `cd web && npm run check` (lint, typecheck, tests, build) must pass before pushing.

## Non-negotiable rules
1. **Educational prototype.** AeroTrack is not a certified maintenance, airworthiness, customs or export-control
   system. Follow `.claude/skills/aviation-compliance-guardrails/SKILL.md`: no airworthiness determinations, no
   issued or "official" certificates, neutral status wording ("Documents complete", never "airworthy").
2. **Synthetic data only.** Follow `.claude/skills/synthetic-data-policy/SKILL.md` (`SYN-` part numbers,
   `XX-SYN` registrations, `example.com` emails, fictional companies).
3. **No secrets.** Never commit credentials, API keys, tokens, real hostnames or confidential company information.
   Use environment variables and `.env.example` with dummy values. Only the public Supabase URL and publishable key
   may ever appear client-side; Supabase secret keys and the GitHub token live only in Netlify Functions-scoped
   environment variables (skill `server-side-authorization-secrets`).
4. **Cite sources.** Domain and regulatory statements cite `docs/` or an official source and use the evidence
   tags `[VERIFIED]`, `[INDUSTRY PRACTICE]`, `[REPORTED]`, `[ASSUMPTION]`, `[NEEDS PROFESSIONAL VERIFICATION]`.
5. **Read before acting.** Agents read `knowledge/<agent-name>/` and the relevant research before every task.

## The team (`.claude/agents/`)
| Agent | Name | Model | Use for |
|---|---|---|---|
| orchestrator | Maya | opus | Multi-step work; planning, delegation, parallel waves, conflict resolution, consolidation |
| product-manager | Priya | sonnet | Scope, backlog, stories, releases |
| aviation-domain-expert | Harald | opus | Regulatory and domain correctness; compliance veto |
| business-analyst | Lucas | sonnet | Processes, rules, state tables, acceptance criteria |
| procurement-specialist | Sofia | sonnet | RFQ/quote/PO/exchange/supplier workflows |
| mro-specialist | Kenji | sonnet | Repair orders, TAT, units, warranty |
| logistics-trade-specialist | Amara | sonnet | Shipments, customs, compliance checklist |
| software-architect | Viktor | opus | Stack, API contract, ADRs, NFRs |
| ux-ui-designer | Wren | sonnet | Apple HIG UX: journeys, IA, screen specs, wording (Leila in A1 records) |
| data-modeler | Tomasz | opus | Schema, audit/history, seed-data spec |
| frontend-developer | Nina | sonnet | UI implementation and tests |
| backend-developer | Diego | sonnet | API, state machines, rules, tests |
| analytics-dashboard-developer | Ingrid | sonnet | KPIs, dashboards |
| qa-tester | Rafael | sonnet | QA engineer: test strategy, tests, go/no-go |
| security-reviewer | Zara | opus | Security engineer: threat model, OWASP reviews (report-only); security veto |
| devops-engineer | Owen | sonnet | Netlify engineer: CI/CD, Functions, env scopes, deploy lock, rollback |
| api-integration-engineer | Ines | sonnet | Frankfurter and Nager.Date integrations, fixtures, offline fallback |
| supabase-auth-engineer | Sienna | opus | Supabase Auth (email/password, Google), roles, RLS, super_admin |
| pwa-mobile-engineer | Mateo | sonnet | Manifest, service worker, offline fallback, mobile layouts |
| agent-console-engineer | Arjun | opus | Agent Console code-change pipeline; **owns the local AI architecture** |
| liquid-glass-ui-designer | Sable | sonnet | Apple Liquid Glass visual layer with accessibility fallbacks |
| knowledge-librarian | Pip | haiku | Filing, indexes, glossary, link checks |
| meta-agent | Quinn | opus | Create and improve agents, skills and knowledge folders |

Instructor-role mapping: `docs/expert-roster.md` §2a. Full roster: `docs/expert-roster.md` · Brains: `docs/agent-brains.md` · Skills: `docs/skills-matrix.md` ·
Usage guide: `docs/how-to-talk-to-your-experts.md`.

**Recommended entry point:** `claude --agent orchestrator` (enforces Maya's `Agent(...)` allowlist and lets her
run specialists in parallel).

## Repository layout
| Path | Content |
|---|---|
| `docs/01–13-*.md` | Research knowledge base (change only through the Orchestrator, with Harald's review) |
| `docs/research/a2-*.md` | Assignment 2 official-documentation research (APIs, Supabase, PWA, Netlify, GitHub, OWASP, local AI, Apple design) |
| `docs/interviews/` | Questions for the owner-led expert interviews (the owner conducts them; agents do not) |
| `docs/expert-roster.md`, `agent-brains.md`, `skills-matrix.md`, `how-to-talk-to-your-experts.md`, `agent-changelog.md` | Team documentation |
| `docs/{product,requirements,domain,design,architecture,data,analytics,qa,security,devops,reviews,plans,handoffs,decisions}/` | Deliverables by discipline (created when first needed) |
| `.claude/agents/<name>.md` | Subagent definitions |
| `.claude/skills/<skill>/SKILL.md` | Reusable skills (also available as `/<skill>`) |
| `.claude/agent-memory/<name>/` | Agent project memory (created by agents; review changes in PRs) |
| `knowledge/<name>/` | Curated per-agent knowledge (README index in each) |

## Key references
- MVP scope and requirement IDs (FR-*, BR-01…BR-10, NFR-*): `docs/10-mvp-requirements.md`
- Master acceptance scenario with worked KPI values: `docs/11-end-to-end-workflow-example.md`
- KPI formulas: `docs/07-kpis.md` · Glossary: `docs/12-glossary.md` · Sources: `docs/13-sources.md`
- Knowledge examples: `node scripts/run-knowledge-examples.mjs` (offline; must stay green)

## Working conventions
- Hand work between agents with the brief and report formats in `.claude/skills/agent-handoff-protocol/SKILL.md`.
- Record significant decisions as ADRs in `docs/decisions/`.
- After changing any agent, skill or knowledge folder, run:
  `python3 .claude/skills/validate-agent-team/scripts/validate_team.py`
- Git: commit and push only when the user asks; never force-push `main`.

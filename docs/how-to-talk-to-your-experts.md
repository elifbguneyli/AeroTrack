# How to Talk to Your Experts

A practical guide to working with the AeroTrack AI team in Claude Code. Commands follow the official docs for
[subagents](https://code.claude.com/docs/en/sub-agents) and [skills](https://code.claude.com/docs/en/skills).

## 1. Three ways to work

### A. Let Maya run the team (recommended for anything multi-step)
Start Claude Code with the Orchestrator as the main session agent, so she can delegate to all 22 specialists and
run independent tasks in parallel:

```bash
claude --agent orchestrator
```

Then describe the outcome you want:

> Maya, produce the MVP requirements and design package: product scope, domain specs for procurement, repair and
> logistics, state tables, data model, architecture with ADRs and screen specs. Don't write application code yet.

Maya replies with a task graph, dispatches waves, checks the results, and gives you a consolidated summary with
open questions.

### B. Talk to one expert directly
In a normal `claude` session, name the expert or @-mention them:

```text
Use the data-modeler to review the repair_orders table against docs/07 timestamps.
@agent-aviation-domain-expert check the wording on the receiving-inspection screen spec.
```

Or run a whole session as one expert:

```bash
claude --agent security-reviewer
```

### C. Use a skill directly
Every skill is also a slash command, for example:

```text
/validate-agent-team
/kpi-definitions
/task-orchestration
```

## 2. Who to ask for what

| You want… | Ask | Example prompt |
|---|---|---|
| A plan or a multi-expert deliverable | **Maya** (orchestrator) | "Maya, plan the walking skeleton for the repair-order flow." |
| Scope, priorities, stories, release plan | **Priya** (product-manager) | "Priya, what is in Release 1 and what is explicitly out?" |
| Is this aviation-correct / compliant? | **Harald** (aviation-domain-expert) | "Harald, can the UI say 'serviceable' after receiving inspection?" |
| Detailed rules, use cases, state tables, Gherkin | **Lucas** (business-analyst) | "Lucas, write the exchange-order state table with guards." |
| Buyer workflows, RFQs, quote scoring, suppliers | **Sofia** (procurement-specialist) | "Sofia, how should the AOG quote comparison sort results?" |
| Repair orders, TAT clocks, BER/NFF, warranty | **Kenji** (mro-specialist) | "Kenji, when does the shop TAT clock pause?" |
| Shipping, customs, export screening, DG flags | **Amara** (logistics-trade-specialist) | "Amara, what blocks an outbound repair-and-return shipment?" |
| Stack, APIs, module boundaries, ADRs | **Viktor** (software-architect) | "Viktor, propose the stack with options and an ADR." |
| Screens, journeys, wording, accessibility (Apple HIG) | **Wren** (ux-ui-designer; Leila in A1) | "Wren, design the RO status board for the repair coordinator." |
| Entities, schema, migrations, seed data | **Tomasz** (data-modeler) | "Tomasz, model documents and document links." |
| UI implementation | **Nina** (frontend-developer) | "Nina, implement the AOG board from docs/design/screens/aog-board.md." |
| API, rules, database code | **Diego** (backend-developer) | "Diego, implement the RO state machine with tests for BR-06." |
| KPIs, reports, dashboards | **Ingrid** (analytics-dashboard-developer) | "Ingrid, implement Shop TAT excluding customer delay and prove it equals 18.3 days for the docs/11 scenario." |
| Testing and go/no-go | **Rafael** (qa-tester) | "Rafael, write the master acceptance test for docs/11." |
| Security review | **Zara** (security-reviewer) | "Zara, threat-model document uploads." |
| CI/CD, Docker, environments | **Owen** (devops-engineer) | "Owen, set up CI with lint, tests and secret scanning." |
| Exchange rates, public holidays, any external API | **Ines** (api-integration-engineer) | "Ines, how should a quote in GBP be normalised to USD, and what if Frankfurter is down?" |
| Sign-in, Google OAuth, roles, RLS | **Sienna** (supabase-auth-engineer) | "Sienna, show the RLS policy that stops a user changing their own role." |
| Installable app, offline, mobile | **Mateo** (pwa-mobile-engineer) | "Mateo, which requests must the service worker never cache?" |
| Agent Console, code proposals, local AI (Gemma/Qwen) | **Arjun** (agent-console-engineer) | "Arjun, how does a Gemma proposal become a pull request?" |
| Visual style, Liquid Glass | **Sable** (liquid-glass-ui-designer) | "Sable, where may we use glass on the PO list screen?" |
| Tidy docs, indexes, glossary, links | **Pip** (knowledge-librarian) | "Pip, file the new design docs into the knowledge folders." |
| New or better agents and skills | **Quinn** (meta-agent) | "Quinn, create a technical-writer agent for user help pages." |

## 3. Writing good requests

Include:
1. **Goal:** the outcome, not the steps ("so that the buyer can award a quote in under 2 minutes").
2. **Inputs:** file paths (`docs/11-end-to-end-workflow-example.md`, `docs/requirements/state-machines.md`).
3. **Output:** where the result should go and in what format.
4. **Acceptance criteria:** requirement IDs (FR-RO-03, BR-06) or measurable checks.
5. **Constraints:** e.g., "no application code yet", "Sonnet budget", "keep it to one page".

Good:
> Lucas, using docs/03 and docs/10 FR-RO-02, write the RO transition table to
> docs/requirements/state-machines.md, with guards for BR-06 and at least one negative Gherkin scenario per guard.

Weak:
> Do the repair stuff.

## 4. Steering and feedback

- **Disagreeing:** "Harald, Sofia says the tag date should block a quote; you said warn only. Give me both views and a recommendation." Maya resolves conflicts in the order guardrails/security → your instructions → product → architecture → domain/UX, and records significant decisions as ADRs in `docs/decisions/`.
- **Teaching an expert:** "Kenji, remember that our contracts exclude customer delay from shop TAT — save that to your memory."
- **Adding knowledge:** put a file in `knowledge/<agent>/` and add a row to that folder's README index (or ask Pip).
- **Changing an expert:** "Quinn, make Rafael also check accessibility with axe on every screen." Quinn edits the agent or skill, updates the docs and runs the validator.
- **Checking the team:** `/validate-agent-team`, or `/agents` in Claude Code to see the loaded agents.

## 5. Ground rules the experts will enforce

- Synthetic data only (`SYN-` part numbers, `XX-SYN` registrations, `example.com` emails).
- No credentials, API keys or confidential company information anywhere in the repository.
- AeroTrack never makes airworthiness, customs, export or dangerous-goods decisions; it records and checklists them.
- The experts will push back politely when a request breaks these rules. That is by design.

## 6. Cost and speed tips

- Ask a single expert for single-discipline questions. Use Maya for multi-step work.
- Sonnet agents do most of the volume. Opus agents (Maya, Harald, Viktor, Tomasz, Zara, Quinn) handle high-stakes judgement.
- To try the whole team on one cheaper model, set `CLAUDE_CODE_SUBAGENT_MODEL` (see the official docs) and expect lower quality on architecture, security and compliance reviews.

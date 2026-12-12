# AeroTrack Research Knowledge Base

**AeroTrack — Aviation Procurement & Repair Management**
Research compiled: 2026-11-30 · Status: v1.0 (baseline for the AI development-agent team)

> **Important disclaimer.** AeroTrack is an **educational operations-management prototype**. It is **not** a
> certified aviation maintenance, continuing-airworthiness, or parts-certification system, and nothing in this
> knowledge base is legal, regulatory, customs, export-control, or airworthiness advice. All example data is
> **synthetic**. Every statement tagged `[NEEDS PROFESSIONAL VERIFICATION]` must be confirmed by a qualified
> person (e.g., Part 145 quality manager, CAMO/airworthiness engineer, licensed customs broker, export-control
> officer, dangerous-goods specialist) before being relied on for any real operation.

## Purpose

This folder is the shared knowledge base for the team of AI software-development agents that will design and
build AeroTrack. It explains the business domain (aviation procurement, spare parts, MRO, logistics, suppliers),
the regulatory context the software must *respect but not replace*, the KPIs the product should compute, the
problems it should solve, and a proposed MVP scope with functional and data requirements.

## How to read the evidence tags

Every file uses the same tags so agents can tell facts from design choices:

| Tag | Meaning |
|---|---|
| `[VERIFIED]` | Stated in, or directly summarised from, an authoritative source cited in the file (regulator, statute, standards body). The source URL was checked during this research session unless noted. |
| `[INDUSTRY PRACTICE]` | Widely used commercial convention (e.g., condition codes, exchange pricing). Not a regulation; varies by company. |
| `[REPORTED]` | Figure or claim from industry press, analyst, or association reporting. Directionally useful; not independently audited. |
| `[ASSUMPTION]` | Our design assumption or estimate for the prototype. Change freely. |
| `[NEEDS PROFESSIONAL VERIFICATION]` | Regulatory/legal/customs/safety point that must be confirmed by a qualified professional for any real-world use. |

## Index

| # | File | Topic |
|---|---|---|
| 01 | [01-aviation-procurement.md](01-aviation-procurement.md) | Aviation procurement processes and workflows (routine, AOG, exchange, repair, consignment) |
| 02 | [02-spare-parts-traceability.md](02-spare-parts-traceability.md) | Part numbers, serial numbers, part classes, condition codes, traceability and documentation |
| 03 | [03-mro-workflows.md](03-mro-workflows.md) | MRO workflows: component and engine repair, repair orders, teardown, quotes, release |
| 04 | [04-logistics-customs.md](04-logistics-customs.md) | International shipping, Incoterms, customs, export control, dangerous goods |
| 05 | [05-supplier-management.md](05-supplier-management.md) | Supplier qualification, RFQs, quotations, purchase orders, lead times, scorecards |
| 06 | [06-regulatory-requirements.md](06-regulatory-requirements.md) | FAA / EASA requirements and documents; what needs professional verification |
| 07 | [07-kpis.md](07-kpis.md) | Operational KPIs with formulas: TAT, OTD, cost, supplier performance |
| 08 | [08-problems-risks.md](08-problems-risks.md) | Business problems, manual-process inefficiencies, bottlenecks, operational risks |
| 09 | [09-existing-solutions.md](09-existing-solutions.md) | Existing procurement/MRO software, marketplaces, standards, best practices |
| 10 | [10-mvp-requirements.md](10-mvp-requirements.md) | Functional requirements, data model, features and **proposed MVP scope** |
| 11 | [11-end-to-end-workflow-example.md](11-end-to-end-workflow-example.md) | Realistic **synthetic** end-to-end procurement + repair workflow |
| 12 | [12-glossary.md](12-glossary.md) | Glossary of aviation supply-chain and MRO terms and acronyms |
| 13 | [13-sources.md](13-sources.md) | Consolidated source list with verification status |

## AI development team documentation

| File | Topic |
|---|---|
| [expert-roster.md](expert-roster.md) | The 23 expert agents (18 from A1 + 5 for A2): roles, instructor-role mapping, models, collaboration |
| [agent-brains.md](agent-brains.md) | How each agent's prompt, skills, knowledge and memory are built |
| [skills-matrix.md](skills-matrix.md) | The 32 shared skills and which agent preloads which |
| [how-to-talk-to-your-experts.md](how-to-talk-to-your-experts.md) | Usage guide with example prompts |
| [agent-changelog.md](agent-changelog.md) | History of agent and skill changes |
| [local-ai-architecture.md](local-ai-architecture.md) | Local in-browser AI for the AI Experts console: model evaluation (Gemma 4 E2B, Qwen fallback), architecture as built, CSP, privacy, limitations |

## Assignment 2

| File | Topic |
|---|---|
| [assignment-2-gap-analysis.md](assignment-2-gap-analysis.md) | Gap analysis against the 16 Assignment 2 requirements |
| [assignment-2-roadmap.md](assignment-2-roadmap.md) | Approved decisions D-1…D-11, phased roadmap, owner actions |
| [research/README.md](research/README.md) | Official-documentation research (a2-01 … a2-08) |
| [interviews/README.md](interviews/README.md) | Owner-led expert interview questions and capture guide (not yet conducted) |
| [decisions/ADR-0006-local-ai-instead-of-claude-api.md](decisions/ADR-0006-local-ai-instead-of-claude-api.md) | Architectural deviation: local AI instead of the Claude API |
| [decisions/ADR-0007-assignment-1-preservation-and-deployment.md](decisions/ADR-0007-assignment-1-preservation-and-deployment.md) | Assignment 1 preservation and safe deployment strategy |
| [assignment-2/knowledge-examples-results.md](assignment-2/knowledge-examples-results.md) | Results of the executable knowledge-folder examples |

## Key takeaways for the agent team

1. **The paperwork is part of the part.** In aviation, a physical part without acceptable traceability documents
   (e.g., FAA Form 8130-3, EASA Form 1, manufacturer certificate of conformity, maintenance records) is
   commercially and operationally unusable. AeroTrack's core value is linking *every* part, purchase, repair, and
   shipment to its documents and status history. (See 02, 06.)
2. **Three intertwined order types** drive the business: **Purchase Orders** (buy), **Repair Orders** (send a
   unit out for repair/overhaul and get it back), and **Exchange Orders** (swap a broken unit for a serviceable one
   and return the core). The MVP must model all three or at least PO + RO. (See 01, 03.)
3. **Serialized units have a life story.** A rotable serial number moves through statuses (installed → removed →
   repairable → at repair shop → serviceable → in stock → installed). Tracking that chain, with timestamps, is what
   makes turnaround-time (TAT) and supplier-performance KPIs possible. (See 03, 07.)
4. **AOG (Aircraft On Ground) urgency** overrides normal process; the system must support a fast path while still
   capturing documents and approvals. (See 01, 08.)
5. **International logistics** adds customs classification, export-control screening, Incoterms, and
   dangerous-goods handling. AeroTrack should *record and checklist* these, never *decide* them. (See 04.)
6. **AeroTrack must not make airworthiness determinations.** It can store, display, and flag missing documents;
   acceptance of a part for installation is always a human, certificated decision outside the system. (See 06, 10.)

## Data policy for the project

- Use only synthetic data: fictional companies (e.g., "Northwind Aero Components (fictional)"), fictional part
  numbers prefixed `SYN-`, fictional serial numbers, fictional aircraft registrations (e.g., `XX-SYN01`), and
  `example.com` / `example.org` email domains.
- Do not upload real 8130-3 / Form 1 scans, real customer data, or confidential pricing.
- Real regulation names, form numbers, and public standards are referenced for realism and education only.

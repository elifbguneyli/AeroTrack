---
name: documentation-standards
description: "AeroTrack documentation standards: file locations, naming, Markdown structure, evidence tags, linking, diagrams and changelogs. Use when writing or filing any project document."
---
# Documentation standards

## Where things live
| Folder | Content |
|---|---|
| docs/01–13 | Research knowledge base (read-only except via Orchestrator) |
| docs/product, requirements, design, architecture, data, analytics, qa, security, devops, domain | Deliverables by discipline |
| docs/decisions | ADRs |
| docs/plans | Task graphs and status |
| docs/handoffs | Implementation notes and reports |
| knowledge/<agent> | Curated per-agent knowledge (index in README) |

## Style
- Lowercase-kebab-case file names; one H1 per file; short sections; tables for structured data.
- Start with purpose + status + date; end with sources if external facts are used.
- Evidence tags: `[VERIFIED]`, `[INDUSTRY PRACTICE]`, `[REPORTED]`, `[ASSUMPTION]`, `[NEEDS PROFESSIONAL VERIFICATION]`.
- Cite requirement IDs (FR-, BR-, NFR-, US-). Diagrams in Mermaid.
- Relative links between repo files; full URLs for external sources.
- No secrets, no real company/customer data, synthetic examples only.

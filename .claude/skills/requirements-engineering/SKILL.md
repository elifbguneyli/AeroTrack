---
name: requirements-engineering
description: "Techniques and templates for AeroTrack requirements: epics, user stories, acceptance criteria in Gherkin, business-rule IDs and traceability to docs/10. Use when writing or reviewing requirements, stories or acceptance criteria."
---
# Requirements engineering

## User story
`As a <role from docs/10 §2>, I want <capability> so that <outcome>.`
- Story ID `US-<epic>-<nn>`; cite FR/BR/NFR IDs it satisfies; MoSCoW priority; size (S/M/L).

## Acceptance criteria (Gherkin)
```
Scenario: RO quote within NTE is auto-approvable
  Given repair order "RO-26-0127" with NTE 16000 USD in status QUOTE_RECEIVED
  And user "can.k" has role "Repair coordinator"
  When the user approves a quote of 14700 USD
  Then the RO status becomes QUOTE_APPROVED
  And an audit entry records actor, timestamp, old and new status
```
Include at least one negative scenario per blocking business rule.

## Business rules
ID `BR-<nn>` (extend docs/10 §7 numbering), statement, rationale, source doc, enforcement point (UI/API/DB).

## Traceability matrix
| Requirement | Story | Rule | Design artifact | Test case | Status |

## Quality checks (INVEST + guardrails)
Independent, Negotiable, Valuable, Estimable, Small, Testable — and compliant with aviation-compliance-guardrails.
Tag invented details `[ASSUMPTION]`; route domain doubts to the matching specialist.

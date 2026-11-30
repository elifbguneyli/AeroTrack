---
name: testing-strategy
description: "AeroTrack test strategy: test pyramid, traceability to requirements, state-machine and business-rule tests, KPI verification against docs/11, e2e scenario, guardrail checks and CI gates. Use when planning, writing or reviewing tests."
---
# Testing strategy

| Level | Scope | Tooling (decided by architect) |
|---|---|---|
| Unit | domain services, state tables, KPI functions | fast, isolated |
| Integration | API + DB, RBAC, audit, transitions | test DB with migrations |
| E2E | docs/11 scenario through the UI | Playwright (pass `--trace off` unless debugging) |
| Non-functional | a11y (axe), performance smoke, security scans | in CI |

Rules:
- Every FR/BR has ≥ 1 test; every blocking rule has a negative test. Keep a traceability table (docs/qa).
- Master acceptance test: replay docs/11 and assert statuses, timestamps and KPI values (Shop TAT 23.0 d,
  excl. delay 18.3 d, Total 36.0 d, AOG response 1 h 10 min, AOG resolution 20 h 40 min).
- Guardrail tests: no forbidden wording in UI strings; disclaimer on every page; seed data synthetic only.
- Deterministic test data from the synthetic seed; no network calls to real services.
- Never skip, quarantine or weaken a test to get green; report the failure.
- Defect report: ID, severity, steps, expected, actual, requirement ID, evidence.

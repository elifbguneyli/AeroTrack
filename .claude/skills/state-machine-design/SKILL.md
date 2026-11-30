---
name: state-machine-design
description: "How AeroTrack specifies, implements and tests state machines (transition tables with events, guards, actions, timestamps and audit). Use when designing or coding PO, RO, EO, requirement, shipment or inventory-unit status flows."
---
# State machine design

## Specify as a transition table
| From | Event | Guard (BR) | Action | To |
|---|---|---|---|---|
| QUOTE_RECEIVED | approve_quote | total ≤ NTE and authority (BR-06) | set quote_approved_at, audit | QUOTE_APPROVED |

## Implementation rules
- One explicit table per entity (data, not scattered if/else); unknown transitions are rejected with a clear error.
- Transitions happen only server-side in a single transaction: guard → update status → set timestamp column →
  write audit entry (actor, from, to, reason) → enqueue notifications.
- Timestamps named `<state_or_event>_at`, UTC.
- Terminal states are immutable except by documented admin correction (audited).

## Testing
- Table-driven tests: every allowed transition succeeds; every disallowed pair fails.
- Guard tests for each BR, including role/authority negatives.
- Scenario test replaying docs/11 timestamps and asserting KPI outputs.

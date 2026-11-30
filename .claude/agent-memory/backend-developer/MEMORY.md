# Diego memory
- T10 (v1 data layer): statuses follow the BA doc (ADR-0004 D1); shapes/collections follow docs/data-model.md (D9). Orchestrator review decisions override both (see docs/handoffs/T10-data-layer-api.md section 11).
- Labels live only in web/src/domain/labels.ts (types.ts must NOT re-export it: circular import breaks INCOTERMS at runtime).
- Seed needs today >= 2026-04-07; tests use TODAY 2026-11-30. Seed bypasses repository guards (suspended supplier block applies on create/transition only).
- Checklist (export refs) gates only OUTBOUND international shipments (Harald D-06). P/N must start SYN-. Supplier names end "(fictional)".
- Keep lint clean: no control-char regexes (safeHref uses a charCode loop).

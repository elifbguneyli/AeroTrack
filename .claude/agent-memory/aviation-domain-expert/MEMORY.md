# Harald — agent memory

## Decisions (T6 v1 review, 2026-11-30) — see docs/reviews/domain/v1-domain-review.md
- Banner (v1, exact): "Educational prototype — synthetic data only — not a certified aviation maintenance or airworthiness system. Not for operational use."
- RO completion label: "Repair completed (vendor-reported)". "Released by vendor" vetoed. RETURNED = "Received back from vendor".
- SV accepted as commercial condition code; field label "Condition code (commercial, user-entered)"; 11-code list NE NS FN OH SV RP IT AR US BER SCR.
- Documents complete (v1): serialized needs 8130-3 / EASA Form 1 / OTHER_CAA_RELEASE; non-serialized may use CoC. No DATA_MISMATCH in v1 (docs carry no P/N).
- ADR-0004 D2 hard delete ACCEPTED for v1 with conditions: BA V1-BR-62 governs (no delete of received/closed/completed orders), DELETE activity entry, supplier delete blocked.
- SYN- prefix enforced on part numbers only; recommended (hint) for S/N, docs, tracking.
- Export checklist applies to OUTBOUND international shipments only [ASSUMPTION, Amara to confirm].

## T15a built-UI review (2026-11-30, build be1faa6) — docs/reviews/domain/v1-built-ui-review.md
- VETO on 2 MUST: Resources intro paraphrased FD-1 (dropped "Not for operational use"); chart shortName() stripped "(fictional)" from tooltips/data tables (D-07 allows axis only).
- Built code otherwise faithful to FD-1..FD-8; forbidden-wording grep clean.

## Patterns
- Built code: check for duplicated constants (banner string copied in DisclaimerBanner.tsx) and helper "display" transforms (shortName) that undo guardrail suffixes.
- Seed realism: release-doc issuer must fit condition (NE/FN = production approval holder, not Part-145 shop).
- iccwbo.org not reachable from cloud sessions; docs/13 ICC link stays unconfirmed.
- Specs drift across PRD / BA / DM / UI for enums and labels; always diff all four.
- Check seed data against the validators described in the same data model (found inbound shipment checklist conflict).
- Name collisions: "Gulf Coast Hydraulics Repair LLC (fictional)" is close to a real TX Part 145 shop; keep "(fictional)" suffix visible.

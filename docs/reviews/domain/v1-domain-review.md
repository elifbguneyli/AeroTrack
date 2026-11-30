# v1 Domain and Guardrail Review (T6)

Reviewer: Harald (Aviation Domain & Regulatory Expert) · Status: final for v1 · Date: 2026-11-30
Scope: [product-requirements](../../product-requirements.md) (PRD), [workflows-and-business-rules](../../requirements/workflows-and-business-rules.md) (BA),
[data-model](../../data-model.md) (DM), [ui-design-spec](../../design/ui-design-spec.md) (UI), [ADR-0004](../../decisions/ADR-0004-v1-wave1-conflict-resolutions.md).
Baseline: [docs/02](../../02-spare-parts-traceability.md), [docs/06](../../06-regulatory-requirements.md) §5, guardrail and synthetic-data skills.
This is educational guidance for a synthetic-data prototype, not legal or airworthiness advice.

**Verdict:** No forbidden wording found (grep: airworthy, return to service, eligib-, conform-; only negated use in disclaimers).
Seven MUST items below block acceptance until applied. ADR-0004 D2 (hard delete) is **accepted with conditions**, no veto.
ADR-0004 D7 confirmed; the data-model label "Released by vendor" is **vetoed**.

## Findings

| ID | Sev | Doc & section | Finding | Required change |
|---|---|---|---|---|
| D-01 | MUST | PRD V1-GEN-05 and §7; UI §3; guardrail skill | Three different banner strings. The UI string omits "not for operational use"; the PRD string omits "not a certified ... system" | Use the single string in FD-1 everywhere (banner, Settings > About, Resources disclaimer, QA test) |
| D-02 | MUST | PRD V1-SP-03 | "Documents complete if a reference is present": a shop report or "Other" alone would show complete. Domain error: only a release or conformity document evidences the part's status (docs/02 §4-5) [INDUSTRY PRACTICE] | Apply the derivation in FD-3 (BA V1-BR-46 / DM §2.3, refined by D-08) |
| D-03 | MUST | UI §5.3 | Claims "P/N matches" and "Data mismatch", but v1 `PartDocument` has no P/N or S/N, so there is no match check. The UI would imply a verification that is not performed | Remove the P/N-match and Data mismatch wording for v1. Badge is Documents complete / Documents missing only. DATA_MISMATCH moves to v2 (DM §2.3 already says this) |
| D-04 | MUST | DM §4 RoStatus | `REPAIRED_RELEASED` labelled "Released by vendor". "Released" reads as a maintenance release or return to service shown as an app status (guardrail 2) | **Veto.** Enum per ADR D1 (BA): `COMPLETED`, label "Repair completed (vendor-reported)" (FD-5) |
| D-05 | MUST | UI §5.3; PRD V1-SP-02; BA §4 | Condition lists disagree. UI uses non-standard `NEW`, `INSP/TEST`; PRD has "Repair needed"; BA lacks FN/RP/IT | One 11-code list with labels per FD-4 (docs/02 §4) [INDUSTRY PRACTICE] |
| D-06 | MUST | DM §2.5 vs §7.2 seed | `exportClassification`/`screeningRef` are required for any international shipment past BOOKED, but the scenario inbound shipments SH-26-0101 and SH-26-0144 have neither, so the seed fails the "all records pass validators" invariant. Export checks are the exporter's duty; on inbound moves the foreign shipper is the exporter (docs/04 §RO workflow) [ASSUMPTION] | Require the checklist only for `OUTBOUND` + `isInternational` (BA V1-BR-34 / SH-T1 likewise); optional on inbound. Amara to confirm |
| D-07 | MUST | DM §7.2-7.3; PRD §7 V1-SUP-02 | Real-company risk. No exact match found, but "Gulf Coast Hydraulics Repair LLC" is close to a real TX Part 145 shop name. The "(fictional)" suffix is the mitigation, yet the PRD Gherkin drops it | Stored supplier `name` always ends " (fictional)"; it is shown in tables, detail and chart tooltips/data tables (axis labels may truncate). Fix the Gherkin to "Mainline Aero Parts GmbH (fictional)" |
| D-08 | SHOULD | BA V1-BR-46; DM §2.3 | A CoC alone marks a serialized rotable "Documents complete". Rotables normally carry a release certificate per shop visit; CoC is typical for standard parts and consumables (docs/02 §3) [INDUSTRY PRACTICE] | Serialized: needs FAA_8130_3, EASA_FORM_1 or OTHER_CAA_RELEASE. Non-serialized: those or COC (FD-3) |
| D-09 | SHOULD | BA V1-BR-45; DM §2.3/§4; UI §5.3 | Type lists differ. BA includes Packing List, a shipment document, not a part document. No type for other authorities' release forms. UI has an Issuer field that DM lacks | DocumentType per FD-2. Add optional `issuer` (≤ 120) to `PartDocument`. Drop Packing List from part documents |
| D-10 | SHOULD | DM §4 PartStatus; UI §4 | UI uses SERVICEABLE and UNSERVICEABLE; DM uses IN_STOCK and has no unserviceable or suspect state. Seed "Suspect" part sits in plain QUARANTINE. An AR or US unit in IN_STOCK would count as available stock (docs/02 §7 status segregation) | PartStatus per FD-6. IN_STOCK/RESERVED allowed only with condition NE, NS, FN, OH, SV, RP, IT plus Documents complete. Leaving QUARANTINE_SUSPECT needs a reason in notes. Show an AC 21-29D link on suspect records (docs/06 §2) |
| D-11 | SHOULD | DM §9 open point; BA V1-BR-54 | SYN- prefix: enforced or only recommended? | **Enforce on part numbers** (spare part, PO line, RO): `pnKey.startsWith('SYN')`. **Recommend only** (helper text) for S/N, batch, document reference and tracking number. Messages in FD-8 |
| D-12 | SHOULD | BA §2 RO-T9..T13 | No path for a declined quote (unit returned unrepaired). Users would misuse BER or Cancel. NFF/test-only units are forced through QUOTE_APPROVED→IN_REPAIR (docs/03, glossary RAI/NFF) | Add `decline_quote` UNDER_EVALUATION→RETURNED_AS_IS (terminal, reason required). Allow `complete` from UNDER_EVALUATION with outcome NFF or INSPECTED_TESTED. Kenji to confirm |
| D-13 | SHOULD | BA RO-T9 vs DM RepairOutcome | Lists differ (BA has MODIFIED; DM has WARRANTY, RETURNED_AS_IS). WARRANTY is a commercial basis, not a work outcome | Outcome enum per FD-5. Warranty becomes a boolean `isWarrantyClaim` |
| D-14 | SHOULD | DM §2.1/§4 Supplier | Type label "Repair station" is a regulated term (14 CFR Part 145). "Approved" and free-text "certifications" could read as verified regulatory approvals | Labels and tooltips per FD-7 |
| D-15 | SHOULD | BA V1-BR-34; DM §2.5; UI §5.5 | Checklist outcome needs neutral wording; must never imply export approval (guardrail 4, docs/04) | Badge text per FD-7. Field label "Export classification (user-entered, informational)" |
| D-16 | SHOULD | PRD §7 "Banner and wording" | Forbidden-word test is too narrow | Case-insensitive test for: airworthy, serviceable for flight, return to service, eligible for installation, conforming, release issued, certified as/by (the disclaimer's "not a certified" is allow-listed) |
| D-17 | SHOULD | BA RETURNED; DM RECEIVED "Received back" | A bare "Returned" label could be read as "returned to service" | Label "Received back from vendor" (FD-5) |
| D-18 | SHOULD | DM §2.3; PRD §8 Compliance | Watermark shown only next to seed references, yet any reference in this app is a non-real certificate | Show "SYNTHETIC — NOT A REAL CERTIFICATE" next to every release-type reference (FAA_8130_3, EASA_FORM_1, OTHER_CAA_RELEASE, COC) |
| D-19 | NICE | DM/UI CustomsStatus | "Released" sits next to release-document wording | Label `RELEASED` "Released by customs" |
| D-20 | NICE | BA RO-T11; DM §7.4 | BER suggestion uses `unitCost` (book value). Market or replacement value is the usual basis [INDUSTRY PRACTICE] | Call the basis "reference value (user-entered)". Text: "BER suggestion — the decision is yours" (FR-RO-05) |
| D-21 | NICE | UI §4 Confirm dialog | Hard delete deviates from docs/06 §3 (soft delete) | Add: "A production system would retain this record (soft delete); this prototype deletes it permanently." |
| D-22 | NICE | UI §6 | "certified" is on the never-use list, yet the banner uses it in negation | Clarify: the list applies to system-derived statuses and labels, not disclaimers |
| D-23 | NICE | DM §7.1/§7.2 | Seed carriers and scrap records | Carriers come only from fictional LOGISTICS suppliers, never real carrier brands. "ECCN 9A991 (user-entered)" stays as docs/11 data. SCRAPPED parts note "mutilation reference (user-entered)" [NEEDS PROFESSIONAL VERIFICATION, docs/02 §7] |

## ADR-0004 D2 — hard delete: ACCEPTED for v1 (no veto)
Reason: docs/06 §3 (immutable audit trail, soft delete only) exists for real record-keeping (§43.9 records, retention R3).
v1 is a single-user, synthetic, browser-only demo with no regulatory function. A deleted record is not a maintenance record.
Conditions (C1-C3 MUST):
- **C1.** BA V1-BR-62 governs, not DM §3. Orders in SHIPPED/RECEIVED/CLOSED (PO) or COMPLETED/RETURNED (RO) cannot be deleted, and a linked shipment blocks deletion.
  Reason: deleting a closed RO breaks the unit-repair-release-reference chain and changes TAT/OTD history. DM §3 must be aligned.
- **C2.** Every delete writes a DELETE activity entry with a business-number or P/N + S/N snapshot (DM §2.6). Users cannot delete the activity log; only Reset can.
- **C3.** Supplier delete stays blocked while any order references it (V1-BR-61 simple form).
- C4 (SHOULD). Add D-21 text. Soft delete and audit (BR-10) remain v2 backlog rank 3. Recorded as a v1 deviation in the guardrails checklist.

## Final decisions (apply directly)
- **FD-1 Banner (exact):** `Educational prototype — synthetic data only — not a certified aviation maintenance or airworthiness system. Not for operational use.`
  Not dismissible, every page, `role="note"`; wraps on mobile (no shortened variant).
- **FD-2 DocumentType:** `FAA_8130_3` "FAA Form 8130-3 (reference)" · `EASA_FORM_1` "EASA Form 1 (reference)" · `OTHER_CAA_RELEASE` "Other authority release certificate (reference)" ·
  `COC` "Certificate of conformity (reference)" · `WORK_ORDER` "Work order / shop report" · `TRACE_STATEMENT` "Trace statement" · `OTHER` "Other".
  Helper: "Metadata references only. AeroTrack does not issue, store or verify certificates."
- **FD-3 DocumentStatus:** `DOCUMENTS_COMPLETE` "Documents complete" if ≥ 1 reference with a non-empty number of type FAA_8130_3 | EASA_FORM_1 | OTHER_CAA_RELEASE,
  or also COC when `isSerialized = false`. Otherwise `DOCUMENTS_MISSING` "Documents missing". No DATA_MISMATCH in v1. Tooltip (exact):
  "Data-completeness indicator: a release-document reference is recorded. AeroTrack does not verify documents or make airworthiness or eligibility determinations."
- **FD-4 ConditionCode** (display "CODE — Label"): NE New · NS New surplus · FN Factory new · OH Overhauled · SV Serviceable · RP Repaired · IT Inspected/tested ·
  AR As removed · US Unserviceable · BER Beyond economical repair · SCR Scrap. **SV is accepted** as a commercial code.
  Field label "Condition code (commercial, user-entered)". Helper: "Commercial condition as stated by the seller or repair shop. Not an airworthiness status."
  Column header "Condition".
- **FD-5 RO labels:** `COMPLETED` "Repair completed (vendor-reported)" · `RETURNED` "Received back from vendor" · `RETURNED_AS_IS` "Returned as-is (not repaired)" ·
  `BER` "Beyond economical repair" · `SCRAPPED` "Scrapped". RepairOutcome (field "Outcome (vendor-reported)"): REPAIRED Repaired · OVERHAULED Overhauled ·
  INSPECTED_TESTED Inspected/tested · MODIFIED Modified · NFF No fault found · BER Beyond economical repair · RETURNED_AS_IS Returned as-is · SCRAPPED Scrapped.
  "Released by vendor" must not appear anywhere.
- **FD-6 PartStatus:** IN_STOCK "In stock" · RESERVED "Reserved" · INSTALLED "Installed" · UNSERVICEABLE "Unserviceable stock" · AT_REPAIR "At repair vendor" ·
  QUARANTINE "Quarantine" · QUARANTINE_SUSPECT "Quarantine – suspect" · SCRAPPED "Scrapped". Validator message: "Documents missing — keep in Quarantine".
- **FD-7 Supplier and shipment wording:** SupplierType `REPAIR_STATION` label "Repair shop (MRO)". Approval tooltip: "Internal approved-supplier-list status, user-maintained.
  Not a regulatory approval." Certifications field: "Certifications (user-entered, not verified)". Checklist badge: "Compliance references recorded" /
  "Compliance references missing". Never "export approved", "compliant" or "cleared". Customs `RELEASED` "Released by customs".
- **FD-8 Synthetic guard:** P/N error "Use a synthetic part number starting with SYN- (synthetic data only)." Helper on S/N, document reference and tracking fields:
  "Synthetic values only, e.g. SYN-HP-1187". Emails `@example.com|org` and aircraft `XX-SYN\d{2}` stay enforced (DM §1).

Sources: docs/02 §3-7, docs/06 §2-5, docs/04, docs/12; real-name spot check via web search 2026-11-30 (no exact matches for seed supplier names).

# v1 Built UI — Guardrail and Domain Wording Review (T15a)

Reviewer: Harald (Aviation Domain & Regulatory Expert) · Status: final · Date: 2026-11-30 · Build: `be1faa6`
Baseline: [v1-domain-review](v1-domain-review.md) FD-1..FD-8 / D-01..D-23, [docs/02](../../02-spare-parts-traceability.md), [docs/06](../../06-regulatory-requirements.md) §5, [docs/13](../../13-sources.md).
Scope: `web/src/domain/labels.ts`, `web/src/pages/**`, `web/src/components/**`, `web/src/data/seed.ts`, `README.md`. Report only, no code changed.
This is educational guidance for a synthetic-data prototype, not legal or airworthiness advice.

## Verdict: VETO (2 MUST open). Both fixes are small. Release is unblocked once M-1 and M-2 are applied.

**Passed checks:**
- FD-1 banner: verbatim, `role="note"`, on every page. Also verbatim in Settings > About and README line 6.
- FD-2..FD-7 labels are verbatim in `labels.ts`.
- FD-3 derivation (`rules.ts:62`) is correct: serialized parts need 8130-3, Form 1 or another authority's release. A CoC counts only for non-serialized parts.
- "Released by vendor" does not appear anywhere (it is only in the forbidden list).
- The watermark appears next to every FAA_8130_3, EASA_FORM_1, OTHER_CAA_RELEASE and COC reference, in both the form and the detail view (`PartsPage.tsx:153,253`).
- Condition codes display as "CODE — Label", with the FD-4 field label and helper text.
- The AC 21-29D link shows on suspect parts.
- The inbound shipment checklist is optional (D-06).
- Customs is labelled "Released by customs".

**Forbidden-wording grep (case-insensitive, all non-test UI strings):** airworthy, serviceable for flight, return to service, eligible for installation, conforming, release issued, certified as/by. The only hits are allow-listed negations in disclaimers and tooltips, plus the label "Certificate of conformity (reference)", which is the document's name rather than a status. Pass.
**Resources URLs:** all 8 research-source URLs match docs/13 exactly. Their titles and descriptions are accurate [VERIFIED against docs/13].

## Findings

| ID | Sev | file:line | Finding | Exact fix |
|---|---|---|---|---|
| M-1 | MUST | `web/src/pages/ResourcesPage.tsx:90-93` | The Resources disclaimer is a paraphrase of FD-1 and drops "Not for operational use." D-01 (MUST) requires the single FD-1 string here | Replace the paragraph body with `{DISCLAIMER_TEXT} Regulatory sources below are for study; confirm requirements with the authority.` and import `DISCLAIMER_TEXT` from `../domain/labels` |
| M-2 | MUST | `web/src/components/analytics/DashboardCharts.tsx:72`, `SupplierPerformancePanel.tsx:75` (via `analytics/format.ts:3`) | `shortName()` strips "(fictional)" from the chart data, so tooltips, chart data tables (`rows=`), summaries and the "Below target" note show bare names. D-07 (MUST) allows truncation only on axis labels. Real-name collision risk: docs/06 §5, guardrail 5 | Keep `label: r.name` in the data objects. Apply `shortName` only on the axis with `<YAxis ... tickFormatter={shortName} />` |
| S-1 | SHOULD | `web/src/domain/labels.ts:73-84`; `web/src/data/seed.test.ts:78` | The D-16 list lacks `certified as` and `certified by`. The test scans seed JSON only, not the label maps or rendered UI | Add `'certified as'` and `'certified by'`. Add a test that scans `JSON.stringify` of every exported label map and string constant (allow-list `DISCLAIMER_TEXT` and the FD-3 tooltip) |
| S-2 | SHOULD | `web/src/components/DisclaimerBanner.tsx:4-5` | The banner keeps its own copy of the string, so the two copies can drift. Tests check `labels.ts` only | Delete the local constant and `import { DISCLAIMER_TEXT } from '../domain/labels'` |
| S-3 | SHOULD | `web/src/pages/PartsPage.tsx:30-36` + `seed.ts:520` | A QUARANTINE_SUSPECT unit with a Form 1 reference shows a green "Documents complete" badge. Readers can take that as reassurance on a suspect part (docs/02 §6). The paperwork is the very thing in doubt | When `status === 'QUARANTINE_SUSPECT'`, render the badge with tone `danger` and suffix " — under Quality review" |
| S-4 | SHOULD | `web/src/domain/validation.ts:283` | D-10: leaving QUARANTINE_SUSPECT needs a reason. Today the old notes satisfy the check, so a part can move straight to In stock with no release reason (BR-09 intent) | In `update`, if the previous status is QUARANTINE_SUSPECT and the new one differs, require the notes to change. Message: "Enter the Quality release reason in the notes" |
| S-5 | SHOULD | `PartsPage.tsx:111,143-144`; `LogisticsPage.tsx:114`; `RepairsPage.tsx:100` | FD-8: the S/N, document-reference and tracking fields lack the synthetic helper | Add `hint={SYNTHETIC_VALUE_HELPER}` to S/N and document reference. Tracking hint becomes "Synthetic values only, e.g. 000-SYN00101. Letters, digits and dashes; stored upper-case." |
| S-6 | SHOULD | `PartsPage.tsx:106`; `RepairsPage.tsx:99` | The P/N field uses the S/N example (`SYN-HP-1187`) as its hint | Hint: "Synthetic part number, e.g. SYN-HP-30421-03" |
| S-7 | SHOULD | `ResourcesPage.tsx:69` | Every card is labelled "Official link", including the GitHub repo, npm libraries and a claude.ai artifact. Only the research sources are official (docs/13 §A-B) | Add a `linkLabel` per section: Research sources "Official source", Libraries "Project website", Project "Open on GitHub", Assignment "Open guide" |
| S-8 | SHOULD | `ResourcesPage.tsx:100-101` | 13 items name specific research files, but every one links to the `docs/` folder | Link each to `${REPO}/blob/main/docs/<file>`, e.g. `02-spare-parts-traceability.md`. File names are in `docs/` |
| S-9 | SHOULD | `seed.ts:261` with `seed.ts:503,505` | NE/FN units carry an 8130-3 or Form 1 issued by a "repair shop XX.145.SYN01". New parts are released by the production approval holder, not a Part-145 shop [INDUSTRY PRACTICE, docs/02 §3-5] | For cond NE/FN set issuer `'Synthetic manufacturer (fictional) XX.21G.SYN01'`. Keep the repair-shop issuer for OH/RP/IT/SV |
| N-1 | NICE | `seed.ts:326,345` | The scenario documents omit the issuer that docs/11 A17 gives | SYN-F1-77812 issuer `'Synthetic Overhaul Works (fictional) XX.145.SYN01'`. SYN-8130-55190 issuer `'Bayou Fluid Power Overhaul LLC (fictional) XX.145.SYN01'` |
| N-2 | NICE | `RepairsPage.tsx:104` (and the PO supplier select) | The option text "— Approved" has no ASL qualifier (FD-7) | Option text: `${s.name} — ASL: ${label}` |
| N-3 | NICE | docs/11 lines 38, 53, 64, 96, 147 (research, not UI) | The research still says `REPAIRED_RELEASED`, "Compliant ✅" and "Inspection PASS → SERVICEABLE" | Orchestrator to align docs/11 with FD-5/FD-7 wording, with Harald's review |

## Seed realism
- Identifiers are synthetic throughout: SYN- part numbers, `XX-SYN` registrations, `@example.com` emails, `000-SYN` tracking numbers, `LOT-SYN` lots, and `+00` placeholder phone numbers.
- Every supplier name ends "(fictional)", and the validator enforces it (`validation.ts:152`).
- Real standard names (ASA-100, AS9120, Part 145) appear as user-entered text marked "(synthetic)". The synthetic-data policy allows this.
- Domain logic looks realistic:
  - The BER unit is scrapped with a mutilation reference.
  - Engine moves are DG-flagged (consistent with the UN 3166 interpretation, docs/04).
  - The SH-26-0109 customs-hold reason matches docs/11.
- I web-searched the new supplier names: no exact real-company matches [ASSUMPTION: spot check only, not a registry search].

## Professional verification (unchanged, carried from T6)
- Inbound shipment checklist optional (D-06): [NEEDS PROFESSIONAL VERIFICATION]. Amara to confirm.
- ICC Incoterms URL: docs/13 marks it ☑️ (not re-fetched). I could not fetch iccwbo.org from this session, so it is still unconfirmed.

Sources: docs/02 §3-7, docs/06 §2-5, docs/11, docs/13 §A-B; web search 2026-11-30 (no exact matches for Kestrel Turbine Services, Bayou Fluid Power Overhaul, Anatolia Avionics Repair).

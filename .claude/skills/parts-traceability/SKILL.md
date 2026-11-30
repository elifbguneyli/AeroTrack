---
name: parts-traceability
description: "AeroTrack rules for part identification, release/trace documents (8130-3, EASA Form 1, CoC), document metadata, P/N-S/N match checks, condition codes and suspect-part handling. Use whenever parts, inventory units or documents are designed, built or tested."
---
# Parts traceability & documents (from docs/02, docs/06)

## Identity
Unique unit = manufacturer code + P/N + S/N (or batch). Store P/N exactly; also a normalised search key (upper-case,
no spaces/dashes). Alternate P/Ns are "for sourcing reference only — not an eligibility determination".

## Document types (enum)
FAA_8130_3, EASA_FORM_1, OTHER_CAA_RELEASE, COC, WORK_ORDER_SHOP_REPORT, TRACE_STATEMENT, COMMERCIAL_INVOICE,
PACKING_LIST, AWB, DG_DECLARATION, OTHER.

## Metadata captured (never "issued" by AeroTrack)
doc number, issuer name, issuer approval number, issue date, P/N, S/N or batch, qty, status/work (New, Overhauled,
Repaired, Inspected/Tested, Modified), remarks, file, version, is_synthetic=true.

## Match check (data completeness, not airworthiness)
Release/CoC metadata P/N == unit P/N (normalised) AND (serialized → S/N equal) AND qty ≥ unit qty.
Result: Documents complete | Documents missing | Data mismatch. Block move to SERVICEABLE unless complete (BR-03).

## Condition codes (commercial, configurable)
NE, NS, FN, OH, SV, RP, IT, AR, US, BER, SCR.

## Suspect parts
Status QUARANTINE_SUSPECT; only Quality can release with reason (BR-09); show link to FAA AC 21-29D guidance.
Warning signs: price/lead time too good, missing/altered paperwork, odd markings (docs/02 §6).

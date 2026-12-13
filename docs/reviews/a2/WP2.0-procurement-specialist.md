# WP2.0 peer review: Sofia (procurement), covering MRO and logistics as practitioner
Subject: `docs/data-model.md` §11 Schema v2 (Tomasz). Basis: ADR-0011, ADR-0004, read in full. Synthetic data only.
Limit: `git diff` could not be run (no shell); I read §11 directly from the file.

## Verdict: ACCEPT WITH REQUIRED CHANGES

## Answers
1. **PO `submit` as the commitment point: yes.** v1 has no approval state, `submit` is the only exit from DRAFT, it
   is the first SPEND status, and it already freezes the commercial content. The forward rule (the snapshot moves if
   PENDING_APPROVAL is added) is correct. **Cancel-and-recreate: acceptable for v2 only if made usable** (change 1).
   Real buyers revise a PO (same number, version up); a new PO loses the supplier acknowledgement and the OTD baseline.
2. **RO snapshot points are right**: `quotedFx` at `approve_quote` (customer commits), `finalFx` at `complete`
   (`finalCost` > 0). **The lock at `record_quote` is right in principle but wrongly sequenced** (change 2).
3. **Shipment: right.** Required only with `declaredValue`, no snapshot, and the customs caveat is correct. The
   currency should be prefilled from the linked PO or invoice (UX note for Wren, not a schema change).
4. **No neutral-wording or synthetic-data breach found.** The seed uses `MANUAL` with "Synthetic seed rate (demo
   data)", which is correct. Two realism gaps are in changes 2-4.

## Required changes
1. **§11.4 cancel-and-recreate.** Specify a "Copy as new PO" action that carries supplier, lines and links, plus a
   `replacesPoId` (or equivalent) reference on the new PO and a note on the cancelled one. State three things:
   (a) the new PO gets a fresh `originalPromisedDate`, so the replaced PO must not count as an OTD miss (Ingrid to
   confirm); (b) the path is valid only in SUBMITTED/ACKNOWLEDGED, and after SHIPPED a price correction is out of
   scope for v2; (c) a cancelled PO's `fx` is kept but excluded from spend (SPEND_STATUSES already does this).
2. **§11.2/§11.4 RO currency sequencing.** The estimate is usually an internal USD budget and the vendor quote
   arrives in EUR or GBP. As written, the currency must be fixed before the quote exists, and `estimatedCost` and
   `quotedCost` share `ro.currency`, so the NTE comparison is meaningless when they differ. Required: `record_quote`
   may set `currency` atomically with `quotedCost` (the lock applies after it, not before). State what happens to an
   existing `estimatedCost` (re-labelled with a visible warning, or cleared) so NTE is never compared across currencies.
3. **§11.5 `roCostUsd`.** `finalCost = 0` on a non-USD RO (warranty) has no snapshot and would return `null`, so it
   would be counted as "excluded". It must return 0. Also define committed-exposure for an approved RO that is not yet
   complete (`quotedFx.amountBase`); today it would show `null`.
4. **§11.2 additional-work quotes.** State what happens when a revised or additional-work quote is approved after
   `approve_quote`. `quotedFx` is immutable, so say either that the path is blocked in v2 (new RO or cancel) or that it
   needs a second snapshot field. Silence here causes a lost-snapshot bug in the teardown flow.

## Recommended, not blocking
- AOG at 02:00 with no live rate and no cache: the manual rate must be one step, prefilled with the last cached
  rate and its deviation warning, with no extra screens (Wren).
- PO currency default: take it from the accepted quote or the supplier, not a blanket `'USD'`.
- Shipping cost on a PO in `po.currency` is a simplification (forwarders often bill separately); record it as an
  `[ASSUMPTION]`.

Open questions: Ingrid (OTD for replaced POs, change 1a); Wren (manual-rate fast path).

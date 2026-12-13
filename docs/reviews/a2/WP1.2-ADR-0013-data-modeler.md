# Review WP1.2 — ADR-0013 Local data safety and schema evolution (data integrity)

Reviewer: Tomasz (Data Modeler) · Wave R1 · 2026-12-13
Scope: `docs/decisions/ADR-0013-local-data-safety-schema-evolution.md` against the WP1.6 code (working tree), owner
decision OD-7 ("protection against data loss from schema migrations, multiple browser tabs, and application rollbacks
before introducing the new data schema. Preserve existing records and provide validated JSON backup and restoration")
and addendum item 2 (protection released before the new schema; no merge without checks and explicit owner approval).
Companion review: [WP1.6-data-modeler.md](WP1.6-data-modeler.md).

**Verdict: ACCEPT WITH REQUIRED CHANGES** (wording only; the decision itself is correct and covers OD-7).

## What matches
- **OD-7 coverage.** The ADR covers migrations (D4), tabs (D3), rollbacks (D2, the floor) and validated backup/restore (D5). The release ordering and the owner-approval merge rule match addendum item 2.
- **Code.** D1 to D5 match the API names, notice kinds, error codes, envelope, `MAX_IMPORT_CHARS`, `MAX_VERSIONED_BACKUPS` and key formats in `web/src/data/*`. The D6 key names exist in code (`aerotrack:ai-chats`, `aerotrack:custom-agents`, `aerotrack:theme`).
- **Floor statement.** It is correct for builds from before the floor: the old `onStorage`/`loadState` in `0ebf33a` resets newer data.
- **D3 known limitation.** Same-version last-write-wins: **I confirm acceptance for A2** (see WP1.6 review). The deferred fix does not need a schema field. Comparing the last-known raw value before writing is enough (WP1.6 suggestion S1). Please say so in place of "per-envelope revision counter".

## Required changes
1. **D4 "No backup, no overwrite".** As written, it is true only for the load-time save. Once WP1.6 required change 1 lands, state it as a session rule: while a backup is pending, every write (edit, transition, reset, import) first retries the backup and is refused if that fails. If WP1.6 R1 is not done, the ADR must instead state the gap. The notice wording must match the code (the ADR says the notice tells the user to export; the current code text does not).
2. **D1 diagram and bullets: add the migration-failure branch** decided in WP1.6 required change 2. Add `Loading --> ReadOnlyNewer`, or a separate `ReadOnlyMigrationFailed`, when a migration is missing or throws, with raw untouched. Do not fold it into "corrupt → reset". Also add `ReadOnlyNewer --> Normal` on a `storage` event with readable data. The text already says this but the diagram shows only "user reloads".
3. **D2 floor statement and D4: correct the recovery claim.** "Pre-migration backups `aerotrack:db:backup:v1:<iso>` (last 3 kept)" is not accurate. Pre-import safety backups and quota pruning share the same 3 slots, and three imports evict the pre-migration copy (verified). Either record the shared pool ("the last 3 versioned backups, pre-migration or pre-import"), or record the pinning rule if WP1.6 suggestion S2 is adopted. This matters for D2: the pre-migration backup is the **only** recovery for a tab that is still open on a pre-floor build when v2 ships. Such a tab resets newer data in memory and overwrites it on its next edit. Add that sentence to D2 as the residual risk of the floor.

## Suggestions
- D5 "State is unchanged on any rejection": add "a safety backup written before a failed `STORAGE_FAILED` write remains (and may prune the oldest versioned backup)".
- D6 "Reset demo data → `aerotrack:db` replaced by seed": if WP1.6 S3 is adopted, add "after a versioned backup".
- D5: state that `MAX_IMPORT_CHARS` counts characters, and that the effective import size is lower because the safety backup and the new primary must fit in the quota together (this case ends in `STORAGE_FAILED`, nothing changed).
- Consequences: "stale tabs … cannot destroy records" should read "at or above the floor".

## Guardrails
The ADR contains no regulatory claims, secrets or real identifiers. Its integrity claims are labelled advisory (ADR-0002).

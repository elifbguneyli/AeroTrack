# WP1.6 review by Rafael (QA) - data-loss prevention

Date: 2026-12-13 | Scope: `web/src/data/{persistence,store,storage,backup,index}.ts`, `backup.test.ts` (new, 32 tests), `store.test.ts` (-1) | Read-only review, no code changed.

**Verdict: ACCEPT WITH REQUIRED CHANGES** (two small test additions and one policy decision; no functional defect found).

## Check run
`cd web && npm run check`: lint (max-warnings=0) green, typecheck green, 24 test files / **285 tests passed** (254 before, +32 backup.test.ts, -1 store.test.ts, +0 others per Diego; consistent), build green (only the pre-existing dynamic-import warnings), knowledge examples 28/28.

## Acceptance criteria (plan WP1.6)
| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | v2 envelope loaded by v1 code: read-only, storage byte-identical | PASS | backup.test.ts "v2 envelope loaded by v1 code" and "rollback safety"; `loadState` returns `readOnly`, `initialLoad` skips backup and save |
| 2 | Storage event, newer schema: no reset, no write | PASS | "a storage event carrying a newer schema" asserts read-only, snapshot identity, create rejected, raw unchanged, legacy backup key null |
| 3 | CAS prevents overwrite after another tab wrote newer | PASS | "compare-and-set" (create) and "also protects import"; memory rolled back |
| 4 | Backup before fake migration, max 3 | PASS | exact v1 bytes backed up; 5 writes keep 3; no primary write if backup fails |
| 5 | Import round-trip equal | PASS | exports envelope, import equals original, old data backed up first |
| 6 | Corrupt / oversize / newer / wrong-kind rejected, state unchanged | PASS | shared `rejects` helper asserts storage raw, snapshot identity and no backup key created |
| 7 | Partial drop reports counts | PASS | two bad records, `droppedCount >= 2`, counts.suppliers 10 |
| 8 | Existing tests pass, check green | PASS | above |

## Removed test: "future schemaVersion resets" (store.test.ts)
Correct to remove: the old behaviour (reset to seed) is the exact data-loss hazard OD-7 forbids. Replacement coverage is adequate: forward guard read-only + byte-identical, "loadState never asks for write/backup", unreadable-shape newer data gives empty read-only view untouched, read-only export/import, multi-tab and rollback tests. Remaining parametrised corruption cases (invalid JSON, non-object, missing version, missing collection) still reset with backup. No coverage lost.

## Required changes
1. **Read-only is only tested through `create`.** Add negative tests that `update`, `remove`, `transition` and `resetDemoData` each reject with `ReadOnlyError` and leave storage byte-identical while read-only (these are separate code paths using `assertWritable`; a regression in one would destroy data silently). Also assert `resetDemoData` is rejected after CAS-triggered read-only.
2. **Backup pool is shared (decision plus test).** Pre-migration, pre-import and quota-pruned backups share one cap of 3 and evict oldest first. Three user imports (or repeated quota pruning) evict the only pre-migration `v1` backup, which is the recovery path named in the ADR-0013 rollback floor. Either keep pre-migration backups outside the pruning pool (or cap per kind), or state in ADR-0013 and the UI that recovery relies on the user's own JSON export; add a test of whichever is chosen. Owner: Diego with Tomasz.
3. **Storage-event edge cases untested.** Add tests for `newValue === null` (other tab cleared storage: expect in-memory reseed, no write, read-only state decided explicitly), and for a corrupt `newValue` (expect legacy backup key written, no primary overwrite by this tab).

## Suggestions (non-blocking)
- Import of a structurally valid file where every record is dropped replaces all data with an empty state and reports dropped counts. Test this and have Nina's confirm dialog show counts before replace (WP1.10); consider rejecting as `INVALID_DATA` when accepted records are 0 and dropped > 0.
- CAS compares `schemaVersion` only; same-version tabs are last-write-wins (Diego flagged). Add a documented known-limitation test, and take the revision-counter decision to Viktor.
- Add a test for `onStorage` receiving an older-version value (migration runs in memory only, nothing written).
- Quota test: assert the pruned backup is the oldest and that a later `importBackup` surfaces the pruning in `safetyBackupKey` still resolving.
- Boundary: import text of exactly `MAX_IMPORT_CHARS` accepted, +1 rejected (only +1 tested). Non-integer, 0 and negative `schemaVersion` in envelope (`BAD_ENVELOPE`).
- Prototype-pollution style keys (`__proto__`, `constructor`) in imported records; and `app`/`kind` with the right values but `data` array.
- Guardrail check: envelope notice reads "Educational prototype - synthetic data"; no forbidden wording found in the changed files. Fixtures use `example.com` and "(fictional)" names.
- `exportJson()` still emits the old shape; Nina must switch Settings to `exportBackup` and drop "no import" wording (WP1.10).

## Open questions
- Diego/Tomasz: required change 2 policy choice.
- Viktor: revision counter for same-version tabs.

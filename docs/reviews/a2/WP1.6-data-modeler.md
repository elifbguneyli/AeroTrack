# Review WP1.6 — Data-loss prevention in the local data layer (data integrity)

Reviewer: Tomasz (Data Modeler) · Wave R1 · 2026-12-13
Scope: `web/src/data/{persistence,store,storage,index,backup}.ts`, `backup.test.ts`, `store.test.ts` (working tree vs `0ebf33a`).
Inputs: plan WP1.6 brief (`docs/plans/2026-12-13-a2-implementation.md`), owner brief OD-7, addendum item 2, Diego's report.

**Verdict: ACCEPT WITH REQUIRED CHANGES** (2 required changes; both small, both inside the files WP1.6 may touch).

## Checks run (read-only)
- `npx vitest run src/data` → 3 files, 68 tests pass.
- Throwaway probe tests (kept in the session scratchpad, not in the repo, then deleted), run against the real store with the injected migration seam:
  - **P1** Migration with failed versioned backup → `BACKUP_FAILED` as designed, **but the first user edit then writes schema 2 over the un-backed-up v1 primary** (primary `schemaVersion` = 2 after `suppliers.create`, 0 versioned backups).
  - **P2** A throwing migration → primary **reset to seed** (11 suppliers written over the original 1). Only the single legacy `aerotrack:db:backup` key holds the original, and there is no versioned backup.
  - **P3** Three successful imports after a migration → the pre-migration `aerotrack:db:backup:v1:<iso>` backup is evicted (shared 3-slot pool).

## Rulings on the points raised
| Point | Ruling |
|---|---|
| Forward guard (`loadState` `schemaVersion > current`) | **Accepted.** No reset, no write, no backup, raw value byte-identical (tested). The read-only view is a v1-validated projection and is never written. |
| Compare-and-set on `schemaVersion` only; same-version last-write-wins | **Accepted for R1** as a documented limitation. OD-7 targets migrations, cross-version tabs and rollbacks. With `listenToStorageEvents` the snapshot is refreshed between writes, so the remaining window is a narrow race that cannot replace the whole dataset with a seed. See suggestion S1 for a cheap fix that needs no schema change. |
| Backup before migrate, at most 3 | **Accepted** at load time (exact raw bytes, versioned key, quota-prune-and-retry never touches the primary). The shared pool is covered by suggestion S2 and the ADR wording. |
| "No backup possible → no write" | **Policy accepted. Implementation incomplete**: it only protects the load-time write (see R1). |
| `importBackup` validation and atomicity | **Accepted.** Size → JSON → envelope (`app`, `kind`, `data.schemaVersion === schemaVersion`) → newer-schema rejection → same `loadState` path (`DATA_RESET`/read-only → `INVALID_DATA`, so it never imports a seed) → CAS → versioned safety backup → single `setItem`. Memory changes only after the write succeeds. Never throws. |
| Legacy v1 export acceptance | **Accepted.** Detection (no `app`/`kind`, `suppliers` array, `schemaVersion` 1 present in v1 `exportJson`) is unambiguous. `notice`/`exportedAt` are dropped by the rebuild, and `KNOWN_KEYS` filtering applies. |
| 5 MB cap (`MAX_IMPORT_CHARS = 5_000_000`) | **Accepted.** It matches the per-origin localStorage budget and bounds `JSON.parse`. The effective limit is lower, because the safety backup and the new primary must fit together. That case ends in `STORAGE_FAILED` with nothing changed, which is correct. |

## Required changes
1. **`web/src/data/store.ts`, `createStore` → `initialLoad` / `writeRaw`: make "no backup → no write" hold for the whole session, not only the load-time save.**
   When `initialLoad` returns with `BACKUP_FAILED`, keep the unprotected raw value (e.g. `let pendingBackup: { raw: string; fromVersion: number } | null`). In `writeRaw` (so it covers `commit`, `resetDemoData` and `importBackup`), retry the backup first: `writeVersionedBackup` for a migration, legacy `STORAGE_KEYS.backup` for a corrupt or dropped-record load. If the retry fails, throw `StorageError` and leave the primary unchanged. Clear `pendingBackup` once a backup succeeds. Also change the notice text so it tells the user to **export a backup now**, as ADR-0013 D4 says. Today it says changes are "kept in memory until storage is freed", which is untrue once P1 happens.
   Test: the P1 scenario (backup setItem throws → `create` rejects and the primary stays byte-identical v1; backup allowed again → the next write succeeds and leaves a versioned backup).
2. **`web/src/data/persistence.ts`, `loadState`: a migration failure must not reset to seed.**
   A missing `migrations[v]`, a throw inside a migration or a failed post-migration `hasEnvelopeShape` is a code defect, not corrupt user data. Today it destroys the dataset, with one legacy copy that the next corruption event overwrites. Return the same shape as the forward guard instead: `readOnly: true`, `needsSave: false`, raw untouched, with a distinct notice (e.g. `MIGRATION_FAILED`, added to `NoticeKind`). The view is the v1 rebuild of the un-migrated envelope when its shape allows, otherwise empty.
   `parseBackupText` (`web/src/data/backup.ts`) must also map this result to `INVALID_DATA`; it already does through `res.readOnly`.
   Update the test `'a throwing migration falls back to the existing backup-and-reset path'` in `backup.test.ts` so it asserts no reset and a byte-identical primary. Truly corrupt data (unparseable, no integer `schemaVersion`, `schemaVersion < 1`, bad envelope at the stored version) keeps the backup-then-reset behaviour required by the brief.

## Suggestions (not blocking)
- **S1 Same-version CAS without a schema change.** Remember the last raw string this tab read or wrote (`lastKnownRaw`). In `writeRaw`, if `storage.getItem(db) !== lastKnownRaw`, reload from storage and reject with a conflict error instead of overwriting. This closes last-write-wins with no revision field. Do it by WP2.2 at the latest.
- **S2 Pre-migration backups and pre-import backups share one 3-slot pool (P3).** Either pin the newest `v<n>` pre-migration backup so pre-import and quota pruning cannot evict it, or mark import backups distinctly (e.g. `aerotrack:db:backup:v<n>:import:<iso>`) and prune them first. Nothing has shipped yet, so the key format is still free to change.
- **S3 `resetDemoData`** overwrites the user's records with no backup. Writing one `writeVersionedBackup` before the reset (user action, confirmed in the UI) fits OD-7 "preserve existing records" at almost no cost.
- **S4 `onStorage` with `e.newValue === null`** (key removed or site data cleared in another tab) loads a seed into memory and lifts read-only. The tab's next edit then persists that seed. Keep the current snapshot and show a notice instead (behaviour from before WP1.6, but now the only remaining silent-replacement path).
- **S5 `exportBackup` in read-only mode** falls back to the v1-validated view labelled with the *newer* `schemaVersion` when the raw value cannot be read. Importing that file into a newer build would accept degraded data as genuine. Refuse the export in that case.
- **S6 Orphaned versioned backups.** If `writeIndex` fails, the backup exists but is never pruned (`KeyValueStorage` cannot enumerate keys). Acceptable for now; mention it in the WP1.10 storage status line.
- **S7** Make the `TOO_LARGE` message say "5 million characters (about 5 MB)", because the cap counts characters, not bytes.

## Guardrails
Fixtures are synthetic (`example.com`, "(fictional)" names); nothing stores secrets. There is no airworthiness wording. The notice texts are neutral.

## Recheck (2026-12-13)
**Verdict: ACCEPT.** Scope: required changes 1 and 2 plus backup-pool segregation only. `npx vitest run src/data` → 3 files, 88 tests pass.
- **RC1 fixed.** `store.ts` keeps `owedBackups` for the session and retries them inside `writeRaw` (so `commit`, `resetDemoData` and `importBackup` are all covered). If a retry fails, it throws `BackupFailedError` (a `StorageError`) and does not touch the primary. The BACKUP_FAILED notice now says "Export a backup now". Tests: P1 (migration; primary stays byte-identical v1 through two rejected writes, then one versioned backup holding the original bytes) and P1b (corrupt-load legacy backup).
- **RC2 fixed.** `persistence.ts` `loadState` maps a missing step, a throwing step and an invalid post-migration shape to `readOnly`, `MIGRATION_FAILED`, `needsSave: false`, raw untouched, with the un-migrated rebuild as the view. Truly corrupt input still backs up, then resets. Test P2 (3 variants) also asserts that no legacy backup is written and that `create` rejects with `ReadOnlyError`.
- **Pools segregated.** Migration backups use `aerotrack:db:backup:v…` and safety (pre-import/pre-reset) backups use `aerotrack:db:backup:pre:v…`. Each pool has its own index, and the prefixes cannot collide. A safety write only evicts from its own pool. Under quota a migration write evicts safety backups first. Tests: P3 (4 imports keep the pre-migration copy) and the quota-order test.
- Non-blocking note: under sustained quota pressure, a new migration backup can still evict an *older* migration backup once the safety pool is empty. This is acceptable (newest pre-migration copy wins).

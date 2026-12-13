# R1 review: ADR-0013 (local data safety, schema evolution), by Mateo (PWA / Mobile)

Date: 2026-12-13. Reviewed: `docs/decisions/ADR-0013-local-data-safety-schema-evolution.md` against my interview (§2, §3c-7,
decisions 3 and 7) and the code in `web/src/data/{store,persistence,backup,storage}.ts` (read-only; I did not run the tests).

**Verdict: ACCEPT WITH REQUIRED CHANGES**

The guard does what my interview asked: newer data is never reset or written (`loadState` readOnly branch, `initialLoad`
returns before any write), the `storage` handler goes read-only instead of resetting, `writeRaw` re-reads the stored
`schemaVersion` before every write, imports go through `loadState`. The required changes are mismatches between the text and
the code, not design objections.

## Checklist (ADR vs code)

| ADR statement | Code | Result |
|---|---|---|
| D1/D2 newer schema: byte-identical, no write, no reset | `persistence.ts` readOnly branch; `store.ts` `initialLoad` returns early | MATCH |
| D1 `storage` event with newer schema -> ReadOnly, snapshot kept | `onStorage` -> `enterReadOnly` | MATCH |
| D1 a readable later event lifts read-only | `onStorage` sets `readOnly = false` | MATCH (diagram does not show it, see S1) |
| D3 compare-and-set on `schemaVersion` before every write | `writeRaw` (all mutations, reset, import) | MATCH |
| D3 last-write-wins within one schema | no revision counter | MATCH, accepted limitation |
| D4 backup before migration, max 3, index key, injectable `MIGRATIONS` | `writeVersionedBackup`, `MAX_VERSIONED_BACKUPS = 3`, `LoadOptions` | MATCH with caveats R1, R2 |
| D4 no backup, no overwrite; `BACKUP_FAILED` | `initialLoad` `backedUp` flag | MATCH for startup |
| D5 export envelope, `MAX_IMPORT_CHARS`, error codes, legacy v1 accepted | `backup.ts` | MATCH |
| D5 "reject newer schemaVersion" -> `NEWER_SCHEMA` | `parseBackupText` | MATCH |
| D5 state unchanged on any rejection | `importBackup` single `setItem` via `writeRaw` | MATCH |
| D6 recovery never touches data stores | no SW code; kill switch (ADR-0010) is separate | MATCH |
| D6 "Reset demo data: replaced by seed (confirmed)" | `resetDemoData` writes seed with **no backup** | MISMATCH with OD-7 intent, see R3 |
| Rollback floor statement | pre-floor `loadState` resets and keeps one `aerotrack:db:backup` | MATCH (v1 behaviour as described) |

## Required changes

1. **D4 and Rollback floor text: the 3-backup cap is shared.** `importBackup` also calls `writeVersionedBackup`, and the cap
   (`MAX_VERSIONED_BACKUPS = 3`) covers pre-migration and pre-import backups together. Three imports (or two imports plus one
   migration) evict the pre-migration backup, which is the one the Rollback-floor paragraph names as the recovery path
   ("pre-migration backups, last 3 kept"). Fix the ADR wording to say the pool is shared and oldest-first, and either (a) add
   a rule that the newest pre-migration backup is not evicted by imports, or (b) record it as a known limitation and tell users
   to export before a schema upgrade. (a) is a small code change for Diego; tell Viktor which one you choose.
2. **D4: quota behaviour.** `writeVersionedBackup` drops older versioned backups one by one on a quota error and retries.
   The ADR says only "oldest removed first" for the cap. Add: under quota pressure older backups are sacrificed to fit the new one,
   and if none fits the result is `null` -> `BACKUP_FAILED`. Also note that the index is advisory: if `writeIndex` fails, the
   backup key becomes an orphan that is never pruned (see S2).
3. **D6 / D5: "Reset demo data" has no backup.** The ADR table says `aerotrack:db` is replaced by the seed on user action,
   but OD-7 is "preserve existing records", and Reset is the only remaining one-step destructive path on the only copy
   (`resetDemoData` calls `writeRaw` directly). Either state explicitly in D6 that Reset is unrecoverable by design and the
   WP1.10 confirm dialog must say so and offer "Export first", or require a versioned backup before reset (preferred; same
   helper, `BACKUP_FAILED` on failure). Record the choice; Nina and Wren need it for WP1.10.
4. **D5 export: read-only export is undocumented.** `exportBackup()` in read-only mode returns the stored newer-schema data
   untouched under its own `schemaVersion`. Add this to D5 (it is the safe-exit path for a stale tab and the reason Export stays
   enabled while mutations are rejected) and state that this build cannot re-import it (`NEWER_SCHEMA`), only a newer build can.
5. **D1: align the notice wording.** ADR quotes "This data was saved by a newer version of AeroTrack. Reload to update."
   (Wren), the code message is longer ("Stored data was saved by a newer version of AeroTrack (schema N, this version
   understands M)... or restore a backup."). Pick the Wren string as the UI copy and say that `StoreNotice.message` is the
   technical text and the page renders Wren's wording, or update the ADR to the code text. Wording must stay neutral.

## Suggestions (not blocking)

- S1. D1 diagram: add the `ReadOnlyNewer --> Normal` edge for a readable `storage` event (text has it, diagram does not).
  Also note the diagram's `Loading --> Normal` for corrupt data is conditional on a successful backup (else in-memory only).
- S2. Prune orphan `aerotrack:db:backup:v*` keys not in the index on startup (best effort), so a failed index write cannot
  consume quota forever.
- S3. `onStorage` corrupt/invalid value path: backup is best effort and no `BACKUP_FAILED` is raised; a later write replaces
  the unreadable value. Low risk (another tab wrote it), but mention it in D3.
- S4. Add a Playwright two-page test (WP1.10 or Rafael): page B on a fake newer schema via `page.evaluate`, page A edits,
  assert A is read-only and `aerotrack:db` is byte-identical. Unit tests cover it, a browser test proves the real `storage` event.
- S5. Pre-floor tabs: ADR-0010 S1 (forced update before WP2.2) closes the gap that a long-open pre-floor tab resets data when
  it receives the first migrated value. Reference it in the Rollback floor paragraph.
- S6. State in D5 that `navigator.storage.persist()` result is shown but never used to skip the export prompt on iOS
  (already implied; one sentence).

## Open questions

- Diego/Viktor: choose R1 option (a) or (b), and R3 backup-before-reset or documented unrecoverable reset.
- Wren: final read-only notice string for the UI (R5).

# ADR-0013: Local data safety and schema evolution (migrations, multiple tabs, rollbacks, backup/restore)

Status: Proposed
Date: 2026-12-13   Deciders: owner (OD-7, OD-11 approved 2026-12-13; addendum 2026-12-13 items 1–2: ADR-0013 added to
the Q-5 set, data-loss protection released before the new schema); Viktor (Software Architect, author).
Reviewers (R1): Mateo, Tomasz (reviews `docs/reviews/a2/WP1.2-ADR-0013-{pwa-mobile-engineer,data-modeler}.md`, all
required changes applied in this revision). Implementation: Diego (WP1.6, data layer), Nina (WP1.10, Settings UI).
Related: [ADR-0002](ADR-0002-persistence-localstorage-supabase-deferred.md) (business data stays in `localStorage`),
[ADR-0010](ADR-0010-pwa-caching-update-and-kill-switch.md), [ADR-0011](ADR-0011-external-data-and-multi-currency.md),
[overview](../architecture/overview.md).

Evidence tags as in `docs/README.md`; `[DECIDED OD-n]` = owner brief 2026-12-13. Interview sources:
`docs/interviews/2026-12-12-pwa-mobile-engineer.md` (Mateo §2, §3c-7, decisions 3 and 7),
`…-api-integration-engineer.md` (Ines §4 "Traps" 2 and 4), `…-software-architect.md` (§2.5).

## Context
Business data is a single versioned envelope in `localStorage` key `aerotrack:db`, the **only copy** (ADR-0002, D-3).
ADR-0011 needs schema v2. The current code has three data-loss paths:

1. **Rollback / older build:** `loadState` treats `schemaVersion > SCHEMA_VERSION` as corrupt and **resets to seed**
   (`web/src/data/persistence.ts`), keeping only one `aerotrack:db:backup` copy.
2. **Multiple tabs:** the `storage` listener in `web/src/data/store.ts` runs `loadState(e.newValue)`. A tab on old code
   that sees a migrated v2 value resets its in-memory state to seed; its next edit overwrites the real data (Mateo §2).
3. **Field loss:** `normalizeRecord` keeps only `KNOWN_KEYS`, so an older build that loads and re-saves newer data
   silently drops new fields (Ines trap 1).

Also: `SettingsPage.tsx` exports JSON but has no import, so there is no restore path; an installed iOS web app has a
separate storage container and Safari can evict tab storage `[REPORTED]` (Mateo §1b).

**OD-7** `[DECIDED]`: implement protection against data loss from schema migrations, multiple tabs and rollbacks
**before** the new schema; preserve existing records; provide validated JSON backup and restoration.
**OD-11** `[DECIDED]`: SW recovery never deletes business data, conversation history, generated agents or models.

## Options considered
1. **Forward-compatibility guard + compare-and-set writes + bounded, segregated backups + validated import/export
   through the existing load path**, shipped as a release before any schema bump.
2. Move business data to IndexedDB with transactions (larger change; contradicts "extend, do not rebuild"; still needs
   a version guard).
3. Ship schema v2 and accept the reset risk (rejected by OD-7).

## Decision
**Option 1.** This ADR records the behaviour **as implemented in WP1.6 and its R1 rework** (Diego; `npm run check`
green, 305 tests; `web/src/data/{persistence,store,storage,index,backup}.ts`), including the orchestrator's R1
decisions: whole-session "no backup, no write"; failed migration → read-only `MIGRATION_FAILED`; segregated backup
pools; reset backs up first. Function names and result types are Diego's.

### D1. Store modes
```mermaid
stateDiagram-v2
  [*] --> Loading
  Loading --> Normal: schemaVersion = current, valid
  Loading --> Normal: schemaVersion lower, pre-migration backup written, migration succeeds
  Loading --> NormalBackupOwed: backup could not be written (migrated in memory, no write)
  Loading --> ReadOnlyNewer: schemaVersion > current
  Loading --> ReadOnlyMigrationFailed: migration missing, throws or yields an invalid shape
  Loading --> Normal: truly corrupt (legacy backup first, then reset to demo data)
  NormalBackupOwed --> Normal: backup retry succeeds before a write
  Normal --> ReadOnlyNewer: storage event or pre-write re-read shows a newer schema
  ReadOnlyNewer --> Normal: storage event with data this build can read
  ReadOnlyNewer --> [*]: user reloads (new code loads)
  ReadOnlyMigrationFailed --> [*]: user exports or reloads a fixed build
```
- **ReadOnlyNewer** (notice `READ_ONLY_NEWER_SCHEMA`): the raw stored value is left **byte-identical**; nothing is
  reset, migrated or written; `create`/`update`/`remove`/`transition`/`resetDemoData` reject with `ReadOnlyError` and
  `importBackup` returns `{ok:false, code:'READ_ONLY'}`. A later `storage` event carrying data this build can read
  lifts read-only. When a write is aborted, the in-memory change is rolled back.
- **ReadOnlyMigrationFailed** (notice `MIGRATION_FAILED`): a missing migration step, a throwing migration or an
  invalid shape after migrating never resets; the stored value is untouched, the view is the un-migrated rebuild and
  the store is read-only (same rejections as above). Only **truly corrupt** data (unparseable, wrong envelope) keeps
  the v1 behaviour: back up to `aerotrack:db:backup`, then reset with the `DATA_RESET` notice.
- **Notice wording** (Mateo R1 change 5): `StoreNotice.message` is the technical text (for example "Stored data was
  saved by a newer version of AeroTrack (schema N, this version understands M) …"). The page renders Wren's UI copy:
  "This data was saved by a newer version of AeroTrack. Reload to update." (WP-UX/WP1.10). Wording stays neutral.
- API: `createStore` / `getDefaultStore` return `SafeStore = Store & StoreSafetyApi`; `store.isReadOnly()` is stable
  for `useSyncExternalStore`. Notice kinds: `READ_ONLY_NEWER_SCHEMA`, `MIGRATION_FAILED`, `BACKUP_FAILED`,
  `EXTERNAL_CHANGE_IGNORED` (plus v1 `DATA_RESET`, `RECORDS_DROPPED`, `STORAGE_UNAVAILABLE`).

### D2. Forward-compatibility guard and rollback floor
- `loadState` with `schemaVersion > SCHEMA_VERSION` never resets and never writes.
- **Rollback floor** (statement as implemented, Diego WP1.6 rework): "From the WP1.6 build onward, a build treats
  stored data with schemaVersion greater than its own as read-only and never resets, downgrades or overwrites it; it
  re-checks the stored version before every write. A migration that fails also leaves the data untouched and
  read-only (MIGRATION_FAILED). Before any migration the exact stored bytes are copied to
  `aerotrack:db:backup:v<from>:<iso>`; the newest 3 are kept in a pool that import and reset backups
  (`aerotrack:db:backup:pre:…`) cannot evict. If no backup can be written, no write happens at all, for the whole
  session, until a retry succeeds. Reset demo data and import also back up first (own pool, newest 3). Builds before
  this floor (the current production v1) lack the guard and reset newer data to demo data, keeping only one
  `aerotrack:db:backup` copy. Recovery depends on those backup keys existing in the same browser profile, or on the
  user's own JSON export; so the first schema bump must not ship before the floor is live, and users should export
  before upgrading. Same-version tabs remain last-write-wins."
- **Residual risk of the floor** (Tomasz R1 change 3): a tab still open on a **pre-floor** build when v2 ships resets
  the newer data in memory and overwrites it on its next edit. Its only recovery is the pre-migration backup (which the
  safety pool can no longer evict) or the user's export. Mitigation: the v2 release sets `minClientCommit` to at least
  the floor and is flagged `security: true` (ADR-0010 D3), and How It Works / release notes say "export before
  upgrading".
- The floor commit is the commit containing WP1.6 (recorded at commit group C1); Owen places it in the runbook
  (WP1.7) next to the SW floor (ADR-0010 D5a). Rollbacks beneath the floor must not be done once any client has
  migrated. The A1 site is a different origin with separate storage and is unaffected `[VERIFIED]` (same-origin model).
- **Release ordering** `[DECIDED addendum item 2]`: the guard is released (merged to `main` and deployed on
  `aerotrack-v2`) before any build that raises `SCHEMA_VERSION`. The merge happens only after all required checks pass
  and with the owner's explicit approval; the team never merges.

### D3. Multi-tab safety
- A `storage` event for `aerotrack:db` with a newer schema puts the tab into ReadOnlyNewer: no reset, no write, no
  in-memory replacement with seed. A value with an **older** schema is migrated in memory only (not written).
- A `storage` event whose value is `null` or corrupt: this tab keeps its snapshot, writes nothing and shows
  `EXTERNAL_CHANGE_IGNORED`; the corrupt value is copied to the legacy `aerotrack:db:backup` (best effort, no
  `BACKUP_FAILED`, because another tab wrote it); the tab's next save restores the key from memory. A read-only tab
  stays read-only on `null`.
- **Compare-and-set before every write:** the store re-reads the stored `schemaVersion` immediately before writing; if
  it is newer, the write is aborted, the in-memory change is rolled back and the tab goes ReadOnlyNewer.
- **Known limitation (accepted for A2 by Tomasz in R1):** compare-and-set compares `schemaVersion` only; same-version
  tabs keep v1 last-write-wins (a later save in one tab can overwrite another tab's edit, never the whole dataset).
  Deferred fix, **no schema field needed**: before writing, compare the current stored raw value with the last raw
  value this tab read or wrote, and abort (re-load) on a mismatch.

### D4. Backups: two segregated pools, whole-session "no backup, no write"

| Pool | Keys (index) | Written before | Kept |
|---|---|---|---|
| Pre-migration (`migration`) | `aerotrack:db:backup:v<from>:<iso>` (index `aerotrack:db:backup:index`) | running `MIGRATIONS` (exact stored bytes) | newest 3 |
| Safety (`safety`) | `aerotrack:db:backup:pre:v<from>:<iso>` (index `aerotrack:db:backup:pre:index`) | import and Reset demo data | newest 3 |
| Legacy corruption copy | `aerotrack:db:backup` | reset of truly corrupt data; corrupt `storage` event values | 1 |

- Safety-pool writes **never** evict pre-migration backups, so imports and resets cannot remove the copy the floor
  relies on (Mateo R1 change 1, Tomasz R1 change 3).
- **Quota pressure** (Mateo R1 change 2): a pre-migration write first evicts safety backups, then older pre-migration
  backups, oldest first, and retries; if nothing fits, the result is `BACKUP_FAILED`.
- **No backup, no write — for the whole session** (Tomasz R1 change 1): an owed backup is remembered and retried
  inside `writeRaw` before **every** write (edit, transition, reset, import). If it still fails, the write throws
  `BackupFailedError` (a `StorageError`), the primary value is untouched, and the `BACKUP_FAILED` notice says "Export a
  backup now…". The migrated state is usable in memory only until a retry succeeds.
- Indexes are advisory: if an index write fails, the backup key can become an orphan that is not pruned
  (known limitation; startup pruning of unindexed `aerotrack:db:backup:*` keys is a deferred suggestion).
- `listVersionedBackups(storage, pool = 'migration')`, `writeVersionedBackup(…, pool)`, `BackupPool =
  'migration' | 'safety'`, `MAX_VERSIONED_BACKUPS = 3`. `MIGRATIONS` is injectable in tests.
- No UI lists or restores versioned backups yet (deferred); export/import is the user-facing path.

### D5. Validated export and import
- **Export** (`store.exportBackup()`) envelope: `{app: "aerotrack", kind: "backup", schemaVersion, exportedAt,
  notice: "Educational prototype - synthetic data", data}`. Settings moves to `exportBackup` and drops the "no import"
  wording (WP1.10).
- **Export while read-only** (Mateo R1 change 4): Export stays enabled when mutations are rejected; in ReadOnlyNewer it
  returns the stored newer-schema data **untouched under its own `schemaVersion`** (the safe exit for a stale tab).
  This build cannot re-import that file (`NEWER_SCHEMA`); only a newer build can.
- **Import** (`store.importBackup(text): Promise<ImportResult>`, never throws): `MAX_IMPORT_CHARS = 5_000_000`
  (characters; the effective size is lower because the safety backup and the new primary must fit in the quota
  together, otherwise `STORAGE_FAILED` with nothing changed) → `JSON.parse` → envelope check (`app`, `kind`; a legacy
  v1 export is also accepted) → reject a newer `schemaVersion` → **the same `loadState` validation and migrations** as
  startup → safety backup of the current state → atomic replace. Success returns `{droppedCount, counts,
  fromSchemaVersion, migrated, legacyFormat, safetyBackupKey}`; failures return a UI-safe message with `TOO_LARGE |
  NOT_JSON | BAD_ENVELOPE | WRONG_KIND | NEWER_SCHEMA | INVALID_DATA | READ_ONLY | BACKUP_FAILED | STORAGE_FAILED`.
  The stored data is unchanged on any rejection (a safety backup written before a failed `STORAGE_FAILED` write
  remains).
- Imported content is untrusted (SEC-04/05, TA-LD-03): only `KNOWN_KEYS` survive (`__proto__`/`constructor` keys
  tested), nothing is executed or rendered as HTML. This supersedes A1 SEC-11 "no import" (threat model §7.7, row
  SEC-11).
- UI (WP1.10, Nina; Wren specs): confirm dialog with counts, the read-only notice, a `navigator.storage.persist()`
  request and status line. The `persist()` result is shown but never used to skip the "export" advice. iOS install
  guidance says "export first" (ADR-0010 D6).

### D6. What recovery and resets may touch (OD-11)

| Store | SW update / kill switch (ADR-0010) | "Reset demo data" | Import |
|---|---|---|---|
| `aerotrack:db` (business data) | never | replaced by seed **after a safety backup**; refused with `BackupFailedError` if the backup fails (Mateo R1 change 3) | replaced after a safety backup |
| `aerotrack:db:backup*` | never | safety pool gains one; pre-migration pool untouched | same |
| `aerotrack:ai-chats`, `aerotrack:custom-agents` | never | never | never |
| `aerotrack:theme` | never | never | never |
| External-data cache key (ADR-0011) | never | never | never |
| Cache API `aerotrack-local-models-v1` | never | never | never |
| Supabase session (supabase-js storage) | never | never | never |

`Clear-Site-Data: "storage"` is never sent (ADR-0010 D5). The WP1.10 reset dialog states that a backup is taken first
and offers "Export first"; on `BackupFailedError` it shows the message and offers export.

## Rationale
- The guard turns "newer data" and "failed migration" from reset cases into visible read-only states, which removes the
  loss paths with small changes in `persistence.ts` and `store.ts`. Option 2 would still need the same guard.
- Reusing `loadState` for import gives one tested validation path for startup, migration and restore.
- Segregated, bounded pools keep the migration recovery copy safe from routine imports and resets without unbounded
  quota use.

## Consequences
- Positive: at or above the floor, rollbacks, stale tabs, failed migrations and failed imports cannot destroy records;
  every destructive user action (reset, import) is preceded by a backup; users get a real backup/restore path.
- Negative: a stale tab is read-only until reloaded; backups consume quota (capped at 3 + 3 + 1); Safari/iOS eviction
  is mitigated only by export and `persist()`; same-version last-write-wins remains.
- Done: WP1.6 and rework (305 tests incl. byte-identical newer-schema load, storage-event cases, compare-and-set,
  segregated pools with 4 imports keeping the pre-migration copy, quota order, reset backup, read-only negatives,
  import round-trip and rejections).
- Follow-up: WP1.10 (UI); WP2.2 (first real migration, only after this floor is live, released per ADR-0010 D3);
  runbook floor entry (Owen, WP1.7); Playwright two-page newer-schema test (Rafael, WP6.1). Deferred: same-version
  raw-value compare, restore-from-versioned-backup UI, orphan backup pruning, rejecting an import that drops all
  records.

## Compliance/security notes
- Threat coverage (`docs/security/threat-model.md` §7.5.8): TA-LD-01 (D2, D3), TA-LD-02 (D1 `MIGRATION_FAILED`, D4),
  TA-LD-03 (D5), TA-LD-04 (D6), TA-LD-05 (RR-3, advisory integrity). A1 SEC-11 amended per threat model §7.7.
- Data remains synthetic; import does not validate regulatory content and labels stay neutral.
- `localStorage` is user-editable; integrity claims stay advisory (ADR-0002). No secrets are stored in these keys.

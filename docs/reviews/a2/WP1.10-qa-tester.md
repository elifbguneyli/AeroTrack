# WP1.10 peer review (Rafael, QA) — data-safety UI

Verdict: ACCEPT WITH REQUIRED CHANGES (test gaps only; no product defects found).
Ran `npx vitest run src/pages/SettingsPage.test.tsx`: 11/11 pass.

## Checklist
| # | Check | Result |
|---|---|---|
| 1 | 9 ImportErrorCode values map to UI-safe text | PASS in code: `Record<ImportErrorCode,string>` (SettingsPage.tsx:17-27) is compile-time exhaustive, and the UI shows the mapped text, not the raw `result.message`. Only 4 of 9 codes are tested (see R2). |
| 2 | Failed import never changes data | PASS. The store returns before `writeRaw` on every error path, and the write is one `setItem`. The test asserts `getSnapshot()` identity, but only for 4 codes. |
| 3 | Read-only: import and reset disabled, export enabled, banner not dismissible, role=alert | PASS in code (SettingsPage.tsx:149,151; DataSafetyNotice.tsx:20-34 has no Dismiss in the read-only branch). Test is weak (R3). |
| 4 | Backup failure on reset is visible | PASS. `role="alert"` plus an "Export backup now" button (SettingsPage.tsx:154-158), a toast, and a banner for the BACKUP_FAILED notice. |
| 5 | Accessibility | PASS. The hidden file input has aria-label; ConfirmDialog is `alertdialog` with Cancel focused by default; buttons have names; result region uses status/alert. |
| 6 | Neutral wording | PASS. No airworthy / serviceable / approved wording; messages are purely about data handling. |
| 7 | Test quality | Partial. See required changes. |

## Required changes
1. SettingsPage.test.tsx:76-79 is vacuous. It is titled "reports unsupported storage API gracefully" but only asserts that `storage-status` exists. Either stub `navigator.storage` as undefined and assert "Storage status is not available in this browser.", or delete the test and say so. Do not keep a test that cannot fail.
2. SettingsPage.test.tsx:30-43 covers only NOT_JSON, BAD_ENVELOPE/INVALID_DATA (loose regex `not an AeroTrack backup|no valid`), WRONG_KIND and NEWER_SCHEMA. Add an `it.each` over all 9 codes. Spy on `store.importBackup` to return `{ok:false, code, message:'RAW-INTERNAL'}`, then assert the exact `IMPORT_MESSAGES` text and that "RAW-INTERNAL" is never rendered. This covers TOO_LARGE, INVALID_DATA, READ_ONLY, BACKUP_FAILED and STORAGE_FAILED (the real 5 MB+ and failing-storage cases are optional). Replace the regex alternation at line 32 with one exact expected message per input.
3. SettingsPage.test.tsx:95-98 locates the banner with `document.querySelector('.store-notice')`. Use `screen.getByRole('alert')` and assert `within(banner).queryByRole('button', {name:/dismiss/i})` is null. Also assert that the banner is still present after a rerender or click, so "cannot be dismissed" and "role=alert" are actually tested.
4. There is no test for the BACKUP_FAILED notice banner in DataSafetyNotice.tsx:36-45. It should be role=alert, link to /settings, and be dismissible. Add one test that injects a notice, or a DataSafetyNotice.test.tsx.
5. SettingsPage.test.tsx:66-74 mocks `resetDemoData` to reject, so it cannot show that data stays unchanged. Add `expect(store.getSnapshot()).toBe(before)`. Also assert `role="alert"` on the error message (`getByRole('alert')`) rather than `getAllByText(...).length > 0`.

## Advisory (not blocking)
- SettingsPage.tsx:105-113: a FileReader failure is reported as NOT_JSON ("not a valid JSON file"), which is misleading. Prefer a dedicated "The file could not be read" message.
- No focus management after the import dialog closes or when the result appears. The alert/status roles announce it, so this is acceptable, but consider moving focus to the result region.
- Settings is missing a test that Export works in read-only mode, i.e. that it calls `exportBackup` and does not throw.

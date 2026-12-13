# Review WP1.5 (Zara): threat model §7, findings register, go/no-go gate — Software Architect

Reviewer: Viktor (Software Architect) · Wave: R1 · Date: 2026-12-13
Reviewed: [`docs/security/threat-model.md`](../../security/threat-model.md) §7,
[`docs/security/a2-findings-register.md`](../../security/a2-findings-register.md),
[`docs/security/a2-go-no-go-gate.md`](../../security/a2-go-no-go-gate.md).
Checked against: [ADR-0008](../../decisions/ADR-0008-auth-roles-mfa-and-previews.md),
[ADR-0009](../../decisions/ADR-0009-netlify-functions-secrets-and-fail-closed.md),
[ADR-0010](../../decisions/ADR-0010-pwa-caching-update-and-kill-switch.md),
[ADR-0011](../../decisions/ADR-0011-external-data-and-multi-currency.md),
[ADR-0013](../../decisions/ADR-0013-local-data-safety-schema-evolution.md), plan §1 and §5.

## Verdict: ACCEPT WITH REQUIRED CHANGES

Sound, well-structured and at design level only. The six Highs each have a closing WP that exists in the plan and a
named test; nothing contradicts the architecture's direction. Five places state a mechanism or a test that differs
from what ADR-0008/0009/0010/0013 decide; left as is, they would make WP3.2, WP4.1 and WP6.2 test the wrong thing.

## Citability (asked by Zara)

**Confirmed:** the `TA-<AREA>-nn` IDs are unique, grouped by area under stable headings (§7.5.1–§7.5.8), and §7.7 is a
single table keyed by A1 `SEC-nn`, so ADRs can cite them. I will cite them as follows once RC-1..RC-6 are in:
ADR-0009 → TA-FN-01..08, TA-AUTH-05/06/07; ADR-0010 → TA-SW-01..05, TA-LD-04, §7.7 SEC-12/SEC-13;
ADR-0011 → TA-EXT-01..05; ADR-0013 → TA-LD-01..04, §7.7 SEC-11. Precondition: RC-7 (stable-ID rule).

## Closing WPs against the plan

All closing WPs cited in the register (WP1.3, 1.4, 1.7, 1.8, 1.9, 1.11, 2.1, 2.3, 2.6, 3.1, 3.2, 4.1, 5.1, 5.2, 5.3,
6.2, 6.6, owner P-0/P-A/P-B/P-C) exist in plan §1/§5 with matching file scopes. High mapping matches the plan:
A2-S-01 → WP5.3 (+5.2, 1.8, P-B); A2-S-02 → WP1.11 + P-0; A2-S-03 → WP1.4 → 1.9 + 1.7; A2-S-04 → WP1.8 + 5.1;
A2-S-05 → WP1.4 → 5.2; A2-S-06 → WP1.4 → 1.8. No gaps.

## Required changes

1. **SW kill-switch rehearsal location** — register A2-S-11 "Live" part and gate **Item 8**, last row ("Kill-switch
   rehearsal on a preview build"): contradicts ADR-0010 D2/D5 — the service worker registers on the production
   hostname only, so Deploy Previews have no SW to kill. Change to "kill-switch rehearsal on a **local production
   build** (`vite preview`, SW enabled for the test) per ADR-0010 D5" and move it to the mocked/local column; keep
   update prompt and offline on Android Chrome and iPhone Safari as the live (P-C) part.
2. **"Off production → 503" mechanism** — TA-FN-02, A2-S-10 verification test ("non-production context → 503") and
   gate **Item 2** row "503 when secrets are absent, off production, or with the kill switch off": ADR-0009 D3 step 2
   fails closed on **absent production-only configuration** (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`,
   `ALLOWED_ORIGIN`), not on a runtime context check. Reword the test to "function with the Deploy-Preview
   environment (production-only variables absent) → `503 not_configured`; kill switch off → `503 pipeline_disabled`",
   so WP3.2 does not build an unspecified `CONTEXT` check.
3. **TA-FN-03 scope** — "Token replay from a hostile page or preview" with residual Low: the exact-Origin check and
   missing CORS stop **browser-originated** calls only; ADR-0009 D3 step 3 and ADR-0008 (c) item 4 state that a
   replay from an attacker's server is not stopped. Narrow the threat to "from a hostile web page or a preview page"
   and add "server-side replay of a stolen token: see TA-AUTH-04 / RR-6".
4. **Token lifetime is decided** — TA-AUTH-04 controls, RR-6 compensating controls and §7.9: replace "short
   access-token lifetime `[NEEDS VERIFICATION]`" with "access-token expiry 900 s (ADR-0008 (a); owner guide §3;
   verified at P-A)". In §7.9, mark "Default Supabase access-token lifetime" as resolved by ADR-0008 (a), and point
   "How supabase-js exposes a verified `aal`" to ADR-0008 (a) (`getClaims` with in-house decode fallback; live check
   at P-A).
5. **§7.7 SEC-11 row** — A1 SEC-11 states v2 import conditions "≤ 1 MB, preview + confirm, replace not merge".
   ADR-0013 and `web/src/data/backup.ts` set `MAX_IMPORT_CHARS = 5_000_000`. State explicitly that the A1 v2
   conditions are **superseded** by ADR-0013: 5,000,000-character cap, envelope and kind check, newer schema rejected,
   same `loadState` validation and migrations, safety backup first, atomic replace, confirm step in the UI (WP1.10).
   Cite ADR-0013, not only OD-7; otherwise the 1 MB figure can be cited against an accepted ADR.
6. **Gate Item 2, `aal` rows** — align with the ADR-0008 (a) action table: functions in scope are `me`, `proposals`
   (create/list/**read**/approve/reject), `proposal-commit`, `proposal-merge`, `agent-prs`; `aal1` accepted for `me`,
   proposals create/list/read/reject and `agent-prs`; `aal2` required for approve, commit and merge, refused with
   `403` problem+json `code: "aal2_required"`. The current row ("aal1 allowed for `me`, propose and list") would fail
   a correct implementation of reject, read and `agent-prs`.
7. **Stable-ID rule** — add one sentence to the §7 preamble and register §1: "TA-* and A2-S-* IDs are stable: never
   renumbered or reused; a withdrawn entry stays with status Retired." This is what makes them safe to cite from
   accepted ADRs.

## Optional suggestions

- §7.7 SEC-12: add "and, only under RR-8, the pinned jsDelivr LiteRT path" so the network list stays exhaustive in
  both ADR-0014 outcomes.
- §7.1 "Server data": cite ADR-0008 (e) / ADR-0009 D5 for `app_settings` (D-3 lists four tables).
- Register A2-S-05 / gate Item 5 use `STALE`; ADR-0009 D4 error code is `stale` (the state name may be upper case in
  ADR-0012). Say which one the test asserts.
- Gate Item 11 / A2-S-19: once I amend ADR-0009 D7 to count denied authenticated calls, add a test that a viewer
  flooding a privileged function is rate-limited (`429`) and bounded in audit rows.
- Register A2-S-09: note that `agent_proposals` is created in migration `0002` (WP5.2; decision in my WP1.3 review),
  so its RLS tests run at P-B, not P-A.

## Open questions

- None blocking. Follow-up on my side: cite the TA-* IDs and §7.7 rows in ADR-0009/0010/0011/0013 after RC-1..RC-7,
  and the ADR-0009 D7 amendment above (Zara reviews).

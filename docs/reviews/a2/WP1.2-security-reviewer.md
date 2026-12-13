# R1 security review: WP1.2, ADR-0009 (Netlify Functions, secrets, fail closed)

Reviewer: Zara (Security Engineer, security veto) · Date: 2026-12-13 · Author: Viktor
Reviewed: [`ADR-0009`](../../decisions/ADR-0009-netlify-functions-secrets-and-fail-closed.md); [`overview.md`](../../architecture/overview.md)
§4 trust boundaries (skimmed for consistency). Checked against the
[findings register](../../security/a2-findings-register.md) and the [go/no-go gate](../../security/a2-go-no-go-gate.md).
This is a design-level review. No code exists yet and nothing was executed.

## Verdict: **ACCEPT WITH REQUIRED CHANGES**

There are no Critical or High findings. ADR-0009 implements the security controls I asked for in the interview:
- fail closed on missing configuration;
- production-only secrets;
- the role is re-read from the database on every call;
- approve, commit and merge require `aal2`;
- no CORS headers;
- audit is insert-only, and 401s are written only to function logs;
- GitHub owner and repository are code constants.

ADR-0009 addresses A2-S-10 and A2-S-19 at design level, and it supports A2-S-09 together with ADR-0008. The four
required changes below tighten exact semantics that the WP3.2 implementation and tests will depend on. The overview's
trust-boundary table (§4, row 2) and its sequence diagram match the ADR.

## Ruling 1: Origin fallback (`Sec-Fetch-Site: same-origin` when `Origin` is absent)

**Accepted, but only in a narrower form** (required change 1).

- **Why a fallback is needed.** Under the Fetch Standard, browsers omit `Origin` on same-origin `GET`/`HEAD` requests
  `[INDUSTRY PRACTICE]`. `me`, list, read and `agent-prs` are `GET`s, so a strict "Origin must be present" rule would
  break them.
- **Why the fallback is sound.** `Sec-Fetch-Site` is a forbidden request header, so page script cannot set or change
  it `[INDUSTRY PRACTICE]`. The netlify.app domain is on the Public Suffix List. A `deploy-preview-*--aerotrack-v2`
  page therefore reaches production as `cross-site`, not `same-origin` `[INDUSTRY PRACTICE]`. Typing the URL in the
  address bar sends `none`. Browsers without Fetch Metadata fail closed, which affects availability only.
- **Limits.**
  - Like the Origin check itself, this is only a browser-side layer. A non-browser attacker can forge both headers.
    ADR-0009 already says this correctly; the real controls are the token, the role re-read and `aal2`.
  - The fallback must never apply to state-changing methods. As written, D3 step 3 does not restrict it by method.
- Browser behaviour stays `[NEEDS VERIFICATION]` until the P-A real-browser check, as the ADR says.

## Ruling 2: Kill-switch semantics (D5)

**Accepted, with one required clarification** (required change 2). The design is right:
- the pipeline needs env default-deny **and** the DB flag;
- the flag is read on every call with no cache;
- a missing row or a read error means disabled;
- `me`, list and read stay available during an incident.

ADR-0008 revokes writes on `app_settings` from `service_role`. So even a leaked secret key cannot re-enable the
pipeline, and the switch stays effective in the worst incident. That is a strong property and should be kept.

The open point is the value comparison. `app_settings.value` is `jsonb`. If a jsonb string `"false"` (or `"true"`) is
ever stored, a truthiness check in JS treats the non-empty string `"false"` as enabled. The env flag already uses an
exact string compare; the DB flag needs the same exactness.

## Findings

| ID | Sev | Location | Scenario | Recommendation | Status |
|---|---|---|---|---|---|
| ZR-1.2-01 | Medium | ADR-0009 D3 step 3 | The fallback is not limited to safe methods. A future `POST` without `Origin` that carries `Sec-Fetch-Site: same-origin` would pass, and `Origin: null` (sandboxed or opaque contexts) has no stated handling. The Origin layer then becomes weaker than the interview rule (A2-S-10) | Required change 1 | Open |
| ZR-1.2-02 | Medium | ADR-0009 D5 | A jsonb string `"false"` read with a truthiness check enables the pipeline. The kill switch fails open in exactly the incident it exists for | Required change 2 | Open |
| ZR-1.2-03 | Low | ADR-0009 D6, D7, D3 diagram (F→X403 "audited") | Open sign-up gives anyone a confirmed `viewer` account. Every viewer `403` writes an audit row, and D7 rate-limits only write actions, which happen after the role check. A scripted viewer can therefore fill `audit_events`. This is the amplification A2-S-19 is meant to close, moved from 401 to 403 | Required change 3 | Open |
| ZR-1.2-04 | Low | ADR-0009 D3 step 6, D4 | The step-up code is referenced only as "the ADR-0008 step-up code". The `mfa` extension member is not in the D4 error shape, and D4 says responses carry only the listed fields. WP3.0 and WP3.2 could diverge | Required change 4 | Open |
| ZR-1.2-05 | Low | Cross-document: owner guide step 14 #5 | The guide expects `401` when `/me` is opened in the address bar. Under D3 the Origin check runs before auth, and an address-bar request has no Origin and `Sec-Fetch-Site: none`, so the result is `403 origin_rejected` | Fixed in WP1.3 (see that review, required change 4). No change to ADR-0009 | Open |

## Required changes (ADR-0009)

1. **D3 step 3 (Origin allowlist): replace the bullets with these exact rules.**
   - (a) Any method other than `GET`/`HEAD` must carry `Origin` exactly equal to `ALLOWED_ORIGIN`. A missing `Origin`
     is rejected.
   - (b) For `GET`/`HEAD` with no `Origin` header, accept only `Sec-Fetch-Site` exactly equal to `same-origin`.
     `same-site`, `cross-site`, `none` or a missing header is rejected.
   - (c) The literal value `Origin: null` is a present, non-matching Origin, so it is rejected. It is never treated as
     absent.
   - (d) `GET` handlers are side-effect free: no state change and no GitHub write.
   - (e) Rejection returns `403 origin_rejected`.
   - Add these cases to the WP3.2 follow-up list in *Consequences*: `POST` without `Origin` plus
     `Sec-Fetch-Site: same-origin` → 403; `Origin: null` → 403; `GET` with `Sec-Fetch-Site: none` → 403; `GET` with
     `same-site` → 403; `GET` same-origin without `Origin` → passes to auth.
2. **D5 (kill switch): define the exact DB value.** Enabled only if `value` is the jsonb boolean `true`. Compare in
   SQL (`value = 'true'::jsonb`) or with `=== true` on the parsed value. A string `"true"`, `1`, `null`, a missing
   row, a duplicate or a read error all mean disabled. Add a WP3.2 unit test for the strings `"true"` and `"false"`
   (both disabled), and state that P-B enables the switch with `value = 'true'::jsonb`. The owner guide's disable
   statement already uses `'false'::jsonb`.
3. **D6 and D7 (audit and rate limit): bound the rows that authenticated denials can create.**
   - Extend D7 so the per-user limit also counts denied privileged calls (`403 forbidden`,
     `aal2_required`). Origin rejections happen before auth and are never written to the DB.
   - Once a user exceeds a denial cap (default 10 per 10 minutes `[ASSUMPTION]`, final value in WP3.0), further
     denials go to function logs only. D6's statement that "every authenticated privileged call's decision" is
     written must then carry this exception.
   - Add a WP3.2 test: the 11th viewer `403` in the window writes no DB row.
4. **D4 (error model): name the step-up code and its extension.** Add `aal2_required` (403) to the code list. Add the
   optional member `mfa: "enroll" | "verify"`, allowed only on that code, to the problem+json shape. Replace "the
   ADR-0008 step-up code" in D3 step 6 and in the diagram node X403m with `aal2_required`.

## Optional suggestions

- O-1 (D5): Audit `503 pipeline_disabled` for authenticated `super_admin` calls, within the ZR-1.2-03 cap. During an
  incident, the attempts themselves are evidence.
- O-2 (D5): In `proposal-commit`, re-read the kill switch immediately before opening the PR. In `proposal-merge`,
  re-read it immediately before the merge call. That way a flip during a serial-write sequence stops the irreversible
  step.
- O-3 (D5, runbook): Before re-enabling, the owner reviews proposals that are `APPROVED` but not committed, or
  ADR-0012 invalidates approvals older than the last disable. Owen and Arjun can place this.
- O-4 (D3): When `Origin` matches and `Sec-Fetch-Site` is present, also require it to be `same-origin`. This is cheap
  defence in depth.
- O-5 (D3 step 2): Add a defence-in-depth runtime check of the deploy context (for example Netlify's `CONTEXT` variable,
  if available to functions at runtime `[NEEDS VERIFICATION]`) against an accidental "all contexts" setting. It does
  not stop a malicious PR (PR code can remove it). Configuration stays the control.
- O-6 (D3): Run a cheap per-user rate check before body validation, so repeated invalid bodies cannot drive unbounded
  `getUser` and role reads.

## Effect on my register (I apply this after acceptance; not edited in this review)

- A2-S-10 test text becomes "wrong `Origin`, or missing `Origin` on non-GET, rejected; same-origin GET via
  `Sec-Fetch-Site` accepted".
- A2-S-19 test gains the denial-cap case from required change 3.
- Gate item 12 gains the jsonb-string cases from required change 2.

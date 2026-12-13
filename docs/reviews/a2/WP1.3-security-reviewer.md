# R1 security review: WP1.3, ADR-0008 and owner setup guide (Supabase, Google)

Reviewer: Zara (Security Engineer, security veto) · Date: 2026-12-13 · Author: Sienna
Reviewed: [`ADR-0008`](../../decisions/ADR-0008-auth-roles-mfa-and-previews.md);
[`owner-setup-supabase-google.md`](../../devops/owner-setup-supabase-google.md). Checked against
[ADR-0009](../../decisions/ADR-0009-netlify-functions-secrets-and-fail-closed.md), the
[findings register](../../security/a2-findings-register.md) and the [go/no-go gate](../../security/a2-go-no-go-gate.md).
This is a design-level review. Nothing was executed against Supabase.

## Verdict: **ACCEPT WITH REQUIRED CHANGES**

There are no Critical or High findings. The database design goes further than my interview outline in two useful ways:
- a guard trigger on `user_roles`;
- `service_role` write revokes on `user_roles` and `app_settings`.

The `aal` handling is sound. `getUser` runs first, then `aal` is read only from that same verified token string, and
the decode fallback is safe for the same reason. The role check runs before the `aal` check, and any `aal`, role or
user id sent by the client is ignored.

The guide keeps every secret dashboard-to-dashboard (A2-S-13) and needs no credential from the team. The required
changes correct two security claims that the owner will rely on in an incident or when accepting a risk (G-1, G-2).
They also tighten one preview control and fix two guide steps.

## Rulings on Sienna's deviations from my outline

| # | Deviation | Ruling | Reason |
|---|---|---|---|
| 1 | No `super_admin` read policies on `agent_proposals` or `audit_events` | **Accepted** | Deny by default is stricter. Every read goes through functions that re-read the role. Gate item 3 ("viewer cannot read") stays testable. Any later client read gets its own reviewed migration, as the ADR says |
| 2 | `VITE_SUPABASE_*` in the production context only | **Accepted** | Enforces OD-14 and owner addendum item 3 by configuration. Supersedes the "Builds, all contexts" row in my interview §3. Gate item 1 already says production only |
| 3 | `user_roles_writer_guard` trigger plus the unique `super_admin` index | **Accepted** | It closes the shortest path from a leaked key to `super_admin` (direct PostgREST writes). Conditions: G-5 (P-A deletion check). The `current_user` role names stay `[NEEDS VERIFICATION]`, and the guide's "report, don't drop" instruction is correct. The unique index rules out a second admin, which is consistent with RR-2 |
| 4 | Preview phishing residual rated **Low**, for SD-12 | **Accepted as Low, conditionally** | The attack needs the owner to enter credentials on a preview URL, which demo mode makes visibly abnormal. Conditions: G-2 (honest statement of what `aal2` and 900 s do not stop) and G-3 (fork previews require approval). Impact if it happens is High: a phished TOTP code gives an `aal2` session plus a refresh token. So the rating rests on likelihood, and the residual statement must say so. I will add this to register §5 as RR-10 |
| 5 | Error codes | **Aligned** | `403` with `code: "aal2_required"` and `mfa: "enroll"/"verify"`; a viewer gets `403 forbidden` first; a `claims.sub` mismatch gives `401 auth_required`; denials are audited. This matches ADR-0009 D3 and D6. ADR-0009 D4 must name the code (WP1.2 review, required change 4) |

## Findings

| ID | Sev | Location | Scenario | Recommendation | Status |
|---|---|---|---|---|---|
| G-1 | Medium | ADR-0008 *Rationale* ("Triggers are the only layer that binds `service_role` … shortest path"), *Consequences* ("no self-escalation path even with the secret key"); guide step 15.5 ("A leaked key still cannot change roles … but it can read the auth tables") | A leaked secret key cannot write `user_roles` or `audit_events`. It can still use the Auth admin API to take over the existing `super_admin` account: set a password or email, generate a sign-in link, or delete MFA factors and enrol a new one to reach `aal2` `[INDUSTRY PRACTICE: supabase-js auth.admin methods require the secret key]`. The docs understate the impact of a Critical asset (threat model B2). The owner's incident steps would then miss account takeover | Required changes 1 and 2 | Open |
| G-2 | Low | ADR-0008 (a) *Token lifetime*; (c) residual risk, mitigations (2) and (3) | A stolen or phished session includes the refresh token, which supabase-js stores in localStorage. The 900 s expiry limits only a leaked access token on its own; a full session lives until sign-out or revocation. A TOTP code typed on a phishing preview gives the attacker `aal2`, so `aal2` stops only `aal1`-only captures. The owner would be accepting SD-12 on an overstated basis | Required change 3 | Open |
| G-3 | Low | ADR-0008 (c) mitigation (6); guide step 10 ("Require approval (or 'deploy without sensitive variables')") | "Deploy without sensitive variables" still builds fork-PR code and publishes it at a `deploy-preview-*--aerotrack-v2` URL. That is exactly the credible phishing host the residual risk is about. Only approval-gating stops unreviewed fork code from being published `[NEEDS VERIFICATION]` of Netlify's option names | Required change 4 | Open |
| G-4 | Low | Guide step 14, check #5 | The guide expects `401` for `/.netlify/functions/me` typed in the address bar. Under ADR-0009 D3, Origin is checked before auth, and an address-bar request has no `Origin` and `Sec-Fetch-Site: none`, so the result is `403 origin_rejected`. The owner would report a false failure | Required change 5 | Open |
| G-5 | Low | ADR-0008 (e) guard trigger row ("verified at P-A by deleting a synthetic test user"); guide step 12 | The ADR's verification step does not appear in the guide. If FK cascades from `auth.users` do not run as `postgres`, the guard blocks every user deletion, including bot clean-up and account removal, and nobody would notice until it is needed | Required change 6 | Open |

## Required changes

1. **ADR-0008, *Rationale* bullet 2 and *Consequences* "Positive".** Replace "no self-escalation path even with the
   secret key" with wording equivalent to this: "the secret key cannot write `user_roles`, `app_settings` or audit
   history directly. It can still take over accounts through the Auth admin API (password, email, sign-in links, MFA
   factors), so a leaked secret key is a full compromise of the `super_admin` account. The kill switch stays
   effective because `service_role` cannot write `app_settings`."
2. **Guide step 15.5 (secret key leaked).** Correct the sentence about what a leaked key can do (see G-1). Order the
   steps as follows:
   - (i) kill switch off (15.1) first;
   - (ii) create a new secret key, put it in Netlify, redeploy, delete the old key;
   - (iii) sign out all sessions of every user (15.3);
   - (iv) check that the owner account's email and MFA factors are unchanged, and re-enrol if not;
   - (v) review the Auth audit log and `role_changed` rows;
   - (vi) tell Zara before the pipeline is re-enabled.
3. **ADR-0008 (a) *Token lifetime* and (c) residual-risk paragraph.** State the following:
   - 900 s bounds only a leaked access token on its own.
   - A captured session (access and refresh token) stays valid until sign-out or session revocation.
   - A TOTP code entered on a phishing page yields an `aal2` session.
   - Mitigation (2) therefore covers only `aal1` captures. The real controls are: never sign in on a preview, demo mode
     making any sign-in form abnormal, fork previews approval-gated, and global sign-out plus the kill switch as
     recovery.
   - Keep the Low rating with this rationale.
4. **ADR-0008 (c) mitigation (6) and guide step 10, last paragraph.** Make "**Require approval** for Deploy Previews
   from forked repositories" the only accepted setting. Remove the "deploy without sensitive variables" alternative.
   Add: "Do not approve a fork preview without reading the PR first." Keep `[NEEDS VERIFICATION]` on the label. In the
   guide's "What the team needs back", add the chosen setting (non-secret).
5. **Guide step 14, check #5.** Change the expected result to "`403` JSON with `code: origin_rejected`, no data". Add
   one line explaining that a sign-in-free `401` is tested by the mocked authz matrix.
6. **Guide step 12: add a step 12.7 (after the self-escalation check).** Delete the second viewer-only test account in
   Authentication → Users. Expect success, and expect its `user_roles` and `profiles` rows to be gone
   (`select count(*) … where user_id = '<test-uid>'` → 0). If the delete fails with the guard-trigger message, report
   it as a blocker for WP3.1. Add the result to "What the team needs back".

## Optional suggestions

- O-1 (ADR-0008 (d); guide steps 4 and 5.6): ADR-0008 (c) and ADR-0009 D3 put local auth testing on a separate dev
  Supabase project. Drop `http://localhost:5173/auth/callback` from the **production** project's redirect list, and
  drop `http://localhost:5173` from the production Google client. List them only in the dev project, which is least
  privilege. If kept, gate item 4 already tolerates it.
- O-2 (ADR-0008 (e)): `is_super_admin()` is unused in v1 and becomes a callable RPC for `authenticated`. Either defer
  it to the first policy that needs it, or keep it with a SQL test confirming that it returns only the caller's own
  status.
- O-3 (WP3.1 SQL tests): Add a catalog check that no `SECURITY DEFINER` function other than `handle_new_user` and
  `log_role_change` references `user_roles` in its body. This keeps the guard's `current_user` exception from being
  widened silently.
- O-4 (guide step 3): If the plan offers session time-box or inactivity timeout `[NEEDS VERIFICATION]`, set a short
  value for this single-owner project. It would partly bound the G-2 refresh-token window.
- O-5 (ADR-0008 (a)): A phishing-resistant factor (WebAuthn or passkeys, if Supabase MFA supports it
  `[NEEDS VERIFICATION]`) would remove the G-2 real-time phishing path. This is a later improvement, not A2 scope.

## Effect on my register (I apply this after acceptance; not edited in this review)

- Add RR-10 "Preview-hosted phishing of the owner's credentials (Low; impact High, likelihood low)", with compensating
  controls from required changes 3 and 4.
- A2-S-09 and A2-S-10 remain Open until WP3.1/WP3.2 tests and P-A.
- Threat model B2 note: secret key leak = account takeover via the admin API.

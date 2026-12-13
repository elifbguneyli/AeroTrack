# WP-4 client security review: Agent Console "Propose a change" (Zara, 2026-12-13)

Scope (reduced MVP, real defects only): uncommitted `web/src/agentChanges/{api.ts, proposalPrompt.ts, diff.ts, useDeployStatus.ts, ProposeChangePanel.tsx}` plus tests, and the edits to `web/src/pages/AgentConsolePage.tsx` and `web/src/styles/agents.css`. Server half (3a7349e) was approved earlier. Tests: `npx vitest run src/agentChanges`, 2 files, 21/21 passed.

**Verdict: APPROVED. 0 Critical, 0 High, 0 Medium. No required changes.**

| Essential | Result | Evidence |
|---|---|---|
| Model output untrusted (LLM05) | Pass | `ProposeChangePanel.tsx:156` uses shared `validateProposal`, which rejects fences, prose, extra keys and bidi/invisible characters and never repairs. Failures shown at :271-274. Raw output, summary and rationale are React text only (:268, :282-283). No `innerHTML`, `eval` or `new Function` in the scope. |
| Diff is plain text | Pass | `diff.ts` computes the diff in code. `DiffView` renders `formatRow` strings in `<pre>` (:73-77). The diff shows server results, and approval is hidden on any local/server mismatch (:171-176, :294). |
| Gemma only | Pass | `requireProposalEngine` runs right before `ai.generate` (:151). It needs ready + `gemma-4-e2b` + WebGPU + a verified integrity marker, so Qwen and unverified models are refused (`ai/integrity.ts:286-297`). |
| super_admin, server authoritative | Pass | UI gate at :89-93 is a hint only. Every function re-checks the role (approved server review). |
| Step-up for approve/reject/commit/merge | Pass | `api.ts:152,156,176` set `privileged=true`, so the call goes through `useStepUp` (`auth/mfa.ts:42-56`: prompts before the call when aal != aal2, retries once on `aal2_required`). Reject also uses `decide` (:307). |
| No token or secret stored or logged | Pass | The token is read per call from `getSession()` (:109-112) and sent only as a Bearer header. No storage writes and no `console.*` in the scope. |
| Links only to github.com | Pass | `safePrUrl` (`api.ts:82-85`) is anchored to `https://github.com/<owner>/<repo>/pull/<n>`. The link uses `rel="noopener noreferrer"` (:319). There are no other links. |
| Deploy confirmation never false | Pass | `useDeployStatus.ts:412` reports "deployed" only when `/version.json` commit === mergeSha and context === production. A stale result is discarded (:438). "newer" and "timeout" say that nothing was confirmed. |
| Prompt leaks nothing beyond target | Pass | `proposalPrompt.ts` sends only the request (max 500 characters), the path, the 7-character SHA and the target file text (max 12k, fenced, rules restated after it, LLM01). No business data, tokens or other files. |

Non-blocking note (no action required): `ai.generate` does not assert the model ID itself. It relies on the check at :151, which runs in the same tick. If the provider later allows engine switching during recovery, add a model-ID assertion there.

Required changes: none.

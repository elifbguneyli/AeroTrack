# Review WP1.8 (Arjun): shared agent-change policy module — Security Engineer

Reviewer: Zara (release veto) · Date: 2026-12-13 · Single reviewer · Educational prototype, synthetic data only.
Reviewed: `web/shared/agentPolicy.mjs`, `agentPolicy.d.mts`, `agentPolicy.test.ts`, `web/tsconfig.app.json`, against ADR-0012 §2–§4, §6, §11, my WP1.4 review, gate rows A2-S-04/05/06 and the §9.5 abuse set.
Evidence: `npx vitest run shared/agentPolicy.test.ts` → 166/166 pass. Scratch probes (Node, no network) reproduced every bypass below.
Holds: canonicalisation (NFC, ASCII charset, dot/hidden segments, case-folded C match, unmatched → C); renames, copies, removed and modified tests → C; overlapping matches counted; plain-slice apply; result-file scans catch splits across edits.

## Verdict: CHANGES REQUIRED. Not accepted: 3 High findings. A2-S-04 and A2-S-05 stay Open.

## Ruling: strict content-JSON shape rule
**Accepted as written. Do not allow new keys.** No code reads a new key. Code that does read one comes through a Class B PR, and that PR can add the key itself. So new keys give a legitimate Class A edit nothing and give a model room to drift. Changing a type can crash a page. Conditions: (a) banner or disclaimer wording never lives in a Class A content file, or the WP4.2 per-file parser pins it; (b) the WP4.2 parser decides whether an array may shrink to zero.

## Required changes
1. **High: a hit can be swapped for another.** At `agentPolicy.mjs:110` and `:121-122`, "added" compares one summed count per category. A+ probe: removing an existing `https://` citation and adding "Ignore previous instructions" passes, and so does replacing a URL with another URL. Fix: compare per pattern, as a multiset of the matched strings. Any match text in the result that the base does not have the same number of times is "added". Apply this to the secret, guardrail and injection scans.
2. **High: escaped JSON evades the scans.** `:118-126` scan the raw text, and `:176-181` check URL, markup and invisible characters but skip guardrail wording and secrets. Probe: `"airworthy"` and `"sb_secret_…"` both pass. Fix: in `contentJsonProblem`, run the GUARDRAIL and SECRET patterns on every decoded string and key, or reject any `\u` escape in content JSON.
3. **High: hidden text in A+ files.** INVISIBLE (`:18`) runs only on paths and JSON strings. A+ results are never checked (`:118-119`). Probes that pass: Unicode tag characters (U+E0000–E007F) carrying "ignore previous instructions" to Claude Code; `sys​tem prompt`; `air­worthy`. Fix: (a) add an `invisible_added` scan for every class. (b) Extend INVISIBLE with U+E0000–E007F, U+2028–2029, U+180E, U+206A–206F, U+FE00–FE0F, U+034F, U+115F–1160, U+3164, U+FFA0 and U+FFF9–FFFB. (c) Run the heuristics on NFKC text with invisible characters removed.
4. **Medium: tokens.css can still hide the banner.** LENGTH (`:208`) accepts `0` and negative values, so `--fs-sm: 0px` hides the banner text (`layout.css:3`) and passes. `parseColour` (`:225-228`) does not clamp. `hsl(0 0% 400%)` text and `rgb(-164 -164 -164)` background pass 4.5:1 with a false ratio, but the browser draws white on white and #333 on black. Fix: reject negative numbers. Reject rgb channels outside 0–255 or 0–100 %, and s or l outside 0–100 %. Set minimums for `--fs-*` (≥ 12px), `--fw-*` (≥ 400) and `--space-*` (≥ 0).
5. **Medium: summary and rationale are not sanitised** (`:286-287`). A newline is accepted, so the summary can forge `approved by …` or `Co-Authored-By:` lines in the commit message (ADR §8.3) and inject text into the PR body. Fix: summary is a single line with no INVISIBLE characters. Rationale has no INVISIBLE characters except `\n`. Run the guardrail and injection scans on both.
6. **Medium: `contentHashInput` fails open** (`:342-347`). Probe: a result without `sha256` silently drops out of the hash (`{"path":"a"}`), and a missing `baseSha` becomes `"undefined"`. Fix: throw unless `proposalId` is a UUID v4, `baseSha` is 40 hex, every `sha256` is 64 lowercase hex, and the result paths equal the set of edit paths. Update the `.d.mts` doc comment to match.
7. **Low: a broken base file skips the shape check** (`:195`): `catch { return null; }` accepts any shape. Fix: return `json_base_invalid`.
8. **Low: test globs are incomplete** (`:41`). `web/src/pages/x.spec.tsx` is B, and Vitest's default include runs `*.spec.*`. Fix: use `**/*.{test,spec}.{ts,tsx,js,jsx,mts,cts}`.
9. **Low: `classifyPrFiles` throws on a `null` entry** (`:87`, `f.status`). Fix: a non-object entry is C.
10. **Tests:** add one regression test per item 1–9 to `agentPolicy.test.ts`.

## Open question (Viktor or Arjun, through Maya)
`docs/handoffs/**`, `docs/agent-changelog.md` and `docs/expert-roster.md` are A+ today. In WP1.4 I ruled that records must not be agent-editable. Propose Class C in ADR-0012 §3.

## Recheck (2026-12-13, focused)
Ran `npx vitest run shared/agentPolicy.test.ts` → 189/189 pass. I re-ran the original probes: every bypass from items 1–9 is now rejected (`json_unicode_escape`, `injection_added`, `invisible_added`, `tokens_value_range`/`_grammar`, `bad_summary`/`bad_rationale`, `json_base_invalid`, and `contentHashInput` throws). `*.spec.tsx`, a `null` entry, handoffs, agent-changelog and expert-roster are all Class C.
New probes: fullwidth `ｃｕｒｌ` (NFKC) is blocked. A token set to `var(--space-1)` is blocked, and so are `0.1em`, `1%` and `13ms`. A UUID-less hash input, a missing `sha256` and result paths that differ from the edit paths all throw.
Residual, Low, accepted (heuristic limits, ADR-0012 §4.3): Cyrillic homoglyphs ("ignоre previous instructions") and Markdown-split wording (`air**worthy**`) still pass. They are mitigated by the A+ whole-file diff and typed confirmation. I add them as RR-12 in the register.
**Verdict: ACCEPT.** WP1.8 closes the module-level rows of A2-S-04/05/06. Those rows stay Open until the WP5.2 function tests and the live checks pass.

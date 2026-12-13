# A2 Research 07 — Local AI (Gemma 4) for code-change proposals: capabilities and limits

Status: Research · Retrieved: 2026-12-12 · Owner: Arjun (agent-console-engineer, owner of the local AI architecture) · Reviewers: Viktor, Zara
Decision context: D-4 — Gemma 4 E2B stays the primary model; Claude Code proposal branches complement it; no paid API.
Architectural deviation from the instructor's guide (which uses the Claude API): ADR-0006.

## 1. Correction to earlier analysis
`docs/local-ai-architecture.md` and the first gap analysis said Gemma 4 E2B "was not executed". That statement
referred only to the **automated sandbox**, which has no WebGPU adapter. **The owner reports that Gemma 4 E2B ran
successfully in their Chrome browser**: they chatted with existing agents and generated a new agent named "Alex"
`[REPORTED — owner, 2026-12-12]`. The sandbox limitation is not evidence that Gemma does not work. Phase 7 records
owner-run screenshots as formal evidence.

## 2. Official model facts
| Fact | Value | Source |
|---|---|---|
| Context length | E2B and E4B: **128K tokens** | https://gemma.ai/models/gemma-4/model-card/ `[VERIFIED]` |
| "E" | "effective" parameters | same `[VERIFIED]` |
| LiveCodeBench v6 | E2B **44.0 %**, E4B 52.0 %, 12B 72.0 %, 31B 80.0 % | same `[VERIFIED]` |
| Long-context retrieval (MRCR v2, 8 needles, 128k) | E2B **19.1 %** | same `[VERIFIED]` |
| Web runtime | LiteRT-LM Web API, WebGPU, 2.34 GB file | `docs/local-ai-architecture.md` §2 `[VERIFIED 2026-12-03]` |

Interpretation `[ASSUMPTION]`: 44 % on competitive-programming problems shows real coding ability, but a low
long-context score means E2B should **not** be given whole files or many files; edits must be small and local, with
only the relevant excerpt in the prompt.

## 3. What the local model can and cannot do reliably
| Task | Expected reliability with E2B | Mitigation |
|---|---|---|
| Edit copy/text in one Markdown or content file | Good | Search/replace blocks, deterministic diff |
| Small, single-function change with the function in the prompt | Moderate | Strict JSON schema, compile + tests in CI |
| Unified diff output | Poor (line numbers, context drift) `[ASSUMPTION]` | Never ask for diffs; compute diffs in code |
| Multi-file features, refactors, dependency changes | Not reliable | Out of scope; use Claude Code proposal branches (D-4) |
| Security-sensitive files (auth, functions, CI, config) | Must not be attempted | Denylist (server-enforced) |
| Qwen2.5-0.5B fallback | Structured output failed often in tests (docs/test-report.md) | Fallback **cannot** propose code; console shows "Gemma 4 (WebGPU) required" |

## 4. Recommended proposal format (to be confirmed in the Arjun interview)
```json
{ "summary": "…", "rationale": "…", "risk": "low|medium|high",
  "edits": [ { "path": "docs/…", "search": "exact existing text", "replace": "new text" } ] }
```
Validation (browser and again on the server): JSON parses; ≤ 3 edits; each `path` allowed; each `search` occurs
exactly once in the file at the recorded base SHA; resulting file ≤ 200 KB; no secret patterns; guardrail wording
scan. Worked, executed examples: `knowledge/agent-console-engineer/examples/`.

## 5. Evaluation plan (Phase 7)
20 small edit tasks (text, docs, CSS token, one pure function) run by the owner on a WebGPU browser; record
valid-JSON rate, apply-success rate, CI pass rate, median latency. Report honestly, including failures.

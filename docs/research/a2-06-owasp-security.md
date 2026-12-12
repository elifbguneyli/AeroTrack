# A2 Research 06 — OWASP guidance for Assignment 2

Status: Research · Retrieved: 2026-12-12 · Owner: Zara (security engineer) · Reviewers: Sienna, Arjun, Owen

## 1. OWASP Top 10:2025 — categories most relevant to A2
| Category | Why it matters here | Source |
|---|---|---|
| **A01:2025 Broken Access Control** (still #1; SSRF now rolled in; 40 CWEs incl. CWE-862 Missing Authorization, CWE-863 Incorrect Authorization, CWE-639 user-controlled key) | `super_admin`-only console actions, role self-escalation, function endpoints callable directly | https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/ `[VERIFIED]` |
| **A03:2025 Software Supply Chain Failures** (expanded from vulnerable components to build systems and distribution) | An agent that commits code changes the supply chain; CI and Netlify builds execute it | https://top10.owasp.org/2025/0x00_2025-Introduction/ `[VERIFIED]` |
| A07:2025 Authentication Failures | Password policy, OAuth redirect handling, session handling | https://top10.owasp.org/2025/ `[VERIFIED]` (list) |
| A08:2025 Software or Data Integrity Failures | Trusting proposal content / unsigned artefacts | introduction page `[VERIFIED]` |
| A09:2025 Security Logging and Alerting Failures | Append-only audit for approvals and commits | introduction page `[VERIFIED]` |
| A02 Security Misconfiguration | CSP, env var scopes, RLS left off | list `[VERIFIED]` |

References named by A01: ASVS 5.0 V8 Authorization, OWASP Authorization Cheat Sheet
(https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) `[VERIFIED]`.

## 2. OWASP Top 10 for LLM Applications 2025 — relevant to the Agent Console
| Risk | Application to AeroTrack | Source |
|---|---|---|
| **LLM01 Prompt Injection** (incl. indirect, via repository text or external data) | A file being edited could contain instructions to the model; external API text is data | https://genai.owasp.org/llmrisk/llm01-prompt-injection/ `[VERIFIED]` |
| **LLM05 Improper Output Handling** | Model output must never be executed, rendered as HTML or applied without validation | https://genai.owasp.org/llmrisk/llm052025-improper-output-handling/ `[VERIFIED]` |
| **LLM06 Excessive Agency** | The model must not hold the GitHub credential or be able to merge; humans approve | https://genai.owasp.org/llmrisk/llm062025-excessive-agency/ `[VERIFIED]` (title) |
| LLM07 System Prompt Leakage | Agent prompts are public anyway (bundled from `.claude/`) — never put secrets in prompts | list `[VERIFIED]` |

## 3. Controls mapped to A2 features (to be confirmed in the interviews)
| Control | Feature | Category |
|---|---|---|
| Deny by default; server-side `requireRole('super_admin')` on every privileged function | Console, commit, merge | A01 |
| No RLS policy allows updating `user_roles`; roles appointed by SQL only | Auth | A01 |
| Same-host check on OAuth `next`/redirect targets | Auth | A01 / A07 |
| Path allowlist + denylist; GitHub token without Workflows permission; size limits; base SHA check | Agent commits | A03 / A08 |
| Changes only via PR + required CI + human approval + controlled merge | Agent commits | A03 / LLM06 |
| Model output parsed as strict JSON; diff produced by deterministic code; rendered as text | Console | LLM05 |
| Repository/external text passed to the model as quoted data, never as instructions; guardrails restated after the data | Console | LLM01 |
| Append-only `audit_events` (who, what, when, proposal id, decision) | All privileged actions | A09 |
| Secrets only in Netlify Functions scope / Supabase dashboard; secret scan keeps failing on secret formats | Config | A02 |
| CSP extended only by exact origins (Supabase project, two API hosts) | PWA / APIs | A02 |

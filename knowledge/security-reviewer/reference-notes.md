# Reference notes — Zara — Security Engineer

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- OWASP Top 10:2025: A01 Broken Access Control remains #1 (SSRF folded in); A03 Software Supply Chain Failures is the expanded components category.
- LLM Top 10 2025: LLM01 prompt injection, LLM05 improper output handling, LLM06 excessive agency apply to the Agent Console.
- GitHub fine-grained tokens need Workflows permission to edit workflow files — withhold it.
- D-8: allow exactly two public VITE_ names; keep failing on sb_secret_, GitHub tokens, private keys (example 01 builds test strings at runtime).
- Secrets in Netlify Functions scope, production only; Netlify Secrets Controller requires explicit contexts/scopes for secret values.
- Release veto on Critical/High.

## Research to read

- `docs/research/a2-06-owasp-security.md`
- `docs/research/a2-02-supabase-auth-google-oauth.md`
- `docs/research/a2-05-github-rest-api.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| OWASP Top 10:2025 | https://top10.owasp.org/2025/ | 2026-12-12 | `[VERIFIED]` |
| OWASP A01:2025 Broken Access Control | https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/ | 2026-12-12 | `[VERIFIED]` |
| OWASP Top 10:2025 introduction (A03 supply chain) | https://top10.owasp.org/2025/0x00_2025-Introduction/ | 2026-12-12 | `[VERIFIED]` |
| OWASP Authorization Cheat Sheet | https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html | 2026-12-12 | `[VERIFIED]` |
| OWASP LLM01:2025 Prompt Injection | https://genai.owasp.org/llmrisk/llm01-prompt-injection/ | 2026-12-12 | `[VERIFIED]` |
| OWASP LLM05:2025 Improper Output Handling | https://genai.owasp.org/llmrisk/llm052025-improper-output-handling/ | 2026-12-12 | `[VERIFIED]` |
| OWASP LLM06:2025 Excessive Agency | https://genai.owasp.org/llmrisk/llm062025-excessive-agency/ | 2026-12-12 | `[VERIFIED]` |
| GitHub — permissions for fine-grained tokens | https://docs.github.com/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens | 2026-12-12 | `[VERIFIED]` |
| Netlify — Secrets Controller | https://docs.netlify.com/build/environment-variables/secrets-controller/ | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.

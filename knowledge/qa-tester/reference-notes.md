# Reference notes — Rafael — QA Engineer

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- Authorization matrix: anonymous 401, viewer 403 on privileged endpoints, super_admin 200 (example 01).
- PWA: Playwright offline reload, manifest checks, Lighthouse evidence; mobile 390×844 still 100 %.
- External APIs: fixtures only in CI; one recorded live smoke run as evidence.
- Knowledge examples are part of the gate: `node scripts/run-knowledge-examples.mjs`.
- Evidence pack per requirement (example 02).

## Research to read

- `docs/assignment-2-roadmap.md`
- `docs/research/a2-06-owasp-security.md`
- `docs/research/a2-03-pwa.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| MDN — Making PWAs installable | https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable | 2026-12-12 | `[VERIFIED]` |
| OWASP A01:2025 Broken Access Control | https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/ | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.

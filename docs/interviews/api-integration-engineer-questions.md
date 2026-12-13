# Interview questions — Ines (api-integration-engineer)

**Opening:** "Ines, I am interviewing you before we integrate external APIs and GitHub. Cite the official documentation
you rely on and the retrieval dates in your knowledge folder."

| # | Question | What a strong answer covers |
|---|---|---|
| 1 | What concrete operational value do Frankfurter and Nager.Date add for a materials team? | Quote normalisation, spend in USD, holiday-driven delivery/ETA/TAT warnings |
| 2 | What does a Frankfurter v2 response look like, and which parameters will we use? | `[{date, base, quote, rate}]`, default EUR, `quotes`, `base`, `providers=ecb`, `date` |
| 3 | Why should a PO store the rate and its date instead of converting on the fly? | Reproducibility, audit, reference vs invoice rates |
| 4 | Nager.Date moved to nagerholidays.com with a v4 API. What changed, and what do the terms allow? | v4 endpoint; non-profit OK, commercial needs sponsorship; no holiday portal |
| 5 | How will the app behave when an API is slow, down or offline? | Timeout, one retry, cached value with date, "Unavailable", never invented |
| 6 | How do we test integrations without calling the internet in CI? | Recorded fixtures with provenance; parsers reject bad shapes |
| 7 | Which GitHub REST endpoints and token permissions does the Agent Console need, and which must we NOT grant? | Contents + Pull requests; no Workflows; serial writes; merge needs Contents write |
| 8 | Where does the GitHub token live and who can trigger its use? | Netlify Functions scope, production; only super_admin via requireRole |
| 9 | What CSP changes do your integrations require? | Exact origins only |
| 10 | Show me your worked examples and explain one failure case they cover. | Examples in knowledge/api-integration-engineer/examples |

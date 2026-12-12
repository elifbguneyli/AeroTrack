# Interview questions — Viktor (software-architect)

**Opening:** "Viktor, I am interviewing you before we implement Assignment 2. Please answer from the repository as it is
today, cite files and ADRs, and say clearly when something is an assumption."

| # | Question | What a strong answer covers |
|---|---|---|
| 1 | Draw the Assignment 2 architecture at context level. Which parts run in the browser, in Netlify Functions, in Supabase and on GitHub? | Local AI stays in the browser; secrets only in functions; business data stays in localStorage (D-3) |
| 2 | How do we add Supabase without breaking the Assignment 1 demo or the existing tests? | Demo mode when config is absent; repository seam from ADR-0002; tests deterministic |
| 3 | Which ADRs must we write before coding, and what does each decide? | Auth/roles, functions/secrets, PWA caching, external data, agent pipeline, versioning |
| 4 | Where exactly is authorization enforced, and why is UI hiding not enough? | requireRole in every privileged function; RLS; OWASP A01 |
| 5 | Our CI forbids `VITE_` variables and flags `*.supabase.co`. How should we change these gates safely (D-8)? | Exact allowlist of two names; keep secret patterns failing; Zara review |
| 6 | Walk me through the agent change pipeline from proposal to Netlify deploy. Where can it fail and what does the user see? | Validation, diff, approval, PR, CI, merge, deploy; explicit failure states |
| 7 | Is keeping Gemma 4 instead of the Claude API a sound architectural choice? What are the trade-offs? (ADR-0006) | Privacy/cost vs WebGPU/device limits and small-model quality; deviation documented honestly |
| 8 | How do we store exchange rates so historic spend is reproducible? | Rate, date, source stored on approval; schema migration |
| 9 | What are the top three technical risks of Assignment 2 and how do we reduce them? | e.g. privilege escalation, supply-chain via agent commits, deployment/preservation |
| 10 | How will we know each phase is done? Name the gate evidence. | Tests, reviews, screenshots, live URL checks |

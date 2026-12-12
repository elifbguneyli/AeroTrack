# Interview questions — Zara (security-reviewer, Security Engineer)

**Opening:** "Zara, I am interviewing you as our Security Engineer before we add authentication and agent commits.
Please use OWASP Top 10:2025 and the LLM Top 10 2025 where relevant."

| # | Question | What a strong answer covers |
|---|---|---|
| 1 | Which OWASP Top 10:2025 categories matter most for Assignment 2, and why? | A01, A03, A07, A08, A09, A02 mapped to features |
| 2 | How could an ordinary user try to become super_admin, and how do we stop each attempt? | Forged headers, self-update of roles, direct function calls; DB role + RLS + requireRole |
| 3 | Which values are public and which are secrets? What happens if the Supabase secret key leaks? | Publishable vs secret; rotation; bypasses RLS |
| 4 | An agent can change code that our CI and Netlify then run. Is that a supply-chain risk? What controls are mandatory? | PR + CI + human approval, denylist, token without Workflows, audit |
| 5 | How do prompt injection and improper output handling apply to the Agent Console? | Repo/external text as data; strict JSON; text rendering; model holds no credential |
| 6 | Review our plan to relax the `VITE_` CI rule and the secret scan (D-8). What exactly would you accept? | Two names only; secret patterns kept; test cases |
| 7 | What must the audit trail record, and how do we keep it tamper-resistant? | Actor, action, proposal, time; append-only; no update/delete policy |
| 8 | What could go wrong with a service worker from a security perspective? | Caching authenticated responses, stale code, scope |
| 9 | Which findings would block release (your veto)? | Any Critical/High: privilege escalation, secret exposure, unreviewed merge path |
| 10 | What residual risks will we accept for an educational prototype, and how do we document them? | Explicit list in the security review |

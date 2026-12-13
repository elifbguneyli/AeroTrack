**Interview and owner decisions record: owner brief to Maya (Orchestrator)**

- Conducted by: owner
- Date: 2026-12-13 (from the brief heading)
- Source: owner-supplied transcript
- Decisions: see docs/interviews/2026-12-13-owner-decisions.md and ADR-0008..0014
- Filing: WP1.1, Pip, 2026-12-13. Body copied verbatim from the owner brief; only this header was added.

---

# Owner brief to Maya (Orchestrator), 2026-12-13 — verbatim decisions

Interviews completed: Viktor (Software Architect), Ines (API Integration), Zara (Security), Mateo (Mobile/PWA). Owner captured screenshots. Full interview answers: files in this folder.

APPROVED ARCHITECTURAL DECISIONS
1. Preserve the existing AeroTrack application, all aviation business modules, operational data-query capabilities, and local Gemma 4 architecture.
2. Do not introduce a paid Anthropic API or another paid AI service.
3. Integrate Frankfurter and Nager.Date directly from the browser, subject to live API and CORS verification. Use a restricted proxy only if necessary.
4. Keep one validated application-level cache for external API data. Do not cache these API hosts in the service worker.
5. Implement multi-currency procurement and repair transactions, storing exchange-rate snapshots with committed transactions. Never silently assume a missing exchange rate is 1:1.
6. Treat public holidays as potential operational risks, never as confirmed delay reasons.
7. Implement protection against data loss from schema migrations, multiple browser tabs, and application rollbacks before introducing the new data schema. Preserve existing records and provide validated JSON backup and restoration.
8. Implement Supabase email/password authentication, Google sign-in, viewer and super_admin roles, email confirmation, RLS, and server-side authorization.
9. Require MFA for privileged approval, commit, and merge operations. Never expose confidential credentials to the browser, local AI models, repository, or deployment previews.
10. Implement a mobile-friendly PWA with installability, offline business-data access, appropriate icons, safe-area support, and controlled application updates.
11. Never cache authenticated responses, privileged functions, or credentials. Service-worker recovery must not delete business data, conversation history, generated agents, or downloaded AI models.
12. Address Zara's six High security findings. Include strict path normalization, exact approved-content and commit verification, CI protection, restricted agent permissions, runtime integrity, and prompt-injection safeguards.
13. Self-host the LiteRT runtime where technically feasible and verify model integrity without unnecessarily forcing users to download their existing models again.
14. Use production-only secrets and fail closed when privileged services are unavailable. Do not allow super_admin sessions on unreviewed deployment previews.
15. Use one shared agent-change policy across browser validation, server validation, and CI.

AGENT CONSOLE — LIVE APPLICATION CHANGES
super_admin can: ask an agent to propose a small application change; review exact changes in a readable diff; approve or reject; create a GitHub PR from an approved proposal; verify automated checks against the exact proposed commit; approve and merge eligible changes securely; confirm automatic Netlify redeployment using the deployed version identifier.
Gemma 4 for small, tightly constrained proposals. Qwen must NOT generate code proposals.
Support at least one meaningful, low-risk application change generated from inside the live Agent Console, suitable for the instructor's Step 15 demonstration.
Larger functional changes: Claude Code proposal branches through the same controlled review pipeline.
Use Zara's risk-based classification (A / A+ / B / C). Security-sensitive files never auto-merged through the app. Agents must not be able to change their own security restrictions, auth rules, CI gates or privileged functions.

PHASES
1 Architecture, security foundations, data-loss prevention, configuration.
2 External API integration, multi-currency data model, holiday warnings, deterministic AI queries, data migration.
3 Supabase auth, authorization, audit records, secure Netlify Functions.
4 PWA, mobile responsiveness, offline operation, How It Works page.
5 Agent code proposals, diff review, approval, GitHub integration, deployment verification.
6 Security review, regression testing, accessibility, documentation, release readiness.
Parallel where possible; peer reviews required before accepting deliverables. Arjun and Sienna resolve remaining local-AI and auth technical decisions (no more owner interviews). Sable + Wren for UI/UX; preserve existing professional design, no full redesign.

DEPLOYMENT CONSTRAINTS
A1 https://aerotrack-mro.netlify.app/ (builds/auto-publish disabled; never modify). A2 https://aerotrack-v2.netlify.app/.
Work on the A2 working branch (claude/laughing-ritchie-ji78ff). Do not merge into main or bypass branch protection.
Never create or request real credentials in conversation; mocks and placeholders for dev/tests.
Clearly identify manual Supabase, Google OAuth, GitHub token and Netlify steps the owner must perform.

QUALITY AND SCOPE
Preserve all existing functionality and tests. Update ADRs, security docs, README, roadmap, test report, agent execution log, Resources page.
Run unit, integration, browser, offline, authorization, security tests; distinguish mocked from real production verification; never claim untested things work.
Avoid unnecessary features, repeated research, excessive real-model inference tests, scope expansion.
Commit and push completed work to the working branch per phase. Pause at genuine owner-only configuration requirements with exact instructions.
Final report: what each expert implemented, which tasks ran in parallel, test results, unresolved security findings, remaining manual steps, readiness for final deployment.

## Addendum (owner, 2026-12-13)

# Owner decisions addendum, 2026-12-13 (verbatim intent)
1. Approved: add ADR-0013 (local data safety) and ADR-0014 (local AI runtime integrity) to the Q-5 ADR set.
2. Approved: release the data-loss protection before introducing the new data schema. However, do NOT merge into main without passing all required checks and receiving the owner's explicit approval.
3. Approved: Deploy Previews must remain in demo mode without authentication or privileged operations.
4. Approved: Quinn may PREPARE the proposed Claude Code security restrictions (.claude/settings.json deny rules) and CLAUDE.md updates. The exact changes must be presented to the owner for review BEFORE applying them.
5. Step 15 demo accepted (Gemma adds a release note to web/src/content/how-it-works.json). Gemma must generate the change from inside the live Agent Console, and the full chain must be demonstrated: complete diff, approval, GitHub PR, merge, Netlify redeploy, visible application change.
6. Continue the approved plan; avoid scope expansion, repeated research and excessive inference testing; pause only for genuine owner-only configuration or approval.

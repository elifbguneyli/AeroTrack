# ADR-0001: Frontend stack — React 19 + TypeScript + Vite SPA in `web/`

Status: Proposed
Date: 2026-11-30   Deciders: Viktor (Software Architect); constraints set by Maya (Orchestrator) in
[docs/plans/2026-11-30-v1-build.md](../plans/2026-11-30-v1-build.md)

## Context
v1 must be a React web app that deploys to Netlify as static files, with no server and no secrets, covering
8 modules plus Settings, light/dark/system theme, interactive charts, searchable tables, persistent CRUD and
executed tests/lint/build. The team prefers boring, proven technology and few dependencies. Relevant IDs:
NFR-01 (responsive), NFR-06 (validation), NFR-08 (WCAG 2.1 AA), NFR-09 (automated tests).
docs/10 §8 suggests a TypeScript monorepo with a server; the v1 plan narrows this to a client-only SPA.

## Options considered
1. **React + TypeScript + Vite SPA**, react-router, Recharts, lucide-react, plain CSS with custom properties.
2. **Next.js** (App Router) static export — file routing, but server-oriented features unused and static export
   limits (no middleware, image optimisation caveats) add confusion for a client-only app.
3. **React + a component/CSS framework** (e.g., MUI, Tailwind) — faster widgets, but larger bundle, more
   dependencies and a second theming system to reconcile with our tokens.

## Decision
Option 1. Versions pinned exactly: react/react-dom 19.3.1, vite 8.4.0, react-router-dom 7.18.7, recharts 3.11.3,
lucide-react 1.84.0, vitest 5.1.2, @testing-library/react 16.3.3, eslint 10.16.0. **TypeScript: highest 6.0.x
(else 5.9.x) within typescript-eslint's supported peer range — not 7.0.2.** Node 22.

## Rationale
- Vite produces a plain static `dist/` that Netlify serves directly; Vitest reuses the Vite config.
- react-router `BrowserRouter` + a Netlify SPA redirect gives clean URLs (`/procurement/:id`).
- Plain CSS custom properties give runtime theme switching with zero dependencies and full control of contrast.
- Recharts is the most widely used declarative React chart library; adequate for KPI bars/lines/pies.
- TypeScript 7.0.2 is the new native compiler line; lint tooling (typescript-eslint) depends on the TypeScript JS
  API and peer ranges that may not yet cover 7.x. A 6.0/5.9 compiler with a TS 7-ready `tsconfig` keeps lint and
  type-check reliable today and makes the upgrade a version bump later. `[ASSUMPTION — DevOps verifies peer ranges]`
- Trade-off: no component library means building Dialog, DataTable, StatusBadge ourselves (small, a11y-reviewed).

## Consequences
- Positive: small dependency surface, fast builds, one language, easy to read for an educational project.
- Negative: hand-built UI primitives need a11y care; no SSR (irrelevant for an internal-style tool).
- Follow-up: T9 DevOps scaffolds `web/` with the script and dependency list in docs/software-architecture.md §12;
  if any ESLint plugin's peer range excludes ESLint 10, use latest ESLint 9 and report it.

## Compliance/security notes
No secrets; system font stack (no third-party font requests); `domain/` and `lib/` are framework-free and fully
unit-tested. UI wording follows aviation-compliance-guardrails (persistent prototype banner, neutral statuses).

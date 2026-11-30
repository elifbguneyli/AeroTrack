# AeroTrack v1 — Software Architecture

Owner: Viktor (Software Architect) · Status: Proposed for v1 · Date: 2026-11-30
Inputs: [v1 plan](plans/2026-11-30-v1-build.md) (binding), [docs/10](10-mvp-requirements.md), [docs/09](09-existing-solutions.md),
[docs/06 §5](06-regulatory-requirements.md). Decisions: [ADR-0001](decisions/ADR-0001-frontend-stack.md),
[ADR-0002](decisions/ADR-0002-persistence-localstorage-supabase-deferred.md), [ADR-0003](decisions/ADR-0003-hosting-netlify.md).

> AeroTrack is an **educational prototype** with **synthetic data only**. It is not a certified maintenance,
> airworthiness, customs or export-control system. Nothing in this architecture issues or validates certificates.

## 1. Context

v1 is a **single-page React application** with no server and no secrets, hosted as static files on Netlify. All
business logic (validation, status rules, alerts, KPIs) runs in the browser in a client-side domain layer; data
persists in the browser's `localStorage` behind a typed repository interface so that a Supabase adapter can be
added in v2 without rewriting pages ([ADR-0002](decisions/ADR-0002-persistence-localstorage-supabase-deferred.md)).

```mermaid
flowchart LR
  user([Materials team member<br/>demo user]) -->|HTTPS| netlify[Netlify CDN<br/>static files: index.html, assets/*]
  netlify --> spa
  subgraph browser[User's browser]
    spa[AeroTrack SPA<br/>React + Router] --> domain[src/domain<br/>types, validation, rules, alerts]
    spa --> kpi[src/lib/kpi.ts<br/>pure KPI functions]
    spa --> data[src/data<br/>store + repository]
    data --> ls[(localStorage<br/>key aerotrack:db)]
  end
  supa[(Supabase v2 — deferred)] -.-> data
```

Layering rule (enforced in review, see §4): `pages → components → (data hooks, domain, lib)`;
`data → domain`; `domain` and `lib` import **nothing** from React, `data`, `pages` or `components`.

## 2. Stack

| Layer | Choice | Version (pin exact) | Reason |
|---|---|---|---|
| Runtime (build) | Node.js | 22 LTS (`>=22.12`) | Required by Vite 8; Netlify `NODE_VERSION=22` |
| UI | react, react-dom | 19.3.1 | Binding constraint; mature, ubiquitous |
| Language | TypeScript | **6.0.x or 5.9.x** (not 7.0.2 — see note) | Static types for domain model |
| Build/dev | vite + @vitejs/plugin-react | 8.4.0 + latest compatible | Fast, standard SPA build, static `dist/` output |
| Routing | react-router-dom | 7.18.7 | `BrowserRouter`, nested layout routes, `useSearchParams` for filters |
| Charts | recharts | 3.11.3 | Declarative SVG charts, React-native, adequate a11y hooks |
| Icons | lucide-react | 1.84.0 | Tree-shakable SVG icons, consistent stroke style |
| Styling | Plain CSS + custom properties | — | No framework; theming via tokens (§8) |
| Unit/component tests | vitest + jsdom + @testing-library/react (+ /dom, /jest-dom, /user-event) | 5.1.2 / latest / 16.3.3 | Shares Vite config; fast; user-centric queries |
| Lint | eslint (flat config) + typescript-eslint + react-hooks + react-refresh + jsx-a11y | 10.16.0 + compatible | Correctness, hooks rules, a11y lint |
| Backend | none in v1; Supabase deferred | (2.120.0 not installed) | See §3 |

**TypeScript note.** 7.0.2 is the native (Go) compiler line. typescript-eslint consumes the TypeScript JS compiler
API, and its supported peer range must include the installed version. Choose the **highest 6.0.x (else 5.9.x)
inside typescript-eslint's `peerDependencies.typescript` range** (DevOps verifies with `npm view typescript-eslint
peerDependencies`). Write `tsconfig` TS 7-ready (`strict`, `moduleResolution: "bundler"`, no `baseUrl`, no
deprecated options) so the later upgrade is a version bump. Same rule for ESLint 10: if any plugin's peer range
excludes 10, fall back to the latest ESLint 9 and record it in the scaffold report. `[ASSUMPTION]`

No other runtime dependencies (no state library, no date library, no CSS framework, no validation library):
every dependency is a supply-chain and maintenance cost; v1 needs are covered by React, `Intl` and small pure functions.

## 3. Supabase vs localStorage (evaluation)

| Criterion | localStorage repository (v1) | Supabase (Postgres + Auth + RLS) |
|---|---|---|
| Reliability for a demo | No network or external service; works whenever the static site loads | Depends on a provisioned project; free-tier projects pause after inactivity `[REPORTED]`; network failures need UI handling |
| Deployability | `npm run build` → static `dist/`; zero configuration | Project creation, schema migrations, RLS policies, env vars in Netlify, seeding per environment |
| Security of keys | No keys exist | The anon key is public by design; it is only safe if **every** table has correct RLS. Without auth, a public demo is writable by anyone (vandalism, abuse) |
| Credential-free MVP constraint | Satisfied | Violated (needs URL + anon key config, account ownership) |
| Cost | Free | Free tier with limits; paid for always-on |
| Offline | Fully offline after first load | Online only unless a sync layer is built |
| Multi-user / shared data | **No** — data is per browser profile | **Yes** — shared, server-enforced RBAC (NFR-05) possible |
| Audit integrity (NFR-04) | Advisory only; user can edit storage | Can be enforced (append-only table, RLS, triggers) |
| Effort for v1 | Low | High (auth, RLS tests, threat model) |

**Decision:** localStorage behind a repository interface for v1; Supabase is the preferred v2 adapter once auth,
RLS policies and a threat model (Zara) exist. `@supabase/supabase-js` is **not** installed in v1 (no dead code).

## 4. Folder structure (`web/`)

```
web/
  index.html                 # <html lang="en">, loads /theme-init.js then /src/main.tsx
  public/theme-init.js       # sets data-theme before first paint (external file → CSP-safe)
  public/favicon.svg
  vite.config.ts             # react plugin + vitest config (environment jsdom, setupFiles)
  eslint.config.js  tsconfig*.json  package.json  package-lock.json  .nvmrc (22)
  src/
    main.tsx                 # createRoot, <StoreProvider>, <BrowserRouter>
    App.tsx                  # route table (§7), lazy pages, ErrorBoundary
    domain/                  # pure TS, no React
      types.ts               # entity types (from docs/data-model.md, T4), enums as string unions
      status.ts              # allowed-status maps / transition tables per entity
      validation.ts          # validateX(input) → FieldError[]
      rules.ts               # business rules (overdue, deadlines, derived flags)
      alerts.ts              # deriveAlerts(db, settings, now) → Alert[] (alerts are computed, not stored)
      ids.ts                 # newId() (crypto.randomUUID), business numbers (PO-26-0001)
    data/
      repository.ts          # interfaces (§5)
      localStorageStore.ts   # v1 adapter
      migrations.ts          # ordered migrations (§6)
      seed.ts                # deterministic synthetic seed (synthetic-data-policy)
      StoreProvider.tsx      # React context
      hooks.ts               # useStore, useCollection, useEntity, useSettings
    lib/
      kpi.ts                 # pure KPI functions, `now` injected
      format.ts              # Intl date/money/number formatting
      theme.ts               # theme preference read/write + matchMedia listener
    pages/                   # one file per route: DashboardPage.tsx, ProcurementPage.tsx,
                             # PurchaseOrderDetailPage.tsx, PartsPage.tsx, RepairsPage.tsx, LogisticsPage.tsx,
                             # SuppliersPage.tsx, AlertsPage.tsx, ResourcesPage.tsx, SettingsPage.tsx, NotFoundPage.tsx
    components/
      layout/                # AppShell, Sidebar, TopBar, DisclaimerBanner, Footer, SkipLink
      ui/                    # DataTable, SearchFilterBar, StatusBadge, Dialog, ConfirmDialog, FormField,
                             # KpiTile, EmptyState, Toast, ErrorBoundary
      charts/                # ChartCard + Recharts wrappers (theme-aware colours, data-table fallback)
      forms/                 # PurchaseOrderForm, PartForm, RepairOrderForm, ShipmentForm, SupplierForm
    styles/
      tokens.css             # colour/spacing/typography tokens per theme
      base.css  layout.css  components.css
    test/
      setup.ts               # jest-dom matchers, localStorage clear, dialog/matchMedia stubs
      renderWithProviders.tsx
      fixtures.ts            # small deterministic datasets + fixed NOW
      guardrails.test.ts     # forbidden wording scan of src/, banner present
```
Unit tests are colocated (`kpi.test.ts` next to `kpi.ts`); shared test infrastructure lives in `src/test/`.
Naming: components/pages `PascalCase.tsx`; modules `camelCase.ts`; CSS classes kebab-case.

## 5. Repository interface and React integration

Collections are owned by [docs/data-model.md](data-model.md) (T4). Provisional names: `purchaseOrders`, `parts`,
`repairOrders`, `shipments`, `suppliers`, `auditLog`, plus a `settings` record.

```ts
interface EntityBase { id: string; createdAt: string; updatedAt: string; deletedAt?: string | null; version: number }
type NewEntity<T> = Omit<T, keyof EntityBase>;

interface Repository<T extends EntityBase> {
  list(opts?: { includeDeleted?: boolean }): readonly T[];      // sync read from in-memory snapshot
  get(id: string): T | undefined;
  create(input: NewEntity<T>): Promise<T>;                         // validates, stamps, audits, persists
  update(id: string, patch: Partial<NewEntity<T>>, expectedVersion?: number): Promise<T>;
  remove(id: string, reason?: string): Promise<void>;             // soft delete: sets deletedAt (BR-10)
}

interface DataStore {
  collections: { [K in CollectionName]: Repository<EntityOf<K>> };
  getSnapshot(): DbSnapshot;                                      // immutable; new reference on every change
  subscribe(listener: () => void): () => void;
  getSettings(): Settings; updateSettings(patch: Partial<Settings>): Promise<Settings>;
  reset(): Promise<void>;                                         // replace with fresh seed (Settings page)
  export(): string;                                               // JSON of the envelope (Settings download)
}

// React
function useStore(): DataStore;                                   // throws outside <StoreProvider>
function useCollection<K extends CollectionName>(name: K): readonly EntityOf<K>[];   // excludes deleted
function useEntity<K extends CollectionName>(name: K, id: string): EntityOf<K> | undefined;
```
Rules:
- **Reads are synchronous** from an in-memory snapshot (`useSyncExternalStore(store.subscribe, store.getSnapshot)`);
  **mutations return Promises** even in v1, so v2's network adapter does not change call sites.
- Mutations: validate (`domain/validation.ts`) → reject with `ValidationError{fieldErrors}` → stamp
  `updatedAt`/`version+1` → append `auditLog` entry `{entity, entityId, action, actor, at, changes}` → persist →
  notify. A stale `expectedVersion` rejects with `ConflictError` (multi-tab safety).
- Status changes go through `domain/status.ts`; a disallowed transition rejects with `TransitionError`. Status
  timestamps (`<state>At`) are set at transition time (KPIs depend on them).
- Collections are replaced immutably (new array per change) so selectors and memoisation stay cheap.
- `actor` in v1 is the display name in Settings (default "Demo User"); there is no authentication.
- Timestamps ISO 8601 UTC strings; money `{ amount: number (2 dp), currency: "USD" }` rounded at the boundary
  (final shape per T4).

## 6. Persistence, versioning, migration, corruption fallback

- Keys: `aerotrack:db` (data envelope) and `aerotrack:theme` (`light|dark|system`, survives "Reset demo data").
- Envelope: `{ schemaVersion: number, seededAt: string, data: { [collection]: Entity[] }, settings }`.
- Load sequence: read key → `JSON.parse` in `try/catch` → shape check (envelope + arrays present) → if
  `schemaVersion < CURRENT` run `migrations[v]` in order (pure `(old) => new` functions, forward-only, unit-tested)
  → persist. Missing key → seed.
- **Corruption fallback:** parse error, failed shape check, failed migration or `schemaVersion > CURRENT` →
  copy the raw string to `aerotrack:db:backup` (single slot), reseed, and show a toast "Stored data could not be
  read and was reset to demo data". The app must never white-screen on bad storage.
- Writes: `setItem` in `try/catch`; on `QuotaExceededError` keep the in-memory state, show an error toast, and
  reject the mutation. Writes are synchronous and small (seed target < 500 KB).
- Multi-tab: listen to the `storage` event for `aerotrack:db` and reload the snapshot (last write wins; version
  check catches conflicting edits).
- Seed: deterministic (fixed PRNG seed, fixed reference date shifted relative to "today" so alerts stay
  meaningful), synthetic only (`SYN-` P/Ns, fictional suppliers, `example.com`).

## 7. Routing

`BrowserRouter`, one layout route (`AppShell`) wrapping all pages; pages are `React.lazy` loaded.

| Path | Page | Notes |
|---|---|---|
| `/` | DashboardPage | KPI tiles + charts |
| `/procurement` | ProcurementPage | PO table: search, filter, create, edit, delete (soft) |
| `/procurement/:id` | PurchaseOrderDetailPage | Unknown/deleted id → inline "not found" state |
| `/parts` | PartsPage | Spare parts, S/N, condition, document references |
| `/repairs` | RepairsPage | Engine/component ROs, vendor, estimate, due date, status |
| `/logistics` | LogisticsPage | Inbound/outbound, customs status, tracking, dates |
| `/suppliers` | SuppliersPage | Records + performance evaluation |
| `/alerts` | AlertsPage | Derived alerts (overdue, delayed, upcoming deadlines) |
| `/resources` | ResourcesPage | Library docs, research sources, repo, assignment guide |
| `/settings` | SettingsPage | Theme, actor name, thresholds, export, reset demo data |
| `*` | NotFoundPage | Link back to dashboard |

Table search/filter/sort state lives in URL query params (`?q=&status=&sort=`) so back/forward and links work.
Create/edit use a dialog with a shared form component (UX may choose otherwise in T5).

## 8. Theming

- Tokens in `styles/tokens.css`: `:root[data-theme="light"]` and `:root[data-theme="dark"]` define semantic
  variables (`--color-bg`, `--color-surface`, `--color-text`, `--color-border`, `--color-accent`,
  `--status-ok|warn|danger|info|neutral`, `--chart-1..6`, spacing, radius, font stack). Components use only tokens.
- Preference `light | dark | system` stored in `aerotrack:theme`; `system` resolves via
  `matchMedia('(prefers-color-scheme: dark)')` and follows changes live.
- `public/theme-init.js` applies the resolved `data-theme` before first paint (no flash, no inline script).
- System font stack; no web-font downloads.

## 9. Charts

Recharts inside `components/charts/ChartCard` which provides title, KPI definition tooltip (FR-KPI-04), colours
read from CSS tokens, `ResponsiveContainer`, an `aria-label` summary and a "Show as table" toggle. Animations off
when `prefers-reduced-motion`. Chart data comes only from `lib/kpi.ts` functions — no KPI arithmetic in JSX.

## 10. Accessibility (NFR-08, WCAG 2.1 AA target)

Semantic landmarks (`header`, `nav`, `main`), skip link, visible focus, focus moved to page `<h1>` on route change;
all controls keyboard-operable; dialogs trap and restore focus; form fields have labels, `aria-invalid` and
`aria-describedby` errors; status never by colour alone (text + icon); contrast ≥ 4.5:1 in both themes; tables use
`<th scope>` and announce result counts; responsive down to 360 px (sidebar becomes a drawer < 900 px).

## 11. Testing strategy

| Level | Scope | Location |
|---|---|---|
| Unit | `domain/*` (validation, status tables incl. negative cases, rules, alerts), `lib/kpi.ts` with fixed `now` and hand-computed expectations, `data/*` (CRUD, soft delete, audit, migrations, corruption fallback, quota error) | colocated `*.test.ts` |
| Component | AppShell (banner, nav), Dashboard (KPIs from fixture), Procurement (create/edit/search/filter/delete persists across remount), Settings (theme, reset), NotFound | `src/pages/*.test.tsx` |
| Guardrail | Forbidden wording scan (`airworthy`, `return to service`, `eligible for installation`), banner on every route, seed uses `SYN-`/`example.com` | `src/test/guardrails.test.ts` |
| Manual/E2E | Smoke on `npm run preview` + deployed preview; Playwright deferred to v2 `[ASSUMPTION]` | docs/test-report.md |

Tests use deterministic fixtures, no network, `localStorage` cleared in `beforeEach`. Never skip a failing test.

## 12. Scripts, lint and build

`dev`, `build` (`tsc -b && vite build`), `preview`, `lint` (`--max-warnings=0`), `typecheck`, `test`
(`vitest run`), `test:watch`, `test:coverage`, `check` (lint + typecheck + test + build). ESLint flat config:
`@eslint/js` recommended, `typescript-eslint` recommended, `react-hooks`, `react-refresh`, `jsx-a11y`
recommended; `no-restricted-imports` blocks `react`/`@/pages`/`@/components` imports from `src/domain` and `src/lib`.

## 13. Netlify (root `netlify.toml`)

| Setting | Value |
|---|---|
| `[build] base` | `web` |
| `[build] command` | `npm run build` (Netlify runs `npm ci` automatically when `package-lock.json` exists) |
| `[build] publish` | `dist` (relative to base) |
| `[build.environment] NODE_VERSION` | `22` |
| SPA redirect | `[[redirects]] from = "/*" to = "/index.html" status = 200` |
| Headers `/*` | `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'` · `X-Content-Type-Options: nosniff` · `Referrer-Policy: strict-origin-when-cross-origin` · `X-Frame-Options: DENY` · `Permissions-Policy: camera=(), microphone=(), geolocation=()` |
| Headers `/assets/*` | `Cache-Control: public, max-age=31536000, immutable` (hashed file names) |

`style-src 'unsafe-inline'` is accepted for React/Recharts inline `style` attributes; scripts stay strict. External
links on the Resources page are plain `<a target="_blank" rel="noopener noreferrer">` and need no CSP entry.

## 14. CI (GitHub Actions `.github/workflows/ci.yml`)

Trigger: push and pull_request on `main`. One job, `ubuntu-latest`, `defaults.run.working-directory: web`:
`actions/checkout` → `actions/setup-node` (node 22, npm cache on `web/package-lock.json`) → `npm ci` →
`npm run lint` → `npm run typecheck` → `npm test` → `npm run build` → `npm audit --omit=dev --audit-level=high`.
Any failure fails the job. No secrets are used by CI.

## 15. Security considerations

- **No secrets:** no API keys, tokens, `.env` or backend URLs exist in v1; nothing to leak. Secret scanning remains
  a CI follow-up for v2.
- **Input handling:** all user text rendered through React (auto-escaped); no `dangerouslySetInnerHTML`, no
  `eval`, no HTML/Markdown rendering of user input; URLs in data are not fetched. Validation on every form.
- **Imported/stored data is untrusted:** the load path validates shape before use (§6).
- **localStorage is per browser profile**, readable by any script on the origin and editable by the user: audit
  log and soft delete are *advisory*, not tamper-proof. No personal data beyond a display name.
- CSP and headers per §13; dependencies pinned with a committed lockfile and `npm audit` in CI.
- Threat model and review: Zara (T8, T14). High/Critical findings override this document.

## 16. Non-functional targets (v1)

| ID | Target | Verification |
|---|---|---|
| NFR-01 | Usable 360 px → 1920 px | Manual check at 360/768/1280 px |
| NFR-02 | UTC ISO storage, local display via `Intl` | Unit tests on `format.ts` |
| NFR-04 | Every create/update/delete/status change audited; soft delete only | Data-layer unit tests |
| NFR-06 | Validation on all forms | Validation unit tests + form component tests |
| NFR-07 | Synthetic seed only | Guardrail test |
| NFR-08 | WCAG 2.1 AA target; jsx-a11y lint clean | Lint + manual keyboard/contrast review |
| NFR-09 | Status rules and KPIs tested | Vitest |
| NFR-10 (scaled) | First load ≤ 2 s on broadband; initial JS ≤ 250 KB gzip (Recharts lazy-loaded with Dashboard); table interactions < 100 ms with seed (~hundreds of records); 5,000-record store ops < 200 ms in a perf unit test | Build output sizes, perf test |
| Reliability | Corrupt storage never crashes the app | Unit test |

## 17. Known limitations (v1)

1. **No authentication or server-side RBAC** (NFR-05 deferred): a single demo actor; BR-01 segregation of duties
   cannot be enforced meaningfully. v2 with Supabase Auth + RLS.
2. Data is **per browser**: not shared between users or devices; clearing site data loses it (Export provides a JSON copy).
3. Audit log and history are not tamper-proof; storage limit ~5 MB per origin, so NFR-10's 10k-unit scale is not met.
4. Unknown URLs return HTTP 200 (SPA redirect) and render the client-side 404 page.
5. No document file storage: documents are metadata references only (synthetic, "SYNTHETIC — NOT A REAL CERTIFICATE").
6. No E2E browser tests in CI in v1.

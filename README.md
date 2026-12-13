# AeroTrack

AeroTrack is a web application prototype that digitises aviation procurement, spare-parts tracking, component/engine
repair (MRO) and international logistics for a small materials team.

> **Educational prototype — synthetic data only — not a certified aviation maintenance or airworthiness system. Not for operational use.**

## Assignment 2
Live site: https://aerotrack-v2.netlify.app (separate Netlify project built from `main`; Assignment 1 stays frozen at
https://aerotrack-mro.netlify.app, tag `v1.0-assignment-1`, [ADR-0007](docs/decisions/ADR-0007-assignment-1-preservation-and-deployment.md)).
- **Sign-in:** Supabase email/password and Google, roles (`viewer`, `super_admin`), TOTP MFA for privileged actions ([ADR-0008](docs/decisions/ADR-0008-auth-roles-mfa-and-previews.md)).
- **Exchange rates:** Frankfurter, with a "retrieved at" label and offline fallback ([ADR-0011](docs/decisions/ADR-0011-external-data-and-multi-currency.md)).
- **PWA:** installable, offline page, update prompt, service-worker kill switch ([ADR-0010](docs/decisions/ADR-0010-pwa-caching-update-and-kill-switch.md)).
- **How It Works:** in-app page explaining the system (`/how-it-works`).
- **Data safety:** local-data schema versioning and safe evolution ([ADR-0013](docs/decisions/ADR-0013-local-data-safety-schema-evolution.md)).
- **Local AI:** Gemma 4 E2B and Qwen fallback with self-hosted LiteRT runtime and integrity checks ([ADR-0014](docs/decisions/ADR-0014-local-ai-runtime-integrity.md)); no paid AI API ([ADR-0006](docs/decisions/ADR-0006-local-ai-instead-of-claude-api.md)).
- **Agent Console pipeline:** the local model proposes a change to an allow-listed file, a `super_admin` approves it with
  MFA, a pull request is opened, the `build` and `path-policy` checks must pass, then a controlled merge triggers a
  redeploy ([ADR-0012](docs/decisions/ADR-0012-agent-change-pipeline.md), [ADR-0009](docs/decisions/ADR-0009-netlify-functions-secrets-and-fail-closed.md)). Server-side secrets exist only in Netlify Functions variables.
- **Owner deploy steps:** [docs/devops/deploy-a2.md](docs/devops/deploy-a2.md) (rollback: [runbook](docs/devops/runbook.md)).
- Plan and status: [docs/assignment-2-roadmap.md](docs/assignment-2-roadmap.md).

The sections below describe the Assignment 1 baseline (localStorage only, no backend); sign-in and the pipeline add
Netlify Functions and Supabase for auth, roles and audit only. Business data stays in the browser.

## Features
Dashboard, Procurement, Spare Parts, Repairs, Logistics, Suppliers, Alerts, AI Experts, Resources, Settings.

**AI Experts (local AI agent console):** chat with the 18 project agents from `.claude/agents/` using a small
language model that runs **entirely in your browser**. There are no API keys, no paid APIs and no cloud AI service, and
conversations never leave your device.
- **Models:** Gemma 4 E2B on Google LiteRT-LM (WebGPU, 2.34 GB download), or the small fallback Qwen2.5-0.5B-Instruct
  on Transformers.js (≈ 0.5 GB, runs on WebGPU or the CPU).
- **Consent first:** nothing is downloaded until you tick the consent box. Then you see download progress,
  initialisation status and a device compatibility report.
- **Grounded answers:** each agent answers from its persona, instructions, skills, knowledge folder, the research
  documents and your AeroTrack synthetic data, and lists the sources it used. History is kept in this browser.
- **Questions about your records:** agents run exact read-only queries on your current data: open orders with documented reasons ("Reason not recorded" when none), overdue orders by supplier, delayed repairs, outstanding spend, and parts, suppliers, shipments and alerts. Answers show these as tables, kept separate from the labelled AI explanation.
- **Ask the Whole Team:** relevant specialist personas answer, then the orchestrator consolidates. All personas share
  one local model.
- **Create New Agent:** the model drafts a new expert; you review, edit and approve it, and it is saved in this
  browser and ready to chat.
- Details, model evaluation and the security policy: [docs/local-ai-architecture.md](docs/local-ai-architecture.md).

## Tech stack
React 19, TypeScript, Vite, React Router, Recharts, lucide-react; local AI with `@litert-lm/core` (Gemma 4 E2B) and `@huggingface/transformers` (fallback model); Vitest + Testing Library; ESLint. Static hosting on Netlify.

## Local development
Prerequisite: Node 22.
```
cd web
npm ci
npm run dev        # http://localhost:5173
npm run check      # lint + typecheck + tests + build
```

## Repository layout
| Path | Content |
|---|---|
| `web/` | The application (Vite + React); `web/src`, `web/public` |
| `netlify.toml` | Netlify build settings, SPA redirect, security headers |
| `.github/workflows/ci.yml` | CI: lint, typecheck, test, build, audit, secret scan |
| `scripts/secret-scan.sh` | Grep-based secret scan used by CI |
| `docs/` | Research (01-13), requirements, architecture, data model, security, DevOps, handoffs |
| `.claude/`, `knowledge/` | AI agent team definitions, skills and per-agent knowledge |

## Data and persistence
All data is synthetic and stored in the browser's localStorage. Use Settings to reset demo data. There is no backend,
no accounts and no secrets or environment variables. Data is unencrypted and per browser.

## Deploy to Netlify
Settings are read from `netlify.toml` (base `web`, build `npm run build`, publish `web/dist`). No environment variables are needed.

**Option A - Netlify UI:** Add new site > Import from GitHub > repo `elifbguneyli/AeroTrack`, branch `main` > Deploy.

**Option B - Netlify CLI:**
```
npm i -g netlify-cli
netlify login
netlify init                      # or: netlify deploy --build   (draft deploy)
netlify deploy --build --prod
```

**Local AI on Netlify:** no API keys or environment variables are needed. Model weights are not part of the deploy: the browser downloads them from Hugging Face after the user consents. The WASM runtimes load from pinned jsDelivr paths allowed by the CSP in `netlify.toml`.

**Post-deploy checks:** (1) open a deep link and refresh, no 404; (2) `curl -sI <site-url>` shows CSP, COOP, CORP, HSTS and the other headers; (3) theme toggle persists and there is no flash; (4) edits persist after reload and Settings reset works; (5) on a WebGPU laptop, open AI Experts, start Gemma 4 E2B and ask one question (check the browser console for CSP errors). Details and rollback: [runbook](docs/devops/runbook.md), [environments](docs/devops/environments.md).

## Documentation
- [Product requirements](docs/product-requirements.md)
- [Software architecture](docs/software-architecture.md)
- [Data model](docs/data-model.md)
- [Test report](docs/test-report.md) (produced by QA)
- [Security review](docs/security-review.md) (produced by security review; see also [threat model](docs/security/threat-model.md))
- [Agent execution log](docs/agent-execution-log.md)
- [Expert roster](docs/expert-roster.md)
- Research knowledge base: [docs/README.md](docs/README.md)

## AI agent team
The project is built by a team of AI subagents (orchestrator, domain, design, engineering, QA, security, DevOps).
Rules and roster: [CLAUDE.md](CLAUDE.md).

## License
No license specified; educational use only.

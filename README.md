# AeroTrack

AeroTrack is a web application prototype that digitises aviation procurement, spare-parts tracking, component/engine
repair (MRO) and international logistics for a small materials team.

> **Educational prototype — synthetic data only — not a certified aviation maintenance or airworthiness system. Not for operational use.**

## Features
Dashboard, Procurement, Spare Parts, Repairs, Logistics, Suppliers, Alerts, AI Experts, Resources, Settings.

**AI Experts (Agent Console):** browse the 18 project agents from `.claude/agents/` (persona, model, skills, knowledge
folder, research), pick suggested business questions, and copy a ready-to-run Claude Code command
(`claude --agent <id> '...'`) or a prompt with context. "Ask the Whole Team" routes to the orchestrator and "Create New
Agent" prepares a request for the meta agent. No AI model runs in the browser yet and no answers are simulated; the
recommended key-free local AI design (Gemma 4 E2B on WebGPU) is in [docs/local-ai-architecture.md](docs/local-ai-architecture.md).

## Tech stack
React 19, TypeScript, Vite, React Router, Recharts, lucide-react; Vitest + Testing Library; ESLint. Static hosting on Netlify.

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

**Post-deploy checks:** (1) open a deep link and refresh, no 404; (2) `curl -sI <site-url>` shows CSP, COOP, CORP, HSTS and the other headers; (3) theme toggle persists and there is no flash; (4) edits persist after reload and Settings reset works. Details and rollback: [runbook](docs/devops/runbook.md), [environments](docs/devops/environments.md).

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

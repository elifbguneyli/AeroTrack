# Worked example 2 (Viktor): Assignment 2 context (C4 level 1, draft for the interview)
```mermaid
flowchart LR
  U[User / super_admin<br/>browser or installed PWA] --> APP[AeroTrack SPA<br/>React + local AI Gemma 4]
  APP -->|business data| LS[(localStorage)]
  APP -->|sign-in, roles, proposals read| SB[(Supabase Auth + Postgres + RLS)]
  APP -->|rates / holidays| EXT[Frankfurter · Nager.Date]
  APP -->|privileged calls + JWT| FN[Netlify Functions<br/>requireRole super_admin]
  FN -->|secret key| SB
  FN -->|fine-grained token| GH[GitHub: branch, PR, merge]
  GH -->|CI checks| GA[GitHub Actions]
  GH -->|main updated| NF[Netlify build & deploy]
  APP -->|model download after consent| HF[Hugging Face]
```
Invariants: no secret in the SPA; model never holds a credential; business data unchanged (ADR-0002); demo mode without Supabase.

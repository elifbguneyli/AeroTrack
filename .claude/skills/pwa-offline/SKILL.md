---
name: pwa-offline
description: "AeroTrack PWA conventions: manifest and icons, installability, vite-plugin-pwa service worker, caching rules (what never to cache), offline fallback and update prompt. Use when designing, building or testing installability, offline behaviour or mobile layouts."
---
# PWA and offline

Research: `docs/research/a2-03-pwa.md`.

- Manifest: `name`, `short_name`, `start_url: "/"`, `scope: "/"`, `display: "standalone"`, theme/background colours from
  tokens, icons 192 and 512 PNG plus a `maskable` icon; `apple-touch-icon` for iOS.
- Service worker: `vite-plugin-pwa` `generateSW`, `registerType: 'prompt'`, `navigateFallback` to the app shell,
  `navigateFallbackDenylist` for `/.netlify/functions/`.
- Never precache ONNX Runtime WASM or model files; never cache Supabase, functions or GitHub responses.
- External API responses: stale-while-revalidate with a visible "retrieved at" label.
- Offline page explains what works offline (demo data, cached pages) and what does not (sign-in, Agent Console
  approvals, live rates).
- Tests: manifest validity (unit), installability (Lighthouse/DevTools evidence), Playwright offline reload, mobile
  390×844 e2e unchanged.

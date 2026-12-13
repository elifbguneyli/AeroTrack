# Reference notes — Mateo — Mobile / PWA Engineer

Retrieved/checked: 2026-12-12 unless stated · Evidence tags as in docs/README.md · Assignment 2 research index: `docs/research/README.md`

## Key notes for Assignment 2
- Installability (MDN): manifest linked on every page; name/short_name; icons 192 and 512; start_url; display/display_override; HTTPS.
- vite-plugin-pwa generateSW; dev SW only with devOptions.enabled; navigateFallback for the shell.
- Never precache the ~27 MB ONNX Runtime WASM or model files; never cache Supabase, functions or GitHub (example 02).
- iOS has no beforeinstallprompt — provide Add to Home Screen guidance.

## Research to read

- `docs/research/a2-03-pwa.md`
- `docs/local-ai-architecture.md`

## Official sources

| Source | URL | Retrieved | Evidence |
|---|---|---|---|
| MDN — Making PWAs installable | https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable | 2026-12-12 | `[VERIFIED]` |
| web.dev — Web app manifest | https://web.dev/learn/pwa/web-app-manifest | 2026-12-12 | `[VERIFIED]` |
| MDN — manifest icons | https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/icons | 2026-12-12 | `[VERIFIED]` |
| Vite PWA — guide (development, generateSW) | https://vite-pwa-org.netlify.app/guide/development | 2026-12-12 | `[VERIFIED]` |

## Worked examples
See `examples/` (indexed in README.md). Executable ones run with `node scripts/run-knowledge-examples.mjs`.

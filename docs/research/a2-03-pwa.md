# A2 Research 03 — Progressive Web App (installability and offline fallback)

Status: Research · Retrieved: 2026-12-12 · Owner: Mateo (pwa-mobile-engineer) · Reviewers: Wren, Sable, Owen, Zara

## 1. Installability (official)
| Requirement | Source |
|---|---|
| A web app manifest linked from **every page** (`<link rel="manifest">`) | MDN "Making PWAs installable" https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable `[VERIFIED]` |
| Required members (Chromium): `name` or `short_name`, `icons` with a **192 px and a 512 px** icon, `start_url`, `display` and/or `display_override` | MDN (same page) `[VERIFIED]` |
| `display`: `fullscreen`, `standalone`, `minimal-ui` or `browser`; most apps use `standalone` | web.dev https://web.dev/learn/pwa/web-app-manifest `[VERIFIED]` |
| Icons member reference (`src`, `sizes`, `type`, `purpose` incl. `maskable`) | MDN https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/icons `[VERIFIED]` |
| Served over HTTPS | MDN `[VERIFIED]` (Netlify serves HTTPS) |

iOS/iPadOS: no `beforeinstallprompt`; users add via Share → Add to Home Screen; provide `apple-touch-icon`
`[NEEDS VERIFICATION]` for current Safari behaviour.

## 2. Service worker with vite-plugin-pwa (Workbox)
- Docs: https://vite-pwa-org.netlify.app/guide/ (development guide read: https://vite-pwa-org.netlify.app/guide/development) `[VERIFIED]`.
- Strategy `generateSW` precaches the build output; `workbox.navigateFallback` serves the app shell for navigations;
  use `navigateFallbackDenylist` for paths that must hit the network (e.g. `/.netlify/functions/`) `[VERIFIED]` (option names) .
- Development: the SW only runs in dev when `devOptions.enabled: true` `[VERIFIED]`.
- Update flow: `registerType: 'prompt'` shows a "New version available — reload" prompt instead of silently swapping
  code mid-session `[ASSUMPTION]` (recommended for an app with unsaved forms).

## 3. AeroTrack-specific caching rules
| Resource | Rule | Why |
|---|---|---|
| App shell (HTML, JS, CSS, icons) | Precache | Offline start |
| Offline fallback page | Precache; shown for navigations when offline and not cached | Requirement R11 |
| ONNX Runtime WASM (~27 MB in `dist/assets`) | **Exclude** from precache (`globIgnores`) | Would make every install download 27 MB |
| Hugging Face model files | Never intercept | Already cached by `web/src/ai/download.ts` in Cache API `aerotrack-local-models-v1` |
| LiteRT-LM WASM (jsDelivr) | Never intercept | CSP-pinned path; runtime handles its own fetch |
| `/.netlify/functions/*`, Supabase, GitHub | **Network only**, never cached | Authenticated / per-user responses |
| Frankfurter / Nager responses | Stale-while-revalidate with max age | Offline shows last value with its date |

## 4. Offline behaviour of existing data
Business data already lives in localStorage and works offline. Authentication requires the network: offline users
can keep using the demo data; privileged Agent Console actions are disabled with a clear message.

## 5. Verification
Chrome DevTools Application panel (manifest, SW), Lighthouse PWA/installability checks, Playwright: load → go
offline (`context.setOffline(true)`) → reload → fallback or cached route renders, no console errors.

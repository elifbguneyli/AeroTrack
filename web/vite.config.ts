/// <reference types="vitest/config" />
import { createReadStream, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { resolveCommit } from './scripts/commit.mjs';

/**
 * Dev server only: serves the locked LiteRT-LM runtime files at /litert/<version>/ straight from node_modules, so
 * `npm run dev` matches production (ADR-0014 §1). Builds copy and hash-check them in scripts/copy-litert-runtime.mjs.
 */
function litertDevRuntime(): Plugin {
  const lock = JSON.parse(readFileSync(new URL('./src/ai/litert-runtime.lock.json', import.meta.url), 'utf8')) as { version: string; files: { path: string }[] };
  const names = new Set(lock.files.map((f) => f.path.replace(/^wasm\//, '')));
  const prefix = `/litert/${lock.version}/`;
  return {
    name: 'aerotrack-litert-dev-runtime',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0] ?? '';
        const name = url.startsWith(prefix) ? url.slice(prefix.length) : '';
        if (!names.has(name)) return next();
        res.setHeader('Content-Type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
        createReadStream(fileURLToPath(new URL(`./node_modules/@litert-lm/core/wasm/${name}`, import.meta.url))).pipe(res);
      });
    },
  };
}

/**
 * PWA (ADR-0010): precache the app shell only. No runtime caching at all, so Frankfurter, Supabase, Netlify
 * Functions, GitHub, Hugging Face, /version.json and /sw.js always go to the network. The model cache
 * (aerotrack-local-models-v1) is not a Workbox cache and is never touched by the SW.
 */
const pwa = VitePWA({
  registerType: 'prompt',
  injectRegister: false,
  manifest: {
    name: 'AeroTrack',
    short_name: 'AeroTrack',
    description: 'Educational prototype for aviation procurement and repair management. Synthetic data only.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: '#0f2340',
    background_color: '#f4f6f9',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    cacheId: 'aerotrack-sw',
    globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
    globIgnores: ['litert/**', '**/*.wasm', '**/*.onnx', '**/ort-wasm*', 'version.json'],
    navigateFallback: '/index.html',
    navigateFallbackDenylist: [/^\/\.netlify\//, /^\/version\.json/, /^\/litert\//],
    cleanupOutdatedCaches: true,
    skipWaiting: false,
    clientsClaim: false,
    runtimeCaching: [],
  },
});

export default defineConfig({
  plugins: [react(), litertDevRuntime(), pwa],
  define: {
    __APP_COMMIT__: JSON.stringify(resolveCommit()),
    // Explicit opt-in to register the SW outside the production hostname (e.g. local offline tests): PWA_REGISTER=1.
    __PWA_REGISTER__: JSON.stringify(process.env.PWA_REGISTER === '1'),
  },
  // The AI Experts console reads ../.claude/agents, ../.claude/skills and ../knowledge at build time.
  server: { fs: { allow: ['..'] } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    css: false,
    coverage: { provider: 'v8', include: ['src/**/*.{ts,tsx}'], exclude: ['src/test/**', 'src/**/*.test.*'] },
  },
});

/// <reference types="vitest/config" />
import { createReadStream, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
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

export default defineConfig({
  plugins: [react(), litertDevRuntime()],
  define: { __APP_COMMIT__: JSON.stringify(resolveCommit()) },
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

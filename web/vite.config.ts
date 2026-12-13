/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolveCommit } from './scripts/commit.mjs';

export default defineConfig({
  plugins: [react()],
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

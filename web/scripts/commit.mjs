// Shared by vite.config.ts (__APP_COMMIT__) and write-version-json.mjs so the bundle and version.json never disagree.
import { execSync } from 'node:child_process';

export const HEX40 = /^[0-9a-f]{40}$/;

/** Netlify COMMIT_REF, else `git rev-parse HEAD`, else "local". */
export function gitHead() {
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

export function resolveCommit(env = process.env, git = gitHead) {
  const ref = (env.COMMIT_REF ?? '').trim().toLowerCase();
  if (HEX40.test(ref)) return ref;
  const head = git();
  if (HEX40.test(head)) return head;
  return 'local';
}

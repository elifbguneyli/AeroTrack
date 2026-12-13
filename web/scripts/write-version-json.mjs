// Writes dist/version.json per docs/architecture/version-json-contract.md. Run after `vite build`. Fails closed.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { HEX40, resolveCommit, gitHead } from './commit.mjs';

const CONTEXTS = ['production', 'deploy-preview', 'branch-deploy'];
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function validateFlags(raw) {
  let flags;
  try {
    flags = JSON.parse(raw);
  } catch {
    throw new Error('release-flags.json is not valid JSON');
  }
  if (flags === null || typeof flags !== 'object' || Array.isArray(flags)) throw new Error('release-flags.json must be an object');
  const keys = Object.keys(flags).sort().join(',');
  if (keys !== 'minClientCommit,security') throw new Error('release-flags.json must have exactly the keys security and minClientCommit');
  if (typeof flags.security !== 'boolean') throw new Error('release-flags.json: security must be a boolean');
  if (flags.minClientCommit !== null && !(typeof flags.minClientCommit === 'string' && HEX40.test(flags.minClientCommit))) {
    throw new Error('release-flags.json: minClientCommit must be null or 40 lower-case hex');
  }
  return flags;
}

export function schemaVersion(typesSource) {
  const m = /export const SCHEMA_VERSION = (\d+);/.exec(typesSource);
  if (!m || Number(m[1]) < 1) throw new Error('SCHEMA_VERSION not found in web/src/domain/types.ts');
  return Number(m[1]);
}

const DIST_SECRETS = [/sb_secret_[A-Za-z0-9_-]{16,}/, /gh[pousr]_[A-Za-z0-9]{36}/, /github_pat_[A-Za-z0-9_]{22,}/, /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}/];

/** Build guard: the publishable key must carry the publishable prefix (a secret key must never reach the bundle). */
export function checkPublishableKey(env) {
  const k = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (k !== undefined && k !== '' && !k.startsWith('sb_publishable_')) {
    throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY must start with sb_publishable_');
  }
}

/** Returns the names of dist files that contain a secret-shaped string. */
export function findDistSecrets(files) {
  return files.filter(({ text }) => DIST_SECRETS.some((re) => re.test(text))).map(({ path }) => path);
}

function readDist(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, e.name);
    if (e.isDirectory()) out.push(...readDist(path));
    else out.push({ path, text: readFileSync(path, 'latin1') });
  }
  return out;
}

export function buildVersion({ env = process.env, flagsRaw, typesSource, now = new Date(), git = gitHead }) {
  const flags = validateFlags(flagsRaw);
  checkPublishableKey(env);
  const commit = resolveCommit(env, git);
  const context = CONTEXTS.includes(env.CONTEXT) ? env.CONTEXT : 'dev';
  if (context === 'production' && commit === 'local') throw new Error('production build without a resolvable commit');
  const out = { app: 'aerotrack', commit, context, builtAt: now.toISOString(), schemaVersion: schemaVersion(typesSource), security: flags.security };
  if (flags.minClientCommit) out.minClientCommit = flags.minClientCommit;
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    if (!existsSync(join(root, 'dist'))) throw new Error('dist/ not found; run vite build first');
    const bad = findDistSecrets(readDist(join(root, 'dist')));
    if (bad.length) throw new Error(`secret-shaped string in dist: ${bad.join(', ')}`);
    const v = buildVersion({
      flagsRaw: readFileSync(join(root, 'release-flags.json'), 'utf8'),
      typesSource: readFileSync(join(root, 'src/domain/types.ts'), 'utf8'),
    });
    writeFileSync(join(root, 'dist/version.json'), JSON.stringify(v) + '\n');
    console.log(`version.json written (commit ${v.commit.slice(0, 7)}, context ${v.context})`);
  } catch (e) {
    console.error(`write-version-json FAILED: ${e.message}`);
    process.exit(1);
  }
}

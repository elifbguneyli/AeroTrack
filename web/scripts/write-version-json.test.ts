import { describe, expect, it } from 'vitest';
import { buildVersion, validateFlags, checkPublishableKey, findDistSecrets } from './write-version-json.mjs';

const FLAGS = '{"security":false,"minClientCommit":null}';
const TYPES = 'export const SCHEMA_VERSION = 1;';
const SHA = 'a'.repeat(40);
const base = { flagsRaw: FLAGS, typesSource: TYPES, now: new Date('2026-12-13T00:00:00Z') };

describe('write-version-json', () => {
  it('uses COMMIT_REF and CONTEXT when valid', () => {
    const v = buildVersion({ ...base, env: { COMMIT_REF: SHA, CONTEXT: 'production' } });
    expect(v).toEqual({ app: 'aerotrack', commit: SHA, context: 'production', builtAt: '2026-12-13T00:00:00.000Z', schemaVersion: 1, security: false });
  });
  it('falls back to dev context and a 40-hex or local commit', () => {
    const v = buildVersion({ ...base, env: { COMMIT_REF: 'nothex', CONTEXT: 'weird' } });
    expect(v.context).toBe('dev');
    expect(v.commit === 'local' || /^[0-9a-f]{40}$/.test(v.commit)).toBe(true);
  });
  it('rejects bad release flags', () => {
    for (const bad of ['{', '[]', '{"security":false}', '{"security":"no","minClientCommit":null}', '{"security":false,"minClientCommit":"abc"}', '{"security":false,"minClientCommit":null,"x":1}']) {
      expect(() => validateFlags(bad)).toThrow();
    }
  });
  it('emits minClientCommit only when set', () => {
    const v = buildVersion({ ...base, flagsRaw: `{"security":true,"minClientCommit":"${SHA}"}`, env: { COMMIT_REF: SHA } });
    expect(v.minClientCommit).toBe(SHA);
    expect(v.security).toBe(true);
  });
  it('non-hex COMMIT_REF falls back to git, then to local', () => {
    expect(buildVersion({ ...base, env: { COMMIT_REF: 'zz' }, git: () => SHA }).commit).toBe(SHA);
    expect(buildVersion({ ...base, env: { COMMIT_REF: 'zz' }, git: () => '' }).commit).toBe('local');
  });
  it('production without a usable commit throws', () => {
    expect(() => buildVersion({ ...base, env: { CONTEXT: 'production' }, git: () => '' })).toThrow(/production/);
  });
  it('fails the build for a publishable key without the sb_publishable_ prefix', () => {
    expect(() => checkPublishableKey({ VITE_SUPABASE_PUBLISHABLE_KEY: 'other-' + 'x'.repeat(20) })).toThrow();
    expect(() => buildVersion({ ...base, env: { VITE_SUPABASE_PUBLISHABLE_KEY: 'nope' } })).toThrow();
    expect(() => checkPublishableKey({ VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_' + 'x'.repeat(20) })).not.toThrow();
    expect(() => checkPublishableKey({})).not.toThrow();
  });
  it('flags secret-shaped strings in dist, built at runtime', () => {
    const t = (s: string) => [{ path: 'a.js', text: s }];
    expect(findDistSecrets(t('k=sb_secret' + '_' + 'a'.repeat(24)))).toEqual(['a.js']);
    expect(findDistSecrets(t('t=gh' + 'p_' + 'a'.repeat(36)))).toEqual(['a.js']);
    expect(findDistSecrets(t('t=github' + '_pat_' + 'a'.repeat(30)))).toEqual(['a.js']);
    expect(findDistSecrets(t('e' + 'yJ' + 'a'.repeat(12) + '.e' + 'yJ' + 'b'.repeat(12)))).toEqual(['a.js']);
    expect(findDistSecrets(t('console.log(1)'))).toEqual([]);
  });
});

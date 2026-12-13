import { describe, expect, it } from 'vitest';
import { readPublicConfig } from './publicConfig';

// Synthetic, obviously fake values.
const URL_OK = 'https://demo-project.invalid';
const KEY_OK = 'sb_publishable_demo1234567890';

describe('readPublicConfig', () => {
  it('is demo mode when both values are absent', () => {
    expect(readPublicConfig({})).toEqual({ authEnabled: false, supabaseUrl: null, supabasePublishableKey: null });
  });
  it('is demo mode when only one value is present', () => {
    expect(readPublicConfig({ VITE_SUPABASE_URL: URL_OK }).authEnabled).toBe(false);
    expect(readPublicConfig({ VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK }).authEnabled).toBe(false);
  });
  it('is demo mode for the .env.example placeholders', () => {
    const c = readPublicConfig({
      VITE_SUPABASE_URL: 'https://your-project-ref.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'your-publishable-key-here',
    });
    expect(c.authEnabled).toBe(false);
  });
  it('is demo mode for blank values and non-https or malformed URLs', () => {
    expect(readPublicConfig({ VITE_SUPABASE_URL: '  ', VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK }).authEnabled).toBe(false);
    expect(readPublicConfig({ VITE_SUPABASE_URL: 'http://demo-project.invalid', VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK }).authEnabled).toBe(false);
    expect(readPublicConfig({ VITE_SUPABASE_URL: 'not a url', VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK }).authEnabled).toBe(false);
  });
  it('is demo mode for a key without the publishable prefix (for example a secret key)', () => {
    const wrong = 'sb_secret' + '_' + 'a'.repeat(24);
    expect(readPublicConfig({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: wrong }).authEnabled).toBe(false);
  });
  it('enables auth for two real-shaped values', () => {
    expect(readPublicConfig({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_PUBLISHABLE_KEY: KEY_OK })).toEqual({
      authEnabled: true,
      supabaseUrl: URL_OK,
      supabasePublishableKey: KEY_OK,
    });
  });
});

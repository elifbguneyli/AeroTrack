import { safeNext } from './safeRedirect';

const ORIGIN = 'https://aerotrack-v2.netlify.app';

describe('safeNext (open-redirect protection)', () => {
  it.each([
    ['/ai-experts?tab=proposals#top', '/ai-experts?tab=proposals#top'],
    ['/account', '/account'],
  ])('keeps same-origin path %s', (input, expected) => {
    expect(safeNext(input, ORIGIN)).toBe(expected);
  });

  it.each([
    'https://evil.example.net/steal',
    '//evil.example.net',
    '/\\evil.example.net',
    '\\\\evil.example.net',
    'javascript:alert(1)',
    'data:text/html,hi',
    '/%2f%2fevil.example.net',
    'ai-experts',
    '/auth/callback',
    '/auth',
    ' /account',
    '',
    null,
    undefined,
  ])('falls back to / for %j', (input) => {
    expect(safeNext(input as string | null | undefined, ORIGIN)).toBe('/');
  });
});

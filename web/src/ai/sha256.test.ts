/** In-house streaming SHA-256 (ADR-0014 §2): NIST FIPS 180-4 / CAVP vectors and chunk-boundary checks. */
import { Sha256, sha256Hex, toHex } from './sha256';

async function reference(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
}

function pseudoRandom(n: number, seed = 12345): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(n);
  let x = seed;
  for (let i = 0; i < n; i++) {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    out[i] = x >>> 24;
  }
  return out;
}

describe('SHA-256 NIST test vectors', () => {
  it('"abc" (one block)', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('empty string', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });
  it('448-bit message (two blocks)', () => {
    expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
  });
  it('896-bit message', () => {
    expect(sha256Hex('abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu'))
      .toBe('cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1');
  });
  it('one million "a" fed in uneven chunks', () => {
    const h = new Sha256();
    const a = new Uint8Array(1_000_000).fill(0x61);
    let off = 0;
    for (const size of [1, 63, 64, 65, 4099, 100_000]) {
      h.update(a.subarray(off, off + size));
      off += size;
    }
    h.update(a.subarray(off));
    expect(h.hex()).toBe('cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
  });
});

describe('SHA-256 streaming behaviour', () => {
  it('matches WebCrypto at every padding edge (55, 56, 63, 64, 119, 120 bytes)', async () => {
    for (const n of [0, 1, 55, 56, 57, 63, 64, 65, 119, 120, 128]) {
      const bytes = pseudoRandom(n, n + 1);
      expect(sha256Hex(bytes), `length ${n}`).toBe(await reference(bytes));
    }
  });

  it('matches WebCrypto on 1,000,003 random bytes in odd 4,099-byte chunks', async () => {
    const bytes = pseudoRandom(1_000_003);
    const h = new Sha256();
    for (let i = 0; i < bytes.length; i += 4099) h.update(bytes.subarray(i, i + 4099));
    expect(h.hex()).toBe(await reference(bytes));
  });

  it('is single-use: update or digest after digest throws', () => {
    const h = new Sha256().update(new Uint8Array([1, 2, 3]));
    h.digest();
    expect(() => h.update(new Uint8Array(1))).toThrow(/after digest/);
    expect(() => h.digest()).toThrow(/twice/);
  });
});

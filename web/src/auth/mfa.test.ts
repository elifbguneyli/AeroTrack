import { callWithStepUp, readStepUp } from './mfa';

const aal2Required = (mfa = 'verify') =>
  new Response(JSON.stringify({ status: 403, code: 'aal2_required', mfa }), { status: 403, headers: { 'content-type': 'application/problem+json' } });
const ok = () => new Response('{}', { status: 200 });

function deps(over: Partial<Parameters<typeof callWithStepUp>[1]> = {}) {
  let n = 0;
  return {
    getToken: vi.fn(async () => `tok-${++n}`),
    prompt: vi.fn(async () => true),
    aal: 'aal2' as string | null,
    ...over,
  };
}

describe('callWithStepUp', () => {
  it('passes a normal response through without prompting', async () => {
    const d = deps();
    const fn = vi.fn(async () => ok());
    expect((await callWithStepUp(fn, d)).status).toBe(200);
    expect(d.prompt).not.toHaveBeenCalled();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('on 403 aal2_required prompts with the server hint and retries once with a fresh token', async () => {
    const d = deps();
    const fn = vi.fn<(t: string) => Promise<Response>>().mockResolvedValueOnce(aal2Required('enroll')).mockResolvedValueOnce(ok());
    expect((await callWithStepUp(fn, d)).status).toBe(200);
    expect(d.prompt).toHaveBeenCalledWith('enroll');
    expect(fn.mock.calls.map((c) => c[0])).toEqual(['tok-1', 'tok-2']);
  });

  it('retries at most once', async () => {
    const d = deps();
    const fn = vi.fn(async () => aal2Required());
    expect((await callWithStepUp(fn, d)).status).toBe(403);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('does not retry when the prompt is cancelled', async () => {
    const d = deps({ prompt: vi.fn(async () => false) });
    const fn = vi.fn(async () => aal2Required());
    expect((await callWithStepUp(fn, d)).status).toBe(403);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('prompts before the first call when the session is not aal2, and calls nothing if cancelled', async () => {
    const d = deps({ aal: 'aal1', prompt: vi.fn(async () => false) });
    const fn = vi.fn(async () => ok());
    const res = await callWithStepUp(fn, d);
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('aal2_required');
    expect(fn).not.toHaveBeenCalled();
  });

  it('returns 401 without a session', async () => {
    const fn = vi.fn(async () => ok());
    expect((await callWithStepUp(fn, deps({ getToken: async () => null }))).status).toBe(401);
    expect(fn).not.toHaveBeenCalled();
  });

  it('readStepUp ignores other 403 codes', async () => {
    expect(await readStepUp(new Response(JSON.stringify({ code: 'forbidden' }), { status: 403 }))).toBeNull();
  });
});

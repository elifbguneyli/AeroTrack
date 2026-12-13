import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthProvider } from './AuthProvider';
import { MfaSection } from './MfaSection';
import { useStepUp } from './useStepUp';
import { MFA_CODE_ERROR } from './messages';
import { mockClient, TEST_USER_ID } from './testClient.test-util';

const VERIFIED = [{ id: 'f-1', factor_type: 'totp', status: 'verified' }];

function wrap(client: SupabaseClient, aal: 'aal1' | 'aal2', ui: React.ReactNode) {
  return render(
    <AuthProvider client={client} fetchRole={async () => ({ userId: TEST_USER_ID, role: 'super_admin', aal })}>
      <MemoryRouter>{ui}</MemoryRouter>
    </AuthProvider>,
  );
}

function Panel({ call }: { call: (t: string) => Promise<Response> }) {
  const { callWithStepUp, stepUpDialog } = useStepUp();
  return (
    <>
      <button type="button" onClick={async () => { const r = await callWithStepUp(call); document.title = `status ${r.status}`; }}>Approve</button>
      {stepUpDialog}
    </>
  );
}

describe('TOTP enrolment (M1) and removal (M4)', () => {
  it('enrols: shows QR and secret once, confirms with challengeAndVerify, then hides them', async () => {
    const { client, auth } = mockClient();
    wrap(client, 'aal1', <MfaSection />);
    await userEvent.click(await screen.findByRole('button', { name: 'Set up authenticator' }));
    expect(await screen.findByAltText(/QR code/)).toBeInTheDocument();
    expect(screen.getByTestId('totp-secret')).toHaveTextContent('SYNSEC1');
    await userEvent.type(screen.getByLabelText(/6-digit code/), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Turn on' }));
    expect(auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'f-new', code: '123456' });
    await waitFor(() => expect(screen.queryByTestId('totp-secret')).toBeNull());
  });

  it('cancel unenrols the unverified factor', async () => {
    const { client, auth } = mockClient();
    wrap(client, 'aal1', <MfaSection />);
    await userEvent.click(await screen.findByRole('button', { name: 'Set up authenticator' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(auth.mfa.unenroll).toHaveBeenCalledWith({ factorId: 'f-new' });
  });

  it('a wrong code shows a neutral error that does not echo the code', async () => {
    const { client, auth } = mockClient();
    auth.mfa.challengeAndVerify.mockResolvedValueOnce({ data: {}, error: { code: 'mfa_verification_failed' } });
    wrap(client, 'aal1', <MfaSection />);
    await userEvent.click(await screen.findByRole('button', { name: 'Set up authenticator' }));
    await userEvent.type(await screen.findByLabelText(/6-digit code/), '654321');
    await userEvent.click(screen.getByRole('button', { name: 'Turn on' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(MFA_CODE_ERROR);
    expect(document.body.textContent).not.toContain('654321');
  });

  it('offers no removal at aal1', async () => {
    const { client } = mockClient({ factors: VERIFIED });
    wrap(client, 'aal1', <MfaSection />);
    expect(await screen.findByText(/verify with a code first/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove authenticator' })).toBeNull();
  });

  it('allows removal at aal2', async () => {
    const { client, auth } = mockClient({ factors: VERIFIED });
    wrap(client, 'aal2', <MfaSection />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove authenticator' }));
    expect(auth.mfa.unenroll).toHaveBeenCalledWith({ factorId: 'f-1' });
  });
});

describe('useStepUp (M2)', () => {
  it('on 403 aal2_required prompts for the code, verifies and retries once', async () => {
    const { client, auth } = mockClient({ factors: VERIFIED });
    const call = vi
      .fn<(t: string) => Promise<Response>>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: 'aal2_required', mfa: 'verify' }), { status: 403 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));
    wrap(client, 'aal2', <Panel call={call} />);
    await waitFor(() => expect(auth.getSession).toHaveBeenCalled());
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    const input = await screen.findByLabelText(/6-digit code/);
    expect(input).toHaveAttribute('autocomplete', 'one-time-code');
    await userEvent.type(input, '111222');
    await userEvent.click(screen.getByRole('button', { name: 'Verify' }));
    await waitFor(() => expect(document.title).toBe('status 200'));
    expect(auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'f-1', code: '111222' });
    expect(call).toHaveBeenCalledTimes(2);
  });

  it('without a verified factor the prompt points to enrolment', async () => {
    const { client } = mockClient();
    const call = vi.fn(async () => new Response(JSON.stringify({ code: 'aal2_required', mfa: 'enroll' }), { status: 403 }));
    wrap(client, 'aal2', <Panel call={call} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(await screen.findByRole('link', { name: 'Account page' })).toHaveAttribute('href', '/account');
  });
});

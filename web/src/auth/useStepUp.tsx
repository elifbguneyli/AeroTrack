// Step-up for privileged calls (approve/commit/merge). Usage:
//   const { callWithStepUp, stepUpDialog } = useStepUp();  render {stepUpDialog} once in the panel;
//   const res = await callWithStepUp((token) => fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body }));
import { useCallback, useState, type ReactNode } from 'react';
import { useAuth } from './authContext';
import { callWithStepUp as core, type AuthorizedCall, type StepUpHint } from './mfa';
import { StepUpDialog } from './StepUpDialog';

interface Pending {
  hint: StepUpHint;
  resolve: (ok: boolean) => void;
}

export function useStepUp(): { callWithStepUp: (fn: AuthorizedCall) => Promise<Response>; stepUpDialog: ReactNode } {
  const auth = useAuth();
  const [pending, setPending] = useState<Pending | null>(null);
  const { client, aal } = auth;

  const prompt = useCallback((hint: StepUpHint) => new Promise<boolean>((resolve) => setPending({ hint, resolve })), []);

  const callWithStepUp = useCallback(
    (fn: AuthorizedCall) =>
      core(fn, {
        getToken: async () => (client ? (await client.auth.getSession()).data.session?.access_token ?? null : null),
        prompt,
        aal,
      }),
    [client, aal, prompt],
  );

  const stepUpDialog = pending ? (
    <StepUpDialog
      hint={pending.hint}
      onDone={(ok) => {
        pending.resolve(ok);
        setPending(null);
      }}
    />
  ) : null;

  return { callWithStepUp, stepUpDialog };
}

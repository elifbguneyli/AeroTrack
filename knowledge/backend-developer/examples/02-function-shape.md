# Worked example 2 (Diego): Netlify Function shape (Phase 4/7)
```ts
// web/netlify/functions/approve-proposal.ts — sketch; default export receives a web Request (docs.netlify.com/build/functions/get-started)
export default async (req: Request) => {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  const auth = await requireRole(req, 'super_admin', deps);        // Sienna's helper
  if (auth.status !== 200) return json(auth.status, { error: auth.error });
  const body = parseApproveBody(await req.text());                  // example 01
  if ('error' in body) return json(400, body);
  // transition via the proposal state machine (Lucas example 01), append audit event, return new state
};
```

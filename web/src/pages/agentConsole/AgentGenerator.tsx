import { useId, useState, type FormEvent } from 'react';
import { CheckCircle2, ClipboardCopy, Sparkles, UserPlus } from 'lucide-react';
import { useLocalAi } from '../../ai/localAiContext';
import { draftToProfile, slugify } from '../../ai/localStore';
import { buildGeneratorPrompt, parseGeneratedAgent, type GeneratedAgentDraft } from '../../ai/prompts';
import { useToast } from '../../components/useToast';
import type { AgentProfile } from '../../lib/agentParser';
import { buildClaudeCommand, buildCreateAgentRequest } from '../../lib/agentPrompts';

const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);

/**
 * Agent Generator: the local model drafts a persona from the user's description; the user reviews, edits and
 * approves it; approved agents are saved in this browser and can be chatted with immediately.
 */
export function AgentGenerator({ meta, existingIds, onApprove, busy, setBusy }: {
  meta: AgentProfile;
  existingIds: string[];
  onApprove: (agent: AgentProfile) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
}) {
  const ai = useLocalAi();
  const toast = useToast();
  const [description, setDescription] = useState('');
  const [draft, setDraft] = useState<GeneratedAgentDraft | null>(null);
  const [raw, setRaw] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | undefined>(undefined);
  const descId = useId();
  const ready = ai.status.state === 'ready';

  const generate = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy || description.trim().length < 15) return;
    setBusy(true);
    setError(null);
    setDraft(null);
    setRaw('');
    let streamed = '';
    setPending('');
    try {
      const text = await ai.generate(buildGeneratorPrompt(description), { maxTokens: 450, temperature: 0.2, onReset: () => { streamed = ''; setPending(''); }, onToken: (t) => { streamed += t; setPending(streamed); } });
      setRaw(text);
      const parsed = parseGeneratedAgent(text);
      if (!parsed) setError('The model’s reply could not be read as an agent definition. Generate again or adjust the description. The raw reply is shown below.');
      setDraft(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(undefined);
      setBusy(false);
    }
  };

  const id = draft ? slugify(draft.firstName, draft.role) : '';
  const duplicate = Boolean(id && existingIds.includes(id));
  const set = <K extends keyof GeneratedAgentDraft>(k: K, v: GeneratedAgentDraft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const valid = Boolean(draft && /^[A-Za-z][A-Za-z'-]{1,39}$/.test(draft.firstName.trim()) && draft.role.trim() && draft.responsibilities.length > 0 && !duplicate);

  const approve = () => {
    if (!draft || !valid) return;
    const profile = draftToProfile(draft, id, []);
    onApprove(profile);
    toast.notify({ tone: 'success', title: `${profile.firstName} saved`, message: 'The new agent is stored in this browser and ready to chat.' });
    setDraft(null);
    setRaw('');
    setDescription('');
  };

  const copyRepoCommand = async () => {
    if (!draft) return;
    const request = buildCreateAgentRequest({ id: id.replace(/^custom-/, ''), firstName: draft.firstName, role: draft.role, purpose: `${draft.responsibilities.join('; ')}. ${draft.instructions}`, model: 'sonnet', skills: [] });
    try {
      await navigator.clipboard.writeText(buildClaudeCommand(meta.id, request));
      toast.notify({ tone: 'success', title: 'Meta-agent command copied', message: 'Run it with Claude Code to add this agent to the repository.' });
    } catch {
      toast.notify({ tone: 'error', title: 'Copy not available' });
    }
  };

  return (
    <section className="card chat-panel" aria-labelledby="gen-title">
      <h2 id="gen-title" className="chat-title"><UserPlus size={18} aria-hidden="true" /> Create New Agent <span className="muted">(with {meta.firstName}, the meta agent)</span></h2>
      <p className="muted">Describe the business expert you need. The local model drafts the persona; you review and edit it before saving. Saved agents live in this browser.</p>
      {!ready && <p className="warn-text">Start the local AI engine above to generate agents.</p>}
      <form className="chat-form" onSubmit={(e) => void generate(e)}>
        <label className="field" htmlFor={descId}>
          <span className="field-label">Describe the expert</span>
          <textarea id={descId} className="input chat-input" rows={3} maxLength={1500} value={description} onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. An expert on aircraft lease returns who checks records and component condition at redelivery" />
        </label>
        <div className="action-row">
          <button type="submit" className="btn btn-primary" disabled={!ready || busy || description.trim().length < 15}><Sparkles size={16} aria-hidden="true" /> Generate draft</button>
        </div>
      </form>
      {pending !== undefined && <pre className="gen-stream" aria-live="polite">{pending || 'Generating on this device…'}</pre>}
      {error && <p className="danger-text" role="alert">{error}</p>}
      {!draft && raw && <pre className="gen-stream">{raw}</pre>}
      {draft && (
        <div className="gen-review" aria-label="Review the generated agent">
          <h3>Review and approve</h3>
          <div className="form-grid">
            <ReviewField label="First name" value={draft.firstName} onChange={(v) => set('firstName', v)} />
            <ReviewField label="Role" value={draft.role} onChange={(v) => set('role', v)} />
            <ReviewField label="Personality" value={draft.personality} onChange={(v) => set('personality', v)} wide />
            <ReviewField label="Communication style" value={draft.communicationStyle} onChange={(v) => set('communicationStyle', v)} wide />
            <ReviewField label="Working approach" value={draft.workingApproach} onChange={(v) => set('workingApproach', v)} wide />
            <ReviewField label="Responsibilities (one per line)" value={draft.responsibilities.join('\n')} onChange={(v) => set('responsibilities', lines(v))} wide multiline />
            <ReviewField label="Expertise (one per line)" value={draft.expertise.join('\n')} onChange={(v) => set('expertise', lines(v))} wide multiline />
            <ReviewField label="Instructions" value={draft.instructions} onChange={(v) => set('instructions', v)} wide multiline />
          </div>
          {duplicate && <p className="danger-text">An agent with this name and role already exists. Change the name or role.</p>}
          {!valid && !duplicate && <p className="warn-text">Complete the first name (one word) and at least one responsibility before approving. Fields the model left empty are yours to fill in.</p>}
          <p className="field-hint">Agent id: <code>{id}</code>. It is stored only in this browser (localStorage) and preloads the four core AeroTrack skills.</p>
          <div className="action-row">
            <button type="button" className="btn btn-primary" disabled={!valid} onClick={approve}><CheckCircle2 size={16} aria-hidden="true" /> Approve and save</button>
            <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)}>Discard</button>
            <button type="button" className="btn btn-ghost" onClick={() => void copyRepoCommand()}><ClipboardCopy size={16} aria-hidden="true" /> Copy meta-agent command (add to repository)</button>
          </div>
        </div>
      )}
    </section>
  );
}

function ReviewField({ label, value, onChange, wide, multiline }: { label: string; value: string; onChange: (v: string) => void; wide?: boolean; multiline?: boolean }) {
  const id = useId();
  return (
    <div className={`field${wide ? ' field-wide' : ''}`}>
      <label className="field-label" htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea id={id} className="input" rows={3} maxLength={1200} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} className="input" maxLength={120} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

import { useId, useState, type FormEvent } from 'react';
import { Bot, ClipboardCopy, Send, Square, Trash2 } from 'lucide-react';
import { useLocalAi } from '../../ai/localAiContext';
import type { StoredChatMessage } from '../../ai/localStore';
import { suggestedQuestionsFor } from '../../agents/suggestedQuestions';
import { useToast } from '../../components/useToast';
import type { AgentProfile } from '../../lib/agentParser';
import { buildClaudeCommand } from '../../lib/agentPrompts';
import { ChatThread } from './ChatThread';
import { useAgentAnswer, type Phase } from './useAgentAnswer';

const PHASE_TEXT: Record<Phase, string> = {
  selecting: 'Choosing data queries with the local model…',
  querying: 'Running read-only queries on your current AeroTrack data…',
  answering: 'Writing the answer…',
};

export function AgentChat({ agent, history, onHistory, busy, setBusy }: {
  agent: AgentProfile;
  history: StoredChatMessage[];
  onHistory: (messages: StoredChatMessage[]) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
}) {
  const ai = useLocalAi();
  const toast = useToast();
  const { answer } = useAgentAnswer();
  const [question, setQuestion] = useState('');
  const [pending, setPending] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [controller, setController] = useState<AbortController | null>(null);
  const inputId = useId();
  const ready = ai.status.state === 'ready';
  const isRepoAgent = !agent.id.startsWith('custom-');
  const suggestions = isRepoAgent ? suggestedQuestionsFor(agent.id, agent.role) : agent.responsibilities.slice(0, 3).map((r) => `How would you approach this for AeroTrack: ${r.replace(/^Expertise: /, '')}?`);

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    const q = question.trim();
    if (!q || !ready || busy) return;
    setError(null);
    setBusy(true);
    const ctrl = new AbortController();
    setController(ctrl);
    const userMsg: StoredChatMessage = { role: 'user', content: q, at: new Date().toISOString() };
    const withUser = [...history, userMsg];
    onHistory(withUser);
    setQuestion('');
    setPending('');
    let streamed = '';
    try {
      const result = await answer(agent, history, q, { signal: ctrl.signal, onPhase: setPhase, onReset: () => { streamed = ''; setPending(''); }, onToken: (t) => { streamed += t; setPending(streamed); } });
      onHistory([...withUser, {
        role: 'assistant', content: result.text, sources: result.sources, speaker: agent.firstName, modelId: ai.status.state === 'ready' ? ai.status.modelId : undefined,
        data: result.data?.results.map(({ title, summary, columns, rows, totalRows, notes }) => ({ title, summary, columns, rows, totalRows, notes })),
        queryInfo: result.data?.queryInfo, dataAsOf: result.data?.asOf, unsupportedNumbers: result.unsupportedNumbers, at: new Date().toISOString(),
      }]);
    } catch (err) {
      setError(ctrl.signal.aborted ? 'Generation stopped.' : err instanceof Error ? err.message : String(err));
    } finally {
      setPending(undefined);
      setPhase(null);
      setBusy(false);
      setController(null);
    }
  };

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(buildClaudeCommand(agent.id, question || 'Your question'));
      toast.notify({ tone: 'success', title: 'Claude Code command copied' });
    } catch {
      toast.notify({ tone: 'error', title: 'Copy not available' });
    }
  };

  return (
    <section className="card chat-panel" aria-labelledby="chat-title">
      <h2 id="chat-title" className="chat-title"><Bot size={18} aria-hidden="true" /> Chat with {agent.firstName}</h2>
      {!ready && <p className="warn-text">Start the local AI engine above to chat. No answers are generated until a model runs on this device.</p>}
      <ChatThread messages={history} pending={pending} emptyText={`Ask ${agent.firstName} a question. Answers are generated on your device from ${agent.firstName}’s instructions, skills, knowledge files, the research documents and your AeroTrack data.`} />
      {phase && <p className="muted" role="status">{PHASE_TEXT[phase]}</p>}
      {error && <p className="danger-text" role="alert">{error}</p>}
      <div className="suggested">
        <p className="field-label">Suggested questions</p>
        <ul className="plain-list suggested-list">
          {suggestions.map((s) => (
            <li key={s}><button type="button" className="btn btn-ghost suggested-btn" onClick={() => setQuestion(s)}>{s}</button></li>
          ))}
        </ul>
      </div>
      <form className="chat-form" onSubmit={(e) => void send(e)}>
        <label className="field" htmlFor={inputId}>
          <span className="field-label">Your question for {agent.firstName}</span>
          <textarea id={inputId} className="input chat-input" rows={3} maxLength={2000} value={question} onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void send(); }} placeholder="Type a business question (Ctrl+Enter to send)" />
        </label>
        <div className="action-row">
          {controller ? (
            <button type="button" className="btn" onClick={() => controller.abort()}><Square size={16} aria-hidden="true" /> Stop</button>
          ) : (
            <button type="submit" className="btn btn-primary" disabled={!ready || busy || !question.trim()}><Send size={16} aria-hidden="true" /> Send</button>
          )}
          <button type="button" className="btn btn-ghost" disabled={busy || history.length === 0} onClick={() => onHistory([])}><Trash2 size={16} aria-hidden="true" /> Clear conversation</button>
          {isRepoAgent && (
            <button type="button" className="btn btn-ghost" onClick={() => void copyCommand()} title="Run this agent with Claude Code instead">
              <ClipboardCopy size={16} aria-hidden="true" /> Copy Claude Code command
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

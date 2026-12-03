import { useId, useState, type FormEvent } from 'react';
import { Send, Square, Trash2, Users } from 'lucide-react';
import { useLocalAi } from '../../ai/localAiContext';
import type { StoredChatMessage } from '../../ai/localStore';
import { resultsForModel } from '../../ai/dataPrompts';
import { buildConsolidationPrompt, pickSpecialists } from '../../ai/prompts';
import { sanitizeAnswer } from '../../ai/sanitize';
import { findUnsupportedNumbers } from '../../ai/numberCheck';
import { suggestedQuestionsFor } from '../../agents/suggestedQuestions';
import type { AgentProfile } from '../../lib/agentParser';
import { ChatThread } from './ChatThread';
import { useAgentAnswer } from './useAgentAnswer';

/**
 * "Ask the Whole Team": the orchestrator picks 2–3 relevant specialists, each persona answers in turn, then the
 * orchestrator consolidates. All personas share ONE local model; this is stated in the UI.
 */
export function TeamChat({ orchestrator, agents, history, onHistory, busy, setBusy }: {
  orchestrator: AgentProfile;
  agents: AgentProfile[];
  history: StoredChatMessage[];
  onHistory: (messages: StoredChatMessage[]) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
}) {
  const ai = useLocalAi();
  const { answer, prepareData } = useAgentAnswer();
  const [question, setQuestion] = useState('');
  const [pending, setPending] = useState<string | undefined>(undefined);
  const [step, setStep] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [controller, setController] = useState<AbortController | null>(null);
  const inputId = useId();
  const ready = ai.status.state === 'ready';
  const modelId = ai.status.state === 'ready' ? ai.status.modelId : undefined;

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    const q = question.trim();
    if (!q || !ready || busy) return;
    setError(null);
    setBusy(true);
    const ctrl = new AbortController();
    setController(ctrl);
    let thread: StoredChatMessage[] = [...history, { role: 'user', content: q, at: new Date().toISOString() }];
    onHistory(thread);
    setQuestion('');
    try {
      setStep(`Step 1: ${orchestrator.firstName} is choosing data queries…`);
      const data = await prepareData(q, { signal: ctrl.signal });
      if (data) {
        thread = [...thread, {
          role: 'assistant', content: `${orchestrator.firstName} retrieved the documented data below; the specialists explain it next.`, speaker: `${orchestrator.firstName} · data retrieval`, modelId,
          data: data.results.map(({ title, summary, columns, rows, totalRows, notes }) => ({ title, summary, columns, rows, totalRows, notes })), queryInfo: data.queryInfo, dataAsOf: data.asOf,
          sources: [`AeroTrack records (current application data, ${data.asOf})`], at: new Date().toISOString(),
        }];
        onHistory(thread);
      }
      const panel = pickSpecialists(agents, q);
      const contributions: { agent: AgentProfile; answer: string }[] = [];
      const allSources = new Set<string>();
      for (const [i, agent] of panel.entries()) {
        setStep(`${agent.firstName} (${agent.role}) is answering (${i + 1} of ${panel.length})…`);
        let streamed = '';
        setPending('');
        const result = await answer(agent, [], q, { signal: ctrl.signal, data, maxTokens: 200, onReset: () => { streamed = ''; setPending(''); }, onToken: (t) => { streamed += t; setPending(streamed); } });
        contributions.push({ agent, answer: result.text });
        result.sources.forEach((s) => allSources.add(s));
        thread = [...thread, { role: 'assistant', content: result.text, sources: result.sources, speaker: `${agent.firstName} · ${agent.role}`, modelId, unsupportedNumbers: result.unsupportedNumbers, at: new Date().toISOString() }];
        onHistory(thread);
      }
      setStep(`${orchestrator.firstName} is consolidating…`);
      let streamed = '';
      setPending('');
      const summary = sanitizeAnswer(await ai.generate(buildConsolidationPrompt(orchestrator, q, contributions, data ? resultsForModel(data.results, 8) : undefined), {
        maxTokens: 320, temperature: 0.3, signal: ctrl.signal, onReset: () => { streamed = ''; setPending(''); }, onToken: (t) => { streamed += t; setPending(streamed); },
      }));
      thread = [...thread, {
        role: 'assistant', content: summary || '(The model returned an empty summary.)', speaker: `${orchestrator.firstName} · consolidated answer`, modelId,
        sources: [`Contributions from: ${contributions.map((c) => c.agent.firstName).join(', ')}`, ...allSources],
        unsupportedNumbers: data ? findUnsupportedNumbers(summary, data.results) : undefined, at: new Date().toISOString(),
      }];
      onHistory(thread);
    } catch (err) {
      setError(ctrl.signal.aborted ? 'Generation stopped.' : err instanceof Error ? err.message : String(err));
    } finally {
      setPending(undefined);
      setStep('');
      setBusy(false);
      setController(null);
    }
  };

  return (
    <section className="card chat-panel" aria-labelledby="team-title">
      <h2 id="team-title" className="chat-title"><Users size={18} aria-hidden="true" /> Ask the Whole Team <span className="muted">(via {orchestrator.firstName}, the orchestrator)</span></h2>
      <p className="local-ai-note">
        {orchestrator.firstName} selects the 2–3 most relevant specialists. Each specialist persona answers in turn, then {orchestrator.firstName} writes a consolidated
        answer. <strong>All personas share one local language model</strong> running on this device. This is a single model playing several roles, not separate AI
        systems working in parallel.
      </p>
      {!ready && <p className="warn-text">Start the local AI engine above to ask the team.</p>}
      <ChatThread messages={history} pending={pending} emptyText="Ask a question that needs several experts, for example about turnaround delays or supplier risk." />
      {step && <p className="muted" role="status">{step}</p>}
      {error && <p className="danger-text" role="alert">{error}</p>}
      <div className="suggested">
        <p className="field-label">Suggested questions</p>
        <ul className="plain-list suggested-list">
          {suggestedQuestionsFor(orchestrator.id, orchestrator.role).map((s) => (
            <li key={s}><button type="button" className="btn btn-ghost suggested-btn" onClick={() => setQuestion(s)}>{s}</button></li>
          ))}
        </ul>
      </div>
      <form className="chat-form" onSubmit={(e) => void send(e)}>
        <label className="field" htmlFor={inputId}>
          <span className="field-label">Your question for the team</span>
          <textarea id={inputId} className="input chat-input" rows={3} maxLength={2000} value={question} onChange={(e) => setQuestion(e.target.value)} />
        </label>
        <div className="action-row">
          {controller ? (
            <button type="button" className="btn" onClick={() => controller.abort()}><Square size={16} aria-hidden="true" /> Stop</button>
          ) : (
            <button type="submit" className="btn btn-primary" disabled={!ready || busy || !question.trim()}><Send size={16} aria-hidden="true" /> Ask the team</button>
          )}
          <button type="button" className="btn btn-ghost" disabled={busy || history.length === 0} onClick={() => onHistory([])}><Trash2 size={16} aria-hidden="true" /> Clear conversation</button>
        </div>
      </form>
    </section>
  );
}

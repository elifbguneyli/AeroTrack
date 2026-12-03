import { Database, Sparkles } from 'lucide-react';
import { MODELS, type ModelId } from '../../ai/models';
import type { StoredChatMessage, StoredDataResult } from '../../ai/localStore';
import { Markdown } from '../../components/Markdown';

function DataResultTable({ result }: { result: StoredDataResult }) {
  return (
    <section className="data-result" aria-label={result.title}>
      <h4 className="data-result-title">{result.title}</h4>
      <p className="data-result-summary">{result.summary}</p>
      {result.rows.length > 0 && (
        <div className="table-wrap data-result-table">
          <table className="simple-table">
            <thead><tr>{result.columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>
              {result.rows.map((row, i) => (
                <tr key={`${row[0] ?? ''}-${i}`}>
                  {result.columns.map((c, j) => (
                    <td key={c} className={row[j] === 'Reason not recorded' ? 'reason-missing' : undefined}>{row[j] ?? ''}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {result.totalRows > result.rows.length && <p className="field-hint">Showing {result.rows.length} of {result.totalRows} rows.</p>}
      {result.notes.length > 0 && (
        <details className="chat-sources"><summary>How this was computed</summary><ul>{result.notes.map((n) => <li key={n}>{n}</li>)}</ul></details>
      )}
    </section>
  );
}

/** Renders a conversation. Documented data (deterministic tables) is shown separately from AI-generated text. */
export function ChatThread({ messages, pending, emptyText }: { messages: StoredChatMessage[]; pending?: string; emptyText: string }) {
  if (messages.length === 0 && pending === undefined) return <p className="muted chat-empty">{emptyText}</p>;
  return (
    <ol className="chat-thread plain-list" aria-label="Conversation">
      {messages.map((m, i) => (
        <li key={`${m.at}-${i}`} className={`chat-msg chat-${m.role}`}>
          <div className="chat-meta">
            {m.role === 'user' ? 'You' : m.speaker ?? 'Agent'}
            {m.role === 'assistant' && m.modelId && <span className="muted"> · generated locally by {MODELS[m.modelId as ModelId]?.label ?? m.modelId}</span>}
          </div>
          {m.role === 'assistant' && m.data && m.data.length > 0 && (
            <div className="data-block">
              <p className="data-label"><Database size={14} aria-hidden="true" /> Documented data: computed from your current AeroTrack records{m.dataAsOf ? ` on ${m.dataAsOf}` : ''} (exact, not AI-generated)</p>
              {m.queryInfo && <p className="field-hint">{m.queryInfo}</p>}
              {m.data.map((d, j) => <DataResultTable key={`${d.title}-${j}`} result={d} />)}
            </div>
          )}
          {m.role === 'assistant' ? (
            <div className="chat-text">
              {m.data && m.data.length > 0 && <p className="data-label ai-label"><Sparkles size={14} aria-hidden="true" /> AI explanation (generated locally; recommendations are not documented facts)</p>}
              <Markdown text={m.content} />
              {m.unsupportedNumbers && m.unsupportedNumbers.length > 0 && (
                <p className="warn-text number-check" role="note">
                  Check failed: the AI explanation mentions figures that do not appear in the documented data ({m.unsupportedNumbers.join('; ')}). Rely on the tables above for exact values.
                </p>
              )}
            </div>
          ) : (
            <div className="chat-text chat-plain">{m.content}</div>
          )}
          {m.sources && m.sources.length > 0 && (
            <details className="chat-sources">
              <summary>Sources used ({m.sources.length})</summary>
              <ul>{m.sources.map((s) => <li key={s}>{s}</li>)}</ul>
            </details>
          )}
        </li>
      ))}
      {pending !== undefined && (
        <li className="chat-msg chat-assistant" aria-live="polite">
          <div className="chat-meta">Generating on this device…</div>
          <div className="chat-text chat-plain">{pending || '…'}</div>
        </li>
      )}
    </ol>
  );
}

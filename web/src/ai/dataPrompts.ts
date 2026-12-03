/**
 * Prompts for the data-question pipeline: (1) the local model picks deterministic queries from a fixed menu,
 * (2) after the queries run, the model explains the computed results. No React imports.
 */
import type { AgentProfile } from '../lib/agentParser';
import { QUERY_CATALOGUE, REASON_NOT_RECORDED, type QueryId, type QueryResult } from './dataQuery';
import type { ChatMessage } from './types';

export function buildQuerySelectionPrompt(question: string): ChatMessage[] {
  const menu = (Object.keys(QUERY_CATALOGUE) as QueryId[])
    .map((id) => {
      const q = QUERY_CATALOGUE[id];
      return `- ${id}: ${q.description}${q.filters ? ` (filter: ${q.filters.join('|')})` : ''}`;
    })
    .join('\n');
  return [
    {
      role: 'system',
      content:
        'You choose read-only data queries for questions about AeroTrack records. Reply with ONLY a JSON array of up to 3 objects ' +
        '{"id": "<query id>", "filter": "<optional filter>"} from this menu, or [] if the question needs no records.\n' + menu,
    },
    { role: 'user', content: 'Which shipments are stuck in customs?' },
    { role: 'assistant', content: '[{"id":"shipments","filter":"customs_hold"}]' },
    { role: 'user', content: 'What does AOG mean?' },
    { role: 'assistant', content: '[]' },
    { role: 'user', content: question.trim() },
  ];
}

/** Key columns the model needs; small models degrade badly on long, wide tables (the UI shows everything). */
const KEY_COLUMNS = ['Record', 'Supplier', 'Supplier / vendor', 'Vendor', 'Status', 'Due date', 'Expected completion', 'Days overdue', 'Days late',
  'Value', 'Outstanding value', 'Open committed POs', 'Overdue POs', 'Delayed ROs', 'Overdue shipments', 'Total', 'Documented reason'];

/** Compact, row- and column-capped rendering of results for the model's context (the UI shows the full tables). */
export function resultsForModel(results: QueryResult[], maxRows = 8): string {
  return results
    .map((r, i) => {
      const cols = r.columns.map((c, j) => [c, j] as const).filter(([c]) => KEY_COLUMNS.includes(c)).slice(0, 7);
      const header = `[D${i + 1}] ${r.title}. ${r.summary}`;
      const rows = r.rows.slice(0, maxRows).map((row) => `- ${cols.map(([c, j]) => `${c}: ${(row[j] ?? '').slice(0, 80)}`).join('; ')}`);
      const more = r.totalRows > maxRows ? `(${r.totalRows - maxRows} more rows are in the table shown to the user)` : '';
      return [header, ...rows, more].filter(Boolean).join('\n');
    })
    .join('\n\n');
}

export function buildDataExplanationMessages(agent: AgentProfile, question: string, results: QueryResult[], history: ChatMessage[]): ChatMessage[] {
  return [
    {
      role: 'system',
      content:
        `You are ${agent.firstName}, the ${agent.role} on the AeroTrack team. Personality: ${agent.personality} ` +
        'The application has already computed the exact data below from the user\'s current AeroTrack records; the user sees it as tables. ' +
        'Write a short answer in Markdown for the user: (1) "**Findings**" — what the data shows, quoting record numbers and the exact counts/totals from the data; ' +
        `(2) "**Recommendations (AI-generated, not documented)**" — 2-4 practical next steps. Never invent reasons: if a record shows "${REASON_NOT_RECORDED}", say so. ` +
        'Do not recompute totals; use the numbers given. Do not write task briefs, reports to other agents or handoff formats. ' +
        'Educational prototype with synthetic data; never make airworthiness or customs determinations.',
    },
    ...history.slice(-2).map((m) => ({ role: m.role, content: m.content.slice(0, 300) })),
    { role: 'user', content: `Question: ${question.trim()}\n\nComputed data:\n${resultsForModel(results)}\n\nAnswer the question using only this data. Start with "**Findings**" and list the relevant record numbers with their status and documented reason, then "**Recommendations (AI-generated, not documented)**".` },
  ];
}

/**
 * Answer pipeline for the AI Experts console.
 *   1. The local model selects read-only queries from a fixed menu (validated; a deterministic keyword router
 *      backs it up so obvious data questions always reach the right query).
 *   2. Deterministic query functions run on the CURRENT store (including the user's own edits).
 *   3. The model explains the computed results (or, for non-data questions, answers from the grounded
 *      knowledge prompt). Output is sanitised so internal handoff boilerplate never reaches the user.
 */
import { useCallback, useEffect, useState } from 'react';
import { SKILLS } from '../../agents/registry';
import { buildBusinessContext } from '../../ai/businessContext';
import { buildDataExplanationMessages, buildQuerySelectionPrompt } from '../../ai/dataPrompts';
import { extractRecordNumbers, parseQuerySelection, routeByKeywords, runQuery, type QueryRequest, type QueryResult } from '../../ai/dataQuery';
import { useLocalAi } from '../../ai/localAiContext';
import { findUnsupportedNumbers } from '../../ai/numberCheck';
import { buildAgentPrompt, retrieveFor } from '../../ai/prompts';
import { loadKnowledgeIndex, type Bm25Index } from '../../ai/retrieval';
import { sanitizeAnswer } from '../../ai/sanitize';
import type { ChatMessage } from '../../ai/types';
import { useAlerts, useDb, useToday } from '../../hooks';
import type { AgentProfile } from '../../lib/agentParser';

export function useKnowledgeIndex(): Bm25Index | null {
  const [index, setIndex] = useState<Bm25Index | null>(null);
  useEffect(() => {
    let alive = true;
    void loadKnowledgeIndex().then((i) => alive && setIndex(i));
    return () => {
      alive = false;
    };
  }, []);
  return index;
}

export interface PreparedData {
  results: QueryResult[];
  queryInfo: string;
  asOf: string;
}

export interface AnswerResult {
  text: string;
  sources: string[];
  data?: PreparedData;
  /** Figures in the AI text that do not occur in the documented data (deterministic check). */
  unsupportedNumbers?: string[];
}

export type Phase = 'selecting' | 'querying' | 'answering';

const describe = (q: QueryRequest) => `${q.id}${q.filter ? ` (${q.filter})` : ''}`;

export function useAgentAnswer() {
  const ai = useLocalAi();
  const db = useDb();
  const alerts = useAlerts();
  const today = useToday();
  const index = useKnowledgeIndex();

  /** Steps 1–2: choose and run deterministic queries for a question. Returns null when no records are needed. */
  const prepareData = useCallback(
    async (question: string, opts: { signal?: AbortSignal; onPhase?: (p: Phase) => void } = {}): Promise<PreparedData | null> => {
      opts.onPhase?.('selecting');
      const keyword = routeByKeywords(question);
      let model: QueryRequest[] | null = null;
      try {
        const raw = await ai.generate(buildQuerySelectionPrompt(question), { maxTokens: 80, temperature: 0, signal: opts.signal });
        model = parseQuerySelection(raw);
      } catch (error) {
        if (opts.signal?.aborted) throw error;
        model = null;
      }
      const merged: QueryRequest[] = [];
      for (const q of [...(model ?? []), ...keyword]) {
        if (!merged.some((m) => m.id === q.id && (m.filter ?? '') === (q.filter ?? ''))) merged.push(q);
      }
      const chosen = merged.slice(0, 3);
      if (!chosen.length) return null;
      opts.onPhase?.('querying');
      const numbers = extractRecordNumbers(question);
      const results = chosen.map((q) => runQuery(q, { db, alerts, today, numbers }));
      const fromModel = (model ?? []).filter((q) => chosen.some((c) => c.id === q.id));
      const fromKeywords = chosen.filter((c) => !fromModel.some((q) => q.id === c.id && (q.filter ?? '') === (c.filter ?? '')));
      const info = [
        fromModel.length ? `selected by the local model: ${fromModel.map(describe).join(', ')}` : model === null ? 'the local model’s selection could not be read' : '',
        fromKeywords.length ? `added by the keyword router: ${fromKeywords.map(describe).join(', ')}` : '',
      ].filter(Boolean).join('; ');
      return { results, queryInfo: `Queries ${info}.`, asOf: today };
    },
    [ai, db, alerts, today],
  );

  /** Step 3: explain prepared data, or answer from the grounded knowledge prompt when there is none. */
  const answer = useCallback(
    async (
      agent: AgentProfile,
      history: ChatMessage[],
      question: string,
      opts: { onToken?: (t: string) => void; onReset?: () => void; signal?: AbortSignal; maxTokens?: number; data?: PreparedData | null; onPhase?: (p: Phase) => void } = {},
    ): Promise<AnswerResult> => {
      const data = opts.data === undefined ? await prepareData(question, { signal: opts.signal, onPhase: opts.onPhase }) : opts.data;
      opts.onPhase?.('answering');
      if (data) {
        const raw = await ai.generate(buildDataExplanationMessages(agent, question, data.results, history), {
          maxTokens: opts.maxTokens ?? 360, temperature: 0.3, onToken: opts.onToken, onReset: opts.onReset, signal: opts.signal,
        });
        const text = sanitizeAnswer(raw);
        return {
          text: text || '_The model returned no explanation; the documented data above is complete._',
          sources: [`AeroTrack records (current application data, ${data.asOf})`, ...data.results.map((r) => `Query: ${r.title}`), `Agent definition: ${agent.sourcePath}`],
          data,
          unsupportedNumbers: findUnsupportedNumbers(text, data.results),
        };
      }
      const passages = retrieveFor(agent, index, question, 3);
      const business = buildBusinessContext(db, alerts, today, question);
      const prompt = buildAgentPrompt(agent, SKILLS, passages, business, history, question);
      const text = sanitizeAnswer(await ai.generate(prompt.messages, { maxTokens: opts.maxTokens ?? 320, temperature: 0.4, onToken: opts.onToken, onReset: opts.onReset, signal: opts.signal }));
      if (!text) throw new Error('The model returned an empty answer. Try rephrasing the question.');
      return { text, sources: prompt.sources };
    },
    [ai, db, alerts, today, index, prepareData],
  );

  return { answer, prepareData, indexReady: index !== null };
}

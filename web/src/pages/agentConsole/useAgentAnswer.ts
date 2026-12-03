/** Builds grounded prompts for an agent and runs them on the local engine. */
import { useCallback, useEffect, useState } from 'react';
import { SKILLS } from '../../agents/registry';
import { buildBusinessContext } from '../../ai/businessContext';
import { useLocalAi } from '../../ai/localAiContext';
import { buildAgentPrompt, retrieveFor } from '../../ai/prompts';
import { loadKnowledgeIndex, type Bm25Index } from '../../ai/retrieval';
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

export interface AnswerResult {
  text: string;
  sources: string[];
}

export function useAgentAnswer() {
  const ai = useLocalAi();
  const db = useDb();
  const alerts = useAlerts();
  const today = useToday();
  const index = useKnowledgeIndex();

  const answer = useCallback(
    async (agent: AgentProfile, history: ChatMessage[], question: string, opts: { onToken?: (t: string) => void; signal?: AbortSignal; maxTokens?: number } = {}): Promise<AnswerResult> => {
      const passages = retrieveFor(agent, index, question, 3);
      const business = buildBusinessContext(db, alerts, today, question);
      const prompt = buildAgentPrompt(agent, SKILLS, passages, business, history, question);
      const text = await ai.generate(prompt.messages, { maxTokens: opts.maxTokens ?? 320, temperature: 0.4, onToken: opts.onToken, signal: opts.signal });
      if (!text) throw new Error('The model returned an empty answer. Try rephrasing the question.');
      return { text, sources: prompt.sources };
    },
    [ai, db, alerts, today, index],
  );

  return { answer, indexReady: index !== null };
}

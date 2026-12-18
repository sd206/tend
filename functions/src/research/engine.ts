/**
 * Calls the model for one research run and turns replies into a run result.
 * No Firebase imports. The Anthropic client is injected (mocked in tests).
 */
import type Anthropic from '@anthropic-ai/sdk';
import type { ResearchSource } from '../shared/model';
import type { TierConfig } from './budget';
import { parseResearchOutput, type ParsedResearch } from './parse';
import { estimateCostUsd } from './pricing';

/** The slice of the SDK client we use, so tests can mock it at the boundary. */
export interface MessagesClient {
  messages: {
    create(params: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message>;
  };
}

export const MAX_PAUSE_RESUMES = 3;

export interface UsageTotals {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  searches: number;
}

export interface RunOutcome {
  ok: boolean;
  error?: string;
  parsed?: ParsedResearch;
  usage: UsageTotals;
  costUsd: number;
}

export function emptyUsage(): UsageTotals {
  return { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, searches: 0 };
}

export function addUsage(t: UsageTotals, u: Anthropic.Usage | null | undefined): UsageTotals {
  if (!u) return t;
  return {
    inputTokens: t.inputTokens + (u.input_tokens ?? 0),
    outputTokens: t.outputTokens + (u.output_tokens ?? 0),
    cacheReadTokens: t.cacheReadTokens + (u.cache_read_input_tokens ?? 0),
    cacheWriteTokens: t.cacheWriteTokens + (u.cache_creation_input_tokens ?? 0),
    searches: t.searches + (u.server_tool_use?.web_search_requests ?? 0),
  };
}

/** Text of all text blocks + sources seen in web search results. */
export function extractContent(messages: Anthropic.Message[]): { text: string; searchSources: ResearchSource[] } {
  const texts: string[] = [];
  const searchSources: ResearchSource[] = [];
  for (const m of messages) {
    for (const block of m.content) {
      if (block.type === 'text') texts.push(block.text);
      else if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
        for (const r of block.content) searchSources.push({ title: r.title, url: r.url });
      }
    }
  }
  return { text: texts.join(''), searchSources };
}

/**
 * Sends the request, resuming `pause_turn` (long server-tool turns) up to MAX_PAUSE_RESUMES.
 * Returns every reply so usage and content can be summed.
 */
export async function callWithResume(
  client: MessagesClient,
  params: Anthropic.MessageCreateParamsNonStreaming,
): Promise<Anthropic.Message[]> {
  const replies: Anthropic.Message[] = [];
  const messages: Anthropic.MessageParam[] = [...params.messages];
  let res = await client.messages.create({ ...params, messages });
  replies.push(res);
  for (let i = 0; i < MAX_PAUSE_RESUMES && res.stop_reason === 'pause_turn'; i++) {
    messages.push({ role: 'assistant', content: res.content });
    res = await client.messages.create({ ...params, messages });
    replies.push(res);
  }
  return replies;
}

/** Turns model replies (live or from a batch) into a run outcome. */
export function outcomeFromReplies(replies: Anthropic.Message[], config: TierConfig): RunOutcome {
  const usage = replies.reduce((t, m) => addUsage(t, m.usage), emptyUsage());
  const costUsd = estimateCostUsd({ model: config.model, ...usage, batch: config.batch });
  const last = replies[replies.length - 1];
  if (!last) return { ok: false, error: 'no_reply', usage, costUsd };
  if (last.stop_reason === 'refusal') return { ok: false, error: 'refusal', usage, costUsd };
  const { text, searchSources } = extractContent(replies);
  if (!text.trim()) {
    return { ok: false, error: last.stop_reason === 'pause_turn' ? 'paused' : 'empty_reply', usage, costUsd };
  }
  const parsed = parseResearchOutput(text, searchSources);
  if (!parsed.body.trim()) return { ok: false, error: 'empty_body', usage, costUsd };
  return { ok: true, parsed, usage, costUsd };
}

export async function runResearch(
  client: MessagesClient,
  params: Anthropic.MessageCreateParamsNonStreaming,
  config: TierConfig,
): Promise<RunOutcome> {
  const replies = await callWithResume(client, params);
  return outcomeFromReplies(replies, config);
}

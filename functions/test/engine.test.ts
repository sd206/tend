import type Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import { callWithResume, MAX_PAUSE_RESUMES, outcomeFromReplies, runResearch, type MessagesClient } from '../src/research/engine';
import { buildResearchParams } from '../src/research/prompt';
import { RESEARCH_TIERS, type Idea } from '../src/shared/model';

function msg(p: { stop_reason: Anthropic.StopReason; content: unknown[]; usage?: Partial<Anthropic.Usage> }): Anthropic.Message {
  return {
    id: 'msg', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_sequence: null,
    stop_reason: p.stop_reason,
    content: p.content as Anthropic.ContentBlock[],
    usage: {
      input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 0,
      server_tool_use: { web_search_requests: 1 }, ...p.usage,
    } as Anthropic.Usage,
  } as Anthropic.Message;
}

const searchBlock = {
  type: 'web_search_tool_result', tool_use_id: 't1', caller: { type: 'direct' },
  content: [{ type: 'web_search_result', title: 'Src', url: 'https://src.example/a', encrypted_content: '', page_age: null }],
};
const text = (t: string) => ({ type: 'text', text: t, citations: null });

const idea: Idea = { id: 'i', text: 'q', source: 'text', tags: [], researchTiming: 'now', researchStatus: 'queued', createdAt: 0, updatedAt: 0 };
const config = { ...RESEARCH_TIERS.now };
const params = buildResearchParams({ config, seeds: [{ idea }], nowMs: 0 });

function mockClient(replies: Anthropic.Message[]): MessagesClient & { create: ReturnType<typeof vi.fn> } {
  const create = vi.fn(async () => replies.shift()!);
  return { messages: { create }, create };
}

describe('runResearch (Anthropic client mocked at its boundary)', () => {
  it('resumes pause_turn, sums usage over calls and parses the reply', async () => {
    const client = mockClient([
      msg({ stop_reason: 'pause_turn', content: [searchBlock] }),
      msg({ stop_reason: 'end_turn', content: [text('<title>T</title><body>B</body>'), text('<summary>S</summary><open_questions>- Q</open_questions>')] }),
    ]);
    const out = await runResearch(client, params, config);
    expect(client.create).toHaveBeenCalledTimes(2);
    const second = client.create.mock.calls[1][0] as Anthropic.MessageCreateParamsNonStreaming;
    expect(second.messages).toHaveLength(2);
    expect(second.messages[1]).toMatchObject({ role: 'assistant' });
    expect(out.ok).toBe(true);
    expect(out.parsed?.title).toBe('T');
    expect(out.parsed?.summary).toBe('S');
    expect(out.parsed?.openQuestions).toEqual(['Q']);
    // The model listed no sources: fall back to the search results.
    expect(out.parsed?.sources).toEqual([{ title: 'Src', url: 'https://src.example/a' }]);
    expect(out.usage).toEqual({ inputTokens: 2000, outputTokens: 1000, cacheReadTokens: 0, cacheWriteTokens: 0, searches: 2 });
    expect(out.costUsd).toBeGreaterThan(0);
  });

  it('caps pause_turn resumes', async () => {
    const replies = Array.from({ length: 10 }, () => msg({ stop_reason: 'pause_turn', content: [searchBlock] }));
    const client = mockClient(replies);
    const out = await callWithResume(client, params);
    expect(out).toHaveLength(MAX_PAUSE_RESUMES + 1);
  });

  it('does not mutate the caller params', async () => {
    const client = mockClient([msg({ stop_reason: 'pause_turn', content: [] }), msg({ stop_reason: 'end_turn', content: [text('x')] })]);
    await callWithResume(client, params);
    expect(params.messages).toHaveLength(1);
  });
});

describe('outcomeFromReplies', () => {
  it('fails on refusal and on empty replies, still recording cost', () => {
    const r = outcomeFromReplies([msg({ stop_reason: 'refusal', content: [] })], config);
    expect(r).toMatchObject({ ok: false, error: 'refusal' });
    expect(r.costUsd).toBeGreaterThan(0);
    expect(outcomeFromReplies([msg({ stop_reason: 'end_turn', content: [] })], config)).toMatchObject({ ok: false, error: 'empty_reply' });
    expect(outcomeFromReplies([], config)).toMatchObject({ ok: false, error: 'no_reply' });
  });

  it('halves token cost for batch results', () => {
    const m = msg({ stop_reason: 'end_turn', content: [text('<body>b</body>')], usage: { server_tool_use: { web_search_requests: 0 } } as Partial<Anthropic.Usage> });
    const live = outcomeFromReplies([m], { ...RESEARCH_TIERS.endOfDay, batch: false });
    const batch = outcomeFromReplies([m], { ...RESEARCH_TIERS.endOfDay, batch: true });
    expect(batch.costUsd).toBeCloseTo(live.costUsd / 2, 6);
  });
});

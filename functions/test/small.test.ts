import { describe, expect, it, vi } from 'vitest';
import { buildJournalParams, cleanEntry, writeJournalInput } from '../src/journal/journal';
import { EXPO_PUSH_URL, isExpoPushToken, sendExpoPush } from '../src/lib/push';
import { buildTagParams, parseTags } from '../src/tagging/tags';
import { isOwnedAudioPath } from '../src/transcribe/audio';

describe('tags', () => {
  it('normalizes to lowercase, dedupes, caps at 5', () => {
    expect(parseTags('- Stocks\n- #AI Chips\n- stocks\n2. Semiconductors!\nnvidia\nmarkets\nextra')).toEqual([
      'stocks', 'ai chips', 'semiconductors', 'nvidia', 'markets',
    ]);
    expect(parseTags('a, b, c')).toEqual(['a', 'b', 'c']);
  });
  it('uses Haiku at low effort', () => {
    const p = buildTagParams({ text: 'x'.repeat(10_000) });
    expect(p.model).toBe('claude-haiku-5-5');
    expect(p.output_config).toEqual({ effort: 'low' });
    expect((p.messages[0].content as string).length).toBeLessThan(4100);
  });
});

describe('journal', () => {
  it('validates input', () => {
    expect(writeJournalInput.safeParse({ date: '2026-12-18', rawAnswer: 'ok day', mood: 4 }).success).toBe(true);
    expect(writeJournalInput.safeParse({ date: '18/12/2026', rawAnswer: 'x' }).success).toBe(false);
    expect(writeJournalInput.safeParse({ date: '2026-12-18', rawAnswer: '   ' }).success).toBe(false);
    expect(writeJournalInput.safeParse({ date: '2026-12-18', rawAnswer: 'x', mood: 7 }).success).toBe(false);
  });
  it('builds a Haiku prompt with mood and doneToday', () => {
    const p = buildJournalParams({ date: '2026-12-18', rawAnswer: 'Shipped the app', mood: 5, doneToday: ['gym'] });
    expect(p.model).toBe('claude-haiku-5-5');
    const c = p.messages[0].content as string;
    expect(c).toContain('<check_in>Shipped the app</check_in>');
    expect(c).toContain('5/5 (great)');
    expect(c).toContain('- gym');
    expect(p.system).toMatch(/Do not invent/);
  });
  it('cleans the entry and falls back to the raw answer', () => {
    expect(cleanEntry('Journal entry: "I shipped it."', 'raw')).toBe('I shipped it.');
    expect(cleanEntry('  ', 'raw')).toBe('raw');
  });
});

describe('push', () => {
  it('validates tokens', () => {
    expect(isExpoPushToken('ExponentPushToken[abc]')).toBe(true);
    expect(isExpoPushToken('nope')).toBe(false);
  });
  it('posts to Expo', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ data: { status: 'ok' } }), { status: 200 }));
    expect(await sendExpoPush('ExponentPushToken[abc]', { title: 'Tend', body: '1 new read: X' }, fetchImpl as unknown as typeof fetch)).toBe(true);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(EXPO_PUSH_URL);
    expect(JSON.parse(init.body as string)).toMatchObject({ to: 'ExponentPushToken[abc]', body: '1 new read: X' });
  });
});

describe('audio path ownership', () => {
  it('only allows the caller prefix', () => {
    expect(isOwnedAudioPath('users/u1/audio/i1.m4a', 'u1')).toBe(true);
    expect(isOwnedAudioPath('users/u2/audio/i1.m4a', 'u1')).toBe(false);
    expect(isOwnedAudioPath('users/u1/audio/../../u2/audio/x.m4a', 'u1')).toBe(false);
    expect(isOwnedAudioPath('users/u1/audio/', 'u1')).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { chunkGroup, groupByUserAndTopic, hasResearchableContent, shouldAutoTag, shouldRunNow } from '../src/research/grouping';
import type { Idea } from '../src/shared/model';

function idea(p: Partial<Idea>): Idea {
  return {
    id: 'i', text: 'x', source: 'text', tags: [], researchTiming: 'hours', researchStatus: 'queued', createdAt: 1, updatedAt: 1, ...p,
  };
}

describe('groupByUserAndTopic', () => {
  it('makes one group per user+topic, ideas oldest first', () => {
    const groups = groupByUserAndTopic([
      { uid: 'b', idea: idea({ id: '1', topicId: 't1', createdAt: 5 }) },
      { uid: 'a', idea: idea({ id: '2', topicId: 't1', createdAt: 9 }) },
      { uid: 'a', idea: idea({ id: '3', topicId: 't1', createdAt: 2 }) },
      { uid: 'a', idea: idea({ id: '4' }) },
      { uid: 'a', idea: idea({ id: '5', topicId: 't2' }) },
    ]);
    expect(groups.map((g) => [g.uid, g.topicId, g.ideas.map((i) => i.id)])).toEqual([
      ['a', undefined, ['4']],
      ['a', 't1', ['3', '2']],
      ['a', 't2', ['5']],
      ['b', 't1', ['1']],
    ]);
  });

  it('chunks large groups', () => {
    const g = { uid: 'a', topicId: 't', ideas: [1, 2, 3, 4, 5].map((n) => idea({ id: String(n) })) };
    expect(chunkGroup(g, 2).map((c) => c.ideas.length)).toEqual([2, 2, 1]);
  });
});

describe('idea predicates', () => {
  it('voice ideas wait for a transcript', () => {
    expect(hasResearchableContent({ text: '', transcript: undefined })).toBe(false);
    expect(hasResearchableContent({ text: '', transcript: 'hello' })).toBe(true);
    expect(hasResearchableContent({ text: '', sourceUrl: 'https://x.y' })).toBe(true);
  });

  it('shouldRunNow only for queued now ideas with content', () => {
    expect(shouldRunNow(idea({ researchTiming: 'now' }))).toBe(true);
    expect(shouldRunNow(idea({ researchTiming: 'now', researchStatus: 'running' }))).toBe(false);
    expect(shouldRunNow(idea({ researchTiming: 'hours' }))).toBe(false);
    expect(shouldRunNow(idea({ researchTiming: 'now', text: '' }))).toBe(false);
  });

  it('shouldAutoTag once per text change and only without tags', () => {
    expect(shouldAutoTag(undefined, { text: 'buy nvda?', tags: [] })).toBe(true);
    expect(shouldAutoTag({ text: 'buy nvda?' }, { text: 'buy nvda?', tags: [] })).toBe(false);
    expect(shouldAutoTag({ text: '' }, { text: 'transcribed', tags: [] })).toBe(true);
    expect(shouldAutoTag(undefined, { text: 'x', tags: ['a'] })).toBe(false);
    expect(shouldAutoTag(undefined, { text: '  ', tags: [] })).toBe(false);
  });
});

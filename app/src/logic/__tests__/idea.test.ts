import { audioPathFor, buildIdea, canSave, extractTags, ideaTitle } from '../idea';
import { extractUrl, normalizeUrl } from '../url';
import { statusChip } from '../status';

describe('buildIdea', () => {
  it('builds a queued idea without undefined fields', () => {
    const idea = buildIdea({ id: 'a', text: '  Look into #Solar roofs ', source: 'text', timing: 'endOfDay', now: 5 });
    expect(idea).toEqual({
      id: 'a',
      text: 'Look into #Solar roofs',
      source: 'text',
      tags: ['solar'],
      researchTiming: 'endOfDay',
      researchStatus: 'queued',
      createdAt: 5,
      updatedAt: 5,
    });
    expect(Object.values(idea)).not.toContain(undefined);
  });
  it('skip means no research', () => {
    const idea = buildIdea({
      id: 'b',
      text: 'x',
      source: 'share',
      timing: 'none',
      url: 'example.com/a',
      topicId: 't1',
      now: 1,
    });
    expect(idea.researchStatus).toBe('none');
    expect(idea.sourceUrl).toBe('https://example.com/a');
    expect(idea.topicId).toBe('t1');
  });
});

describe('helpers', () => {
  it('canSave needs text, a link or audio', () => {
    expect(canSave('', '', false)).toBe(false);
    expect(canSave('  ', 'not a link', false)).toBe(false);
    expect(canSave('', 'youtu.be/x', false)).toBe(true);
    expect(canSave('', '', true)).toBe(true);
  });
  it('extractTags dedupes and lowercases', () => {
    expect(extractTags('#AI and #ai, #x')).toEqual(['ai']);
  });
  it('audio path matches the storage layout', () => {
    expect(audioPathFor('u1', 'i1')).toBe('users/u1/audio/i1.m4a');
  });
  it('ideaTitle falls back sensibly', () => {
    expect(ideaTitle({ text: '', transcript: 'hello\nworld', source: 'voice' })).toBe('hello');
    expect(ideaTitle({ text: '', source: 'voice' })).toMatch(/Voice memo/);
  });
  it('extractUrl finds shared links', () => {
    expect(extractUrl('Look at this: https://example.com/a?b=1.')).toBe('https://example.com/a?b=1');
    expect(extractUrl('no link')).toBeUndefined();
    expect(normalizeUrl('javascript:alert(1)')).toBeUndefined();
  });
  it('status chips never shout', () => {
    expect(statusChip('none')).toBeNull();
    expect(statusChip('running')?.label).toBe('Researching');
    expect(statusChip('done')?.label).toBe('Ready');
    expect(statusChip('failed')?.label).not.toMatch(/fail|error|overdue/i);
  });
});

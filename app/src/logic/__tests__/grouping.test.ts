import type { Idea, ResearchRun } from '@shared/model';
import {
  capturedOn,
  doneTodayLines,
  filterByTopic,
  findTopicByName,
  groupByDay,
  isRunRead,
  unreadRuns,
} from '../grouping';

const idea = (id: string, createdAt: number, extra: Partial<Idea> = {}): Idea => ({
  id,
  text: `idea ${id}`,
  source: 'text',
  tags: [],
  researchTiming: 'endOfDay',
  researchStatus: 'queued',
  createdAt,
  updatedAt: createdAt,
  ...extra,
});
const run = (id: string, ideaIds: string[], extra: Partial<ResearchRun> = {}): ResearchRun => ({
  id,
  ideaIds,
  timing: 'endOfDay',
  model: 'm',
  status: 'done',
  title: id,
  sources: [],
  createdAt: 1,
  ...extra,
});

const H = 3_600_000;
const base = Date.UTC(2026, 11, 18, 3); // Dec 17 21:00 in Chicago

describe('groupByDay', () => {
  it('groups newest first in the user zone', () => {
    const items = [idea('a', base), idea('b', base + 4 * H), idea('c', base - 1 * H)];
    const s = groupByDay(items, 'America/Chicago');
    expect(s.map((x) => x.key)).toEqual(['2026-12-18', '2026-12-17']);
    expect(s[1]!.data.map((i) => i.id)).toEqual(['a', 'c']);
    expect(groupByDay(items, 'UTC').map((x) => x.key)).toEqual(['2026-12-18']);
  });
});

describe('filters', () => {
  const ideas = [idea('a', base, { topicId: 't1' }), idea('b', base + H), idea('c', base - 30 * H)];
  it('filterByTopic', () => {
    expect(filterByTopic(ideas, 't1').map((i) => i.id)).toEqual(['a']);
    expect(filterByTopic(ideas, null)).toHaveLength(3);
  });
  it('capturedOn returns that local day, oldest first', () => {
    expect(capturedOn(ideas, '2026-12-17', 'America/Chicago').map((i) => i.id)).toEqual(['a', 'b']);
    expect(doneTodayLines(capturedOn(ideas, '2026-12-17', 'America/Chicago'))).toEqual(['idea a', 'idea b']);
  });
  it('findTopicByName is case-insensitive', () => {
    const t = { id: 't', name: 'Stocks', summary: '', openQuestions: [], createdAt: 0 };
    expect(findTopicByName([t], ' stocks ')).toBe(t);
  });
});

describe('reading slot', () => {
  it('shows done runs until all their ideas are read', () => {
    const ideas = new Map([
      ['a', idea('a', 1, { researchStatus: 'read' })],
      ['b', idea('b', 1, { researchStatus: 'done' })],
    ]);
    const runs = [
      run('r1', ['a']),
      run('r2', ['a', 'b'], { completedAt: 10 }),
      run('r3', ['b'], { status: 'running' }),
      run('r4', [], { completedAt: 5 }),
    ];
    expect(isRunRead(runs[0]!, ideas)).toBe(true);
    expect(unreadRuns(runs, ideas).map((r) => r.id)).toEqual(['r2', 'r4']);
  });
});

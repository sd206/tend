import type { Idea, ResearchRun, Topic } from '@shared/model';
import { dateKey } from './dates';
import { ideaTitle } from './idea';

export interface DaySection<T> {
  key: string;
  data: T[];
}

/** Groups items (newest first) into day sections in the user's time zone. */
export function groupByDay<T extends { createdAt: number }>(items: T[], timeZone: string): DaySection<T>[] {
  const sorted = [...items].sort((a, b) => b.createdAt - a.createdAt);
  const sections: DaySection<T>[] = [];
  for (const item of sorted) {
    const key = dateKey(item.createdAt, timeZone);
    const last = sections[sections.length - 1];
    if (last && last.key === key) last.data.push(item);
    else sections.push({ key, data: [item] });
  }
  return sections;
}

export function filterByTopic(ideas: Idea[], topicId: string | null): Idea[] {
  if (!topicId) return ideas;
  return ideas.filter((i) => i.topicId === topicId);
}

/** Ideas captured on local day `key`, oldest first. */
export function capturedOn(ideas: Idea[], key: string, timeZone: string): Idea[] {
  return ideas.filter((i) => dateKey(i.createdAt, timeZone) === key).sort((a, b) => a.createdAt - b.createdAt);
}

/** Short lines for the journal's doneToday context. */
export function doneTodayLines(ideas: Idea[], max = 20): string[] {
  return ideas.slice(0, max).map((i) => ideaTitle(i).slice(0, 140));
}

/**
 * Reading slot: finished runs the user has not opened yet. "Read" is tracked
 * on ideas (idea.researchStatus = 'read'), because ResearchRun is server-written.
 * A run counts as read when every idea it covers is marked read.
 */
export function unreadRuns(runs: ResearchRun[], ideasById: Map<string, Idea>): ResearchRun[] {
  return runs
    .filter((r) => r.status === 'done')
    .filter((r) => !isRunRead(r, ideasById))
    .sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt));
}

export function isRunRead(run: ResearchRun, ideasById: Map<string, Idea>): boolean {
  if (run.ideaIds.length === 0) return false;
  return run.ideaIds.every((id) => ideasById.get(id)?.researchStatus === 'read');
}

export function sortTopics(topics: Topic[]): Topic[] {
  return [...topics].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

export function findTopicByName(topics: Topic[], name: string): Topic | undefined {
  const n = name.trim().toLowerCase();
  return topics.find((t) => t.name.trim().toLowerCase() === n);
}

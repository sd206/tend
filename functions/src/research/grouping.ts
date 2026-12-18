/** Groups queued ideas into one research run per user + topic. Pure. */
import type { Idea } from '../shared/model';

export interface OwnedIdea {
  uid: string;
  idea: Idea;
}

export interface IdeaGroup {
  uid: string;
  /** undefined = ideas without a topic. */
  topicId?: string;
  ideas: Idea[];
}

const NO_TOPIC = '\u0000none';

/** Stable order: by uid, then topic, ideas oldest first. */
export function groupByUserAndTopic(items: OwnedIdea[]): IdeaGroup[] {
  const map = new Map<string, IdeaGroup>();
  for (const { uid, idea } of items) {
    const topicKey = idea.topicId ?? NO_TOPIC;
    const key = `${uid}\u0001${topicKey}`;
    let g = map.get(key);
    if (!g) {
      g = { uid, topicId: idea.topicId, ideas: [] };
      map.set(key, g);
    }
    g.ideas.push(idea);
  }
  const groups = [...map.values()];
  for (const g of groups) g.ideas.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  groups.sort((a, b) => a.uid.localeCompare(b.uid) || (a.topicId ?? '').localeCompare(b.topicId ?? ''));
  return groups;
}

/** Splits a large group so one run never carries more than `max` ideas. */
export function chunkGroup(group: IdeaGroup, max: number): IdeaGroup[] {
  if (group.ideas.length <= max) return [group];
  const out: IdeaGroup[] = [];
  for (let i = 0; i < group.ideas.length; i += max) {
    out.push({ ...group, ideas: group.ideas.slice(i, i + max) });
  }
  return out;
}

/** True when an idea has something to research (voice ideas wait for their transcript). */
export function hasResearchableContent(idea: Pick<Idea, 'text' | 'transcript' | 'sourceUrl'>): boolean {
  return !!(idea.text?.trim() || idea.transcript?.trim() || idea.sourceUrl?.trim());
}

/** The create/update trigger runs research immediately only for these. */
export function shouldRunNow(idea: Pick<Idea, 'researchTiming' | 'researchStatus' | 'text' | 'transcript' | 'sourceUrl'>): boolean {
  return idea.researchTiming === 'now' && idea.researchStatus === 'queued' && hasResearchableContent(idea);
}

/** Tag ideas that have text but no tags, once per text change. */
export function shouldAutoTag(
  before: Pick<Idea, 'text'> | undefined,
  after: Pick<Idea, 'text' | 'tags'>,
): boolean {
  const text = after.text?.trim();
  if (!text || (after.tags?.length ?? 0) > 0) return false;
  return !before || before.text?.trim() !== text;
}

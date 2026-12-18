import type { Idea, IdeaSource, ResearchTiming } from '@shared/model';
import { initialStatusFor } from './timing';
import { normalizeUrl } from './url';

export interface CaptureInput {
  id: string;
  text: string;
  source: IdeaSource;
  timing: ResearchTiming;
  topicId?: string | null;
  url?: string | null;
  audioPath?: string;
  now: number;
}

/** Firestore rejects `undefined`; drop those keys. */
export function stripUndefined<T extends object>(obj: T): T {
  const out = {} as T;
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

/** Hashtags in the text become tags ("#stocks" -> "stocks"). */
export function extractTags(text: string): string[] {
  const tags = new Set<string>();
  for (const m of text.matchAll(/(^|\s)#([\p{L}\p{N}_-]{2,40})/gu)) {
    if (m[2]) tags.add(m[2].toLowerCase());
  }
  return [...tags];
}

export function buildIdea(input: CaptureInput): Idea {
  const text = input.text.trim();
  return stripUndefined<Idea>({
    id: input.id,
    text,
    source: input.source,
    tags: extractTags(text),
    topicId: input.topicId ?? undefined,
    sourceUrl: normalizeUrl(input.url),
    audioPath: input.audioPath,
    researchTiming: input.timing,
    researchStatus: initialStatusFor(input.timing),
    createdAt: input.now,
    updatedAt: input.now,
  });
}

/** Something worth saving: text, a link, or a voice memo. */
export function canSave(text: string, url: string, hasAudio: boolean): boolean {
  return text.trim().length > 0 || normalizeUrl(url) !== undefined || hasAudio;
}

export function audioPathFor(uid: string, ideaId: string): string {
  return `users/${uid}/audio/${ideaId}.m4a`;
}

/** One-line title for lists. */
export function ideaTitle(idea: Pick<Idea, 'text' | 'transcript' | 'sourceUrl' | 'source'>): string {
  const t = idea.text.trim() || idea.transcript?.trim() || idea.sourceUrl || '';
  if (t) return t.split('\n')[0] ?? t;
  return idea.source === 'voice' ? 'Voice memo (transcribing…)' : 'Untitled';
}

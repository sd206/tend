/**
 * Tend data model, shared by the Expo app and Cloud Functions.
 * Canonical copy lives in /shared/model.ts. functions/ copies it at build time
 * (see functions/package.json "prebuild"); do not edit the copy.
 *
 * Firestore layout (all per-user, private by default):
 *   users/{uid}                         -> UserProfile
 *   users/{uid}/ideas/{ideaId}          -> Idea
 *   users/{uid}/journal/{yyyy-mm-dd}    -> JournalEntry
 *   users/{uid}/topics/{topicId}        -> Topic
 *   users/{uid}/research/{runId}        -> ResearchRun
 */

/** When the user wants research on a capture. Drives model choice and cost. */
export type ResearchTiming = 'now' | 'hours' | 'endOfDay' | 'none';

export type ResearchStatus =
  | 'none' // user chose no research
  | 'queued' // waiting for its tier's window
  | 'running' // a model call or batch is in flight
  | 'done' // result written, waiting in the reading slot
  | 'read' // user opened it
  | 'failed';

export type IdeaSource = 'text' | 'voice' | 'share';

/** Timestamps are epoch milliseconds to keep both sides free of SDK types. */
export interface Idea {
  id: string;
  text: string;
  /** Voice memo transcript, if captured by voice. */
  transcript?: string;
  /** Storage path of the original audio (users/{uid}/audio/{ideaId}.m4a). */
  audioPath?: string;
  /** Shared link or video URL. */
  sourceUrl?: string;
  source: IdeaSource;
  tags: string[];
  topicId?: string;
  researchTiming: ResearchTiming;
  researchStatus: ResearchStatus;
  /** Latest research run for this idea. */
  researchRunId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface JournalEntry {
  /** yyyy-mm-dd in the user's time zone; also the document id. */
  date: string;
  entry: string;
  /** Raw check-in answer the entry was written from. */
  rawAnswer?: string;
  doneToday: string[];
  mood?: 1 | 2 | 3 | 4 | 5;
  /** Always true in phase 1. */
  private: true;
  createdAt: number;
  updatedAt: number;
}

export interface Topic {
  id: string;
  name: string; // e.g. "Stocks", "New tech"
  /** Rolling summary of everything researched so far. */
  summary: string;
  openQuestions: string[];
  lastResearchedAt?: number;
  /** Optional Google Doc that collects dated research sections. */
  driveDocId?: string;
  /** Default timing learned or set for captures into this topic. */
  defaultTiming?: ResearchTiming;
  createdAt: number;
}

export interface ResearchSource {
  title: string;
  url: string;
}

export interface ResearchRun {
  id: string;
  ideaIds: string[];
  topicId?: string;
  timing: Exclude<ResearchTiming, 'none'>;
  model: string;
  status: ResearchStatus;
  title: string;
  /** Markdown write-up. Always lists sources. */
  body?: string;
  sources: ResearchSource[];
  /** Anthropic Message Batch id for endOfDay runs. */
  batchId?: string;
  searchesUsed?: number;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  error?: string;
  createdAt: number;
  completedAt?: number;
}

export interface UserProfile {
  uid: string;
  displayName?: string;
  /** IANA time zone, e.g. "America/Chicago". */
  timeZone: string;
  /** Local "HH:mm" when the user reads research and gets the journal prompt. */
  eveningTime: string;
  /** Expo push token for the reading-slot nudge. */
  expoPushToken?: string;
  /** Monthly research budget in USD. */
  monthlyBudgetUsd: number;
  /** Spend so far this month, maintained by functions. */
  monthSpendUsd: number;
  /** yyyy-mm the spend counter belongs to. */
  spendMonth: string;
  /** Short "about me" used as cached context for research. */
  about?: string;
  createdAt: number;
}

/** Per-tier settings. Model ids and caps in one place so cost is easy to tune. */
export const RESEARCH_TIERS = {
  now: { model: 'claude-haiku-5-5', maxSearches: 3, maxTokens: 2000, batch: false },
  hours: { model: 'claude-sonnet-5-5', maxSearches: 10, maxTokens: 6000, batch: false },
  endOfDay: { model: 'claude-opus-5-5', maxSearches: 10, maxTokens: 8000, batch: true },
} as const;

/** Hours to wait before an "hours" capture becomes eligible. */
export const HOURS_TIER_DELAY_H = 3;

export const DEFAULT_EVENING_TIME = '20:30';
export const DEFAULT_MONTHLY_BUDGET_USD = 10;

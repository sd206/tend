/**
 * Firestore side of the research engine: claiming ideas, writing runs, updating
 * topics, spend and nudges. Decisions are delegated to the pure modules.
 */
import { FieldValue, type DocumentReference, type Firestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import {
  DEFAULT_EVENING_TIME,
  DEFAULT_MONTHLY_BUDGET_USD,
  type Idea,
  type ResearchRun,
  type Topic,
  type UserProfile,
} from '../shared/model';
import { sendExpoPush } from '../lib/push';
import { applySpend, decideBudget, effectiveMonthSpend, type BudgetDecision, type TierConfig, type TierName } from './budget';
import { runResearch, type MessagesClient, type RunOutcome } from './engine';
import { buildNudgeMessage, decideNudge, type NudgeState } from './nudge';
import { buildResearchParams } from './prompt';
import { buildSeeds } from './seed';
import { isAtOrAfterEvening, localTime } from './timing';

/** UserProfile plus server-only bookkeeping fields stored on the same doc. */
export type ServerProfile = UserProfile & NudgeState;

export const userRef = (db: Firestore, uid: string) => db.doc(`users/${uid}`);
export const ideaRef = (db: Firestore, uid: string, ideaId: string) => db.doc(`users/${uid}/ideas/${ideaId}`);
export const topicRef = (db: Firestore, uid: string, topicId: string) => db.doc(`users/${uid}/topics/${topicId}`);
export const runsCol = (db: Firestore, uid: string) => db.collection(`users/${uid}/research`);

export function withProfileDefaults(uid: string, data: Partial<ServerProfile> | undefined): ServerProfile {
  return {
    uid,
    timeZone: 'UTC',
    eveningTime: DEFAULT_EVENING_TIME,
    monthlyBudgetUsd: DEFAULT_MONTHLY_BUDGET_USD,
    monthSpendUsd: 0,
    spendMonth: '',
    createdAt: 0,
    ...data,
  } as ServerProfile;
}

export async function loadProfile(db: Firestore, uid: string): Promise<ServerProfile> {
  const snap = await userRef(db, uid).get();
  return withProfileDefaults(uid, snap.data() as Partial<ServerProfile> | undefined);
}

export async function loadTopic(db: Firestore, uid: string, topicId?: string): Promise<Topic | undefined> {
  if (!topicId) return undefined;
  const snap = await topicRef(db, uid, topicId).get();
  return snap.exists ? ({ id: snap.id, ...snap.data() } as Topic) : undefined;
}

/** Budget decision with the month counter interpreted in the user's zone. */
export function budgetFor(profile: ServerProfile, tier: TierName, nowMs: number): BudgetDecision {
  const month = localTime(nowMs, profile.timeZone).month;
  return decideBudget(tier, effectiveMonthSpend(profile, month), profile.monthlyBudgetUsd);
}

/**
 * Atomically moves ideas from 'queued' to 'running'. Returns the ideas this caller won;
 * ideas already taken by another invocation are skipped (makes triggers/schedules idempotent).
 */
export async function claimIdeas(db: Firestore, uid: string, ideaIds: string[], nowMs: number): Promise<Idea[]> {
  if (ideaIds.length === 0) return [];
  return db.runTransaction(async (tx) => {
    const refs = ideaIds.map((id) => ideaRef(db, uid, id));
    const snaps = await tx.getAll(...refs);
    const claimed: Idea[] = [];
    for (const s of snaps) {
      const idea = s.exists ? ({ ...(s.data() as Idea), id: s.id }) : undefined;
      if (!idea || idea.researchStatus !== 'queued') continue;
      tx.update(s.ref, { researchStatus: 'running', updatedAt: nowMs });
      claimed.push(idea);
    }
    return claimed;
  });
}

export async function releaseIdeas(db: Firestore, uid: string, ideaIds: string[], nowMs: number): Promise<void> {
  const batch = db.batch();
  for (const id of ideaIds) batch.update(ideaRef(db, uid, id), { researchStatus: 'queued', updatedAt: nowMs });
  await batch.commit();
}

/** Writes a failed run (e.g. over budget) and marks its ideas failed without calling the API. */
export async function writeFailedRun(
  db: Firestore,
  uid: string,
  base: Pick<ResearchRun, 'ideaIds' | 'topicId' | 'timing' | 'model'>,
  error: string,
  nowMs: number,
): Promise<string> {
  const ref = runsCol(db, uid).doc();
  const run: ResearchRun = {
    id: ref.id,
    ...base,
    status: 'failed',
    title: '',
    sources: [],
    error,
    createdAt: nowMs,
    completedAt: nowMs,
  };
  const batch = db.batch();
  batch.set(ref, run);
  for (const id of base.ideaIds) {
    batch.update(ideaRef(db, uid, id), { researchStatus: 'failed', researchRunId: ref.id, updatedAt: nowMs });
  }
  await batch.commit();
  return ref.id;
}

/**
 * Writes a finished run: run doc, idea statuses, topic summary/openQuestions, and spend.
 * Returns the run title when it succeeded (for the reading nudge).
 */
export async function finalizeRun(
  db: Firestore,
  uid: string,
  runRef: DocumentReference,
  run: Pick<ResearchRun, 'ideaIds' | 'topicId'>,
  outcome: RunOutcome,
  nowMs: number,
): Promise<string | undefined> {
  const ok = outcome.ok && outcome.parsed;
  const update: Partial<ResearchRun> = {
    status: ok ? 'done' : 'failed',
    searchesUsed: outcome.usage.searches,
    inputTokens: outcome.usage.inputTokens + outcome.usage.cacheReadTokens + outcome.usage.cacheWriteTokens,
    outputTokens: outcome.usage.outputTokens,
    costUsd: outcome.costUsd,
    completedAt: nowMs,
  };
  if (ok && outcome.parsed) {
    update.title = outcome.parsed.title;
    update.body = outcome.parsed.body;
    update.sources = outcome.parsed.sources;
  } else {
    update.error = outcome.error ?? 'unknown';
  }

  const batch = db.batch();
  batch.set(runRef, update, { merge: true });
  for (const id of run.ideaIds) {
    batch.update(ideaRef(db, uid, id), {
      researchStatus: ok ? 'done' : 'failed',
      researchRunId: runRef.id,
      updatedAt: nowMs,
    });
  }
  if (ok && run.topicId && outcome.parsed) {
    const topicUpdate: Partial<Topic> = { lastResearchedAt: nowMs };
    if (outcome.parsed.summary) topicUpdate.summary = outcome.parsed.summary;
    if (outcome.parsed.openQuestions) topicUpdate.openQuestions = outcome.parsed.openQuestions;
    const tRef = topicRef(db, uid, run.topicId);
    if ((await tRef.get()).exists) batch.update(tRef, topicUpdate);
  }
  await batch.commit();
  if (outcome.costUsd > 0) await addSpend(db, uid, outcome.costUsd, nowMs);
  return ok ? outcome.parsed?.title : undefined;
}

export async function addSpend(db: Firestore, uid: string, costUsd: number, nowMs: number): Promise<void> {
  const ref = userRef(db, uid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const profile = withProfileDefaults(uid, snap.data() as Partial<ServerProfile> | undefined);
    const next = applySpend(profile, costUsd, localTime(nowMs, profile.timeZone).month);
    tx.set(ref, next, { merge: true });
  });
}

/**
 * Runs one live (non-batch) research run for a claimed group of ideas.
 * Returns the title on success.
 */
export async function runLiveGroup(opts: {
  db: Firestore;
  client: MessagesClient;
  uid: string;
  tier: TierName;
  topicId?: string;
  ideas: Idea[];
  nowMs: number;
}): Promise<string | undefined> {
  const { db, client, uid, tier, topicId, ideas } = opts;
  const ideaIds = ideas.map((i) => i.id);
  const profile = await loadProfile(db, uid);
  const decision = budgetFor(profile, tier, opts.nowMs);
  if (decision.action === 'skip') {
    logger.info('research skipped: budget', { uid, tier, ideaIds });
    await writeFailedRun(db, uid, { ideaIds, topicId, timing: tier, model: '' }, 'budget', opts.nowMs);
    return undefined;
  }
  const config: TierConfig = { ...decision.config, batch: false };
  const topic = await loadTopic(db, uid, topicId);
  const runRef = runsCol(db, uid).doc();
  const pending: ResearchRun = {
    id: runRef.id,
    ideaIds,
    topicId,
    timing: tier,
    model: config.model,
    status: 'running',
    title: '',
    sources: [],
    createdAt: opts.nowMs,
  };
  await runRef.set(pending);

  let outcome: RunOutcome;
  try {
    const seeds = await buildSeeds(ideas);
    const params = buildResearchParams({ config, about: profile.about, topic, seeds, nowMs: Date.now() });
    outcome = await runResearch(client, params, config);
  } catch (err) {
    logger.error('research call failed', { uid, runId: runRef.id, err: String(err) });
    outcome = {
      ok: false,
      error: 'api_error',
      usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, searches: 0 },
      costUsd: 0,
    };
  }
  logger.info('research run finished', {
    uid,
    runId: runRef.id,
    tier,
    model: config.model,
    downgraded: decision.downgraded,
    ok: outcome.ok,
    error: outcome.error,
    costUsd: outcome.costUsd,
  });
  return finalizeRun(db, uid, runRef, { ideaIds, topicId }, outcome, Date.now());
}

/**
 * New reads landed for a user: send the evening nudge now, or remember it for eveningTime.
 * State changes are committed before the push is sent, so a retry never double-sends.
 */
export async function notifyNewReads(db: Firestore, uid: string, titles: string[], nowMs: number): Promise<void> {
  await processNudge(db, uid, titles, nowMs, (p) => isAtOrAfterEvening(nowMs, p.timeZone, p.eveningTime));
}

export async function processNudge(
  db: Firestore,
  uid: string,
  newTitles: string[],
  nowMs: number,
  eveningReached: (p: ServerProfile) => boolean,
): Promise<void> {
  const ref = userRef(db, uid);
  const toSend = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return undefined;
    const profile = withProfileDefaults(uid, snap.data() as Partial<ServerProfile>);
    const localDate = localTime(nowMs, profile.timeZone).date;
    const decision = decideNudge({
      state: profile,
      newTitles,
      localDate,
      eveningReached: eveningReached(profile),
      hasPushToken: !!profile.expoPushToken,
    });
    if (decision.action === 'send') {
      tx.update(ref, { pendingReadingNudge: FieldValue.delete(), lastNudgeDate: localDate });
      return { token: profile.expoPushToken as string, titles: decision.titles };
    }
    if (decision.action === 'defer') tx.update(ref, { pendingReadingNudge: decision.titles.slice(-20) });
    return undefined;
  });
  if (!toSend) return;
  const msg = buildNudgeMessage(toSend.titles);
  if (!msg) return;
  const ok = await sendExpoPush(toSend.token, msg);
  logger.info('reading nudge', { uid, ok, count: toSend.titles.length });
}

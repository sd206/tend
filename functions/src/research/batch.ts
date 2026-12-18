/**
 * endOfDay tier: one Anthropic Message Batch per user per evening (Opus, 50% cheaper),
 * and the poller that writes the results back.
 */
import type Anthropic from '@anthropic-ai/sdk';
import type { Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import type { Idea, ResearchRun } from '../shared/model';
import type { TierConfig } from './budget';
import { emptyUsage, outcomeFromReplies, type RunOutcome } from './engine';
import { chunkGroup, groupByUserAndTopic, hasResearchableContent } from './grouping';
import { buildResearchParams } from './prompt';
import { buildSeeds } from './seed';
import {
  budgetFor,
  claimIdeas,
  finalizeRun,
  loadProfile,
  loadTopic,
  notifyNewReads,
  releaseIdeas,
  runsCol,
  writeFailedRun,
} from './store';

/** The slice of the SDK batch API we use (mockable). */
export interface BatchesClient {
  messages: {
    batches: {
      create(body: Anthropic.Messages.BatchCreateParams): Promise<Anthropic.Messages.MessageBatch>;
      retrieve(id: string): Promise<Anthropic.Messages.MessageBatch>;
      results(id: string): Promise<AsyncIterable<Anthropic.Messages.MessageBatchIndividualResponse>>;
    };
  };
}

export const MAX_IDEAS_PER_RUN = 15;
/** Batches normally finish within 24h; after this we give up on a run. */
export const BATCH_GIVE_UP_MS = 26 * 60 * 60 * 1000;

/** Submits all queued endOfDay ideas of one user as one batch. Returns the batch id, if any. */
export async function submitEndOfDayForUser(
  db: Firestore,
  client: BatchesClient,
  uid: string,
  nowMs: number,
): Promise<string | undefined> {
  const snap = await db
    .collection(`users/${uid}/ideas`)
    .where('researchTiming', '==', 'endOfDay')
    .where('researchStatus', '==', 'queued')
    .limit(200)
    .get();
  const ready = snap.docs.map((d) => ({ ...(d.data() as Idea), id: d.id })).filter(hasResearchableContent);
  if (ready.length === 0) return undefined;

  const claimed = await claimIdeas(db, uid, ready.map((i) => i.id), nowMs);
  if (claimed.length === 0) return undefined;
  const groups = groupByUserAndTopic(claimed.map((idea) => ({ uid, idea }))).flatMap((g) => chunkGroup(g, MAX_IDEAS_PER_RUN));

  const profile = await loadProfile(db, uid);
  const decision = budgetFor(profile, 'endOfDay', nowMs);
  if (decision.action === 'skip') {
    for (const g of groups) {
      await writeFailedRun(db, uid, { ideaIds: g.ideas.map((i) => i.id), topicId: g.topicId, timing: 'endOfDay', model: '' }, 'budget', nowMs);
    }
    logger.info('endOfDay skipped: budget', { uid, ideas: claimed.length });
    return undefined;
  }
  const config: TierConfig = { ...decision.config, batch: true };

  const runs: ResearchRun[] = [];
  const requests: Anthropic.Messages.BatchCreateParams.Request[] = [];
  try {
    for (const g of groups) {
      const runRef = runsCol(db, uid).doc();
      const topic = await loadTopic(db, uid, g.topicId);
      const seeds = await buildSeeds(g.ideas);
      // custom_id = run doc id (Firestore ids match ^[a-zA-Z0-9_-]{1,64}$).
      requests.push({ custom_id: runRef.id, params: buildResearchParams({ config, about: profile.about, topic, seeds, nowMs }) });
      runs.push({
        id: runRef.id,
        ideaIds: g.ideas.map((i) => i.id),
        topicId: g.topicId,
        timing: 'endOfDay',
        model: config.model,
        status: 'running',
        title: '',
        sources: [],
        createdAt: nowMs,
      });
    }
    const batch = await client.messages.batches.create({ requests });
    const write = db.batch();
    for (const run of runs) write.set(runsCol(db, uid).doc(run.id), { ...run, batchId: batch.id });
    await write.commit();
    logger.info('endOfDay batch submitted', { uid, batchId: batch.id, runs: runs.length, model: config.model, downgraded: decision.downgraded });
    return batch.id;
  } catch (err) {
    logger.error('endOfDay batch submit failed; ideas re-queued', { uid, err: String(err) });
    await releaseIdeas(db, uid, claimed.map((i) => i.id), nowMs);
    return undefined;
  }
}

function failedOutcome(error: string): RunOutcome {
  return { ok: false, error, usage: emptyUsage(), costUsd: 0 };
}

/** Checks running batch runs; writes results for batches that ended. */
export async function pollBatches(db: Firestore, client: BatchesClient, nowMs: number): Promise<void> {
  const snap = await db
    .collectionGroup('research')
    .where('timing', '==', 'endOfDay')
    .where('status', '==', 'running')
    .limit(500)
    .get();
  const byBatch = new Map<string, QueryDocumentSnapshot[]>();
  for (const doc of snap.docs) {
    const batchId = (doc.data() as ResearchRun).batchId;
    if (!batchId) continue;
    byBatch.set(batchId, [...(byBatch.get(batchId) ?? []), doc]);
  }

  for (const [batchId, docs] of byBatch) {
    try {
      await pollOneBatch(db, client, batchId, docs, nowMs);
    } catch (err) {
      logger.error('batch poll failed', { batchId, err: String(err) });
    }
  }
}

async function pollOneBatch(
  db: Firestore,
  client: BatchesClient,
  batchId: string,
  docs: QueryDocumentSnapshot[],
  nowMs: number,
): Promise<void> {
  const batch = await client.messages.batches.retrieve(batchId);
  const byRunId = new Map(docs.map((d) => [d.id, d]));
  const titlesByUser = new Map<string, string[]>();

  const finish = async (doc: QueryDocumentSnapshot, outcome: RunOutcome) => {
    const run = doc.data() as ResearchRun;
    const uid = doc.ref.parent.parent?.id;
    if (!uid) return;
    const title = await finalizeRun(db, uid, doc.ref, { ideaIds: run.ideaIds, topicId: run.topicId }, outcome, Date.now());
    if (title) titlesByUser.set(uid, [...(titlesByUser.get(uid) ?? []), title]);
  };

  if (batch.processing_status !== 'ended') {
    const oldest = Math.min(...docs.map((d) => (d.data() as ResearchRun).createdAt));
    if (nowMs - oldest > BATCH_GIVE_UP_MS) {
      for (const d of docs) await finish(d, failedOutcome('batch_timeout'));
    }
    return;
  }

  const results = await client.messages.batches.results(batchId);
  for await (const r of results) {
    const doc = byRunId.get(r.custom_id);
    if (!doc) continue;
    byRunId.delete(r.custom_id);
    const run = doc.data() as ResearchRun;
    const config: TierConfig = { model: run.model, maxSearches: 0, maxTokens: 0, batch: true };
    const outcome =
      r.result.type === 'succeeded' ? outcomeFromReplies([r.result.message], config) : failedOutcome(`batch_${r.result.type}`);
    await finish(doc, outcome);
  }
  for (const doc of byRunId.values()) await finish(doc, failedOutcome('batch_missing_result'));

  for (const [uid, titles] of titlesByUser) await notifyNewReads(db, uid, titles, Date.now());
  logger.info('batch results written', { batchId, runs: docs.length });
}

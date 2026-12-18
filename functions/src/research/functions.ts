/** Cloud Functions entry points for the research engine. */
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import type { Idea } from '../shared/model';
import { db } from '../lib/admin';
import { ANTHROPIC_API_KEY, anthropicClient } from '../lib/secrets';
import { buildTagParams, parseTags, textOf } from '../tagging/tags';
import { MAX_IDEAS_PER_RUN, pollBatches, submitEndOfDayForUser } from './batch';
import { chunkGroup, groupByUserAndTopic, hasResearchableContent, shouldAutoTag, shouldRunNow, type OwnedIdea } from './grouping';
import { claimIdeas, ideaRef, notifyNewReads, processNudge, runLiveGroup, withProfileDefaults, type ServerProfile } from './store';
import { hoursTierCutoff, inEndOfDaySubmitWindow, inEveningNudgeWindow } from './timing';

/**
 * On idea create/update:
 *  - auto-tag ideas that have text but no tags (Haiku, cheap);
 *  - run 'now' research immediately (Haiku + capped web search).
 * 'hours' and 'endOfDay' ideas stay queued for the scheduled functions.
 */
export const onIdeaWritten = onDocumentWritten(
  { document: 'users/{uid}/ideas/{ideaId}', secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 300, memory: '512MiB' },
  async (event) => {
    const after = event.data?.after;
    if (!after?.exists) return;
    const { uid, ideaId } = event.params;
    const idea = { ...(after.data() as Idea), id: ideaId };
    const before = event.data?.before?.exists ? (event.data.before.data() as Idea) : undefined;
    const client = anthropicClient();

    if (shouldAutoTag(before, idea)) {
      try {
        const reply = await client.messages.create(buildTagParams({ text: idea.text, sourceUrl: idea.sourceUrl }));
        const tags = parseTags(textOf(reply));
        if (tags.length) await ideaRef(db(), uid, ideaId).update({ tags, updatedAt: Date.now() });
      } catch (err) {
        logger.warn('auto-tag failed', { uid, ideaId, err: String(err) });
      }
    }

    if (shouldRunNow(idea)) {
      const claimed = await claimIdeas(db(), uid, [ideaId], Date.now());
      if (claimed.length === 0) return; // another invocation took it
      const title = await runLiveGroup({ db: db(), client, uid, tier: 'now', topicId: idea.topicId, ideas: claimed, nowMs: Date.now() });
      logger.info('now research done', { uid, ideaId, ok: !!title });
    }
  },
);

/** Every 30 min: 'hours' ideas older than HOURS_TIER_DELAY_H, one Sonnet run per user+topic. */
export const researchHoursSweep = onSchedule(
  { schedule: '*/30 * * * *', timeZone: 'UTC', secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 540, memory: '512MiB' },
  async () => {
    const nowMs = Date.now();
    const snap = await db()
      .collectionGroup('ideas')
      .where('researchTiming', '==', 'hours')
      .where('researchStatus', '==', 'queued')
      .where('createdAt', '<=', hoursTierCutoff(nowMs))
      .orderBy('createdAt')
      .limit(300)
      .get();
    const items: OwnedIdea[] = [];
    for (const d of snap.docs) {
      const uid = d.ref.parent.parent?.id;
      const idea = { ...(d.data() as Idea), id: d.id };
      if (uid && hasResearchableContent(idea)) items.push({ uid, idea });
    }
    const groups = groupByUserAndTopic(items).flatMap((g) => chunkGroup(g, MAX_IDEAS_PER_RUN));
    const client = anthropicClient();
    const titlesByUser = new Map<string, string[]>();
    for (const g of groups) {
      try {
        const claimed = await claimIdeas(db(), g.uid, g.ideas.map((i) => i.id), Date.now());
        if (claimed.length === 0) continue;
        const title = await runLiveGroup({ db: db(), client, uid: g.uid, tier: 'hours', topicId: g.topicId, ideas: claimed, nowMs: Date.now() });
        if (title) titlesByUser.set(g.uid, [...(titlesByUser.get(g.uid) ?? []), title]);
      } catch (err) {
        logger.error('hours group failed', { uid: g.uid, topicId: g.topicId, err: String(err) });
      }
    }
    for (const [uid, titles] of titlesByUser) await notifyNewReads(db(), uid, titles, Date.now());
    logger.info('hours sweep', { ideas: items.length, groups: groups.length });
  },
);

/**
 * Hourly, per user:
 *  - ~3h before eveningTime: submit queued endOfDay ideas as ONE Message Batch;
 *  - at eveningTime: send a deferred "new reads" nudge.
 */
export const researchHourly = onSchedule(
  { schedule: '0 * * * *', timeZone: 'UTC', secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 540, memory: '512MiB' },
  async () => {
    const nowMs = Date.now();
    const users = await db().collection('users').get();
    const client = anthropicClient();
    let submitted = 0;
    for (const doc of users.docs) {
      const profile = withProfileDefaults(doc.id, doc.data() as Partial<ServerProfile>);
      try {
        if (inEndOfDaySubmitWindow(nowMs, profile.timeZone, profile.eveningTime)) {
          if (await submitEndOfDayForUser(db(), client, doc.id, nowMs)) submitted++;
        }
        if (profile.pendingReadingNudge?.length && inEveningNudgeWindow(nowMs, profile.timeZone, profile.eveningTime)) {
          await processNudge(db(), doc.id, [], nowMs, () => true);
        }
      } catch (err) {
        logger.error('hourly user step failed', { uid: doc.id, err: String(err) });
      }
    }
    logger.info('hourly research tick', { users: users.size, batchesSubmitted: submitted });
  },
);

/** Every 15 min: poll running endOfDay batches and write their results. */
export const researchBatchPoll = onSchedule(
  { schedule: '*/15 * * * *', timeZone: 'UTC', secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 540, memory: '512MiB' },
  async () => {
    await pollBatches(db(), anthropicClient(), Date.now());
  },
);

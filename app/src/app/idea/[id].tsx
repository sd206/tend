import type { ResearchRun } from '@shared/model';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { ideaTitle } from '@/logic/idea';
import { statusChip } from '@/logic/status';
import { timingLabel } from '@/logic/timing';
import { markIdeasRead } from '@/services/ideas';
import { useSession, useUid } from '@/services/session';
import { Card, Chip, Label, Muted, Row, Screen, styles } from '@/ui/components';
import { Markdown, openLink } from '@/ui/Markdown';

export default function IdeaDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUid();
  const { ideasById, runs, topics } = useSession();
  const idea = id ? ideasById.get(id) : undefined;
  const run: ResearchRun | undefined = idea
    ? (runs.find((r) => r.id === idea.researchRunId) ??
      runs.find((r) => r.ideaIds.includes(idea.id) && r.status === 'done'))
    : undefined;
  const shouldMarkRead = Boolean(idea && run?.status === 'done' && idea.researchStatus === 'done');
  useEffect(() => {
    // Opening an idea with a finished write-up counts as reading it.
    if (shouldMarkRead && id) markIdeasRead(uid, [id]);
  }, [shouldMarkRead, uid, id]);
  if (!idea) {
    return (
      <Screen>
        <Muted>This idea isn't here anymore.</Muted>
      </Screen>
    );
  }
  const topic = topics.find((t) => t.id === idea.topicId);
  const chip = statusChip(idea.researchStatus);

  return (
    <Screen>
      <Stack.Screen options={{ title: ideaTitle(idea).slice(0, 40) }} />
      {idea.text ? <Text style={styles.body}>{idea.text}</Text> : null}
      <Row>
        <Muted>{new Date(idea.createdAt).toLocaleString()}</Muted>
        {topic ? (
          <Chip label={topic.name} onPress={() => router.push({ pathname: '/topic/[id]', params: { id: topic.id } })} />
        ) : null}
        <Chip label={`Research: ${timingLabel(idea.researchTiming)}`} />
        {chip ? <Chip label={chip.label} tone={chip.tone} /> : null}
      </Row>
      {idea.sourceUrl ? (
        <Text style={[styles.body, { textDecorationLine: 'underline' }]} onPress={() => openLink(idea.sourceUrl!)}>
          {idea.sourceUrl}
        </Text>
      ) : null}
      {idea.source === 'voice' ? (
        <Card>
          <Label>Transcript</Label>
          <Text style={styles.body}>{idea.transcript ?? 'Transcribing… this usually takes a moment.'}</Text>
        </Card>
      ) : null}
      {idea.tags.length ? (
        <Row>
          {idea.tags.map((t) => (
            <Chip key={t} label={`#${t}`} />
          ))}
        </Row>
      ) : null}
      {run?.body ? (
        <Card>
          <Label>{run.title}</Label>
          <Markdown source={run.body} />
          {run.sources.length ? <Label>Sources</Label> : null}
          {run.sources.map((s) => (
            <Text
              key={s.url}
              style={[styles.body, { textDecorationLine: 'underline' }]}
              onPress={() => openLink(s.url)}>
              {s.title || s.url}
            </Text>
          ))}
        </Card>
      ) : idea.researchStatus === 'queued' || idea.researchStatus === 'running' ? (
        <Muted>Research is on its way.</Muted>
      ) : null}
    </Screen>
  );
}

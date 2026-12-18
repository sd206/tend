import type { ResearchTiming } from '@shared/model';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Text } from 'react-native';

import { TIMING_OPTIONS } from '@/logic/timing';
import { setTopicDefaultTiming } from '@/services/ideas';
import { useSession, useUid } from '@/services/session';
import { Card, Chip, Label, Muted, Row, Screen, styles } from '@/ui/components';
import { IdeaRow } from '@/ui/IdeaRow';

export default function TopicDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUid();
  const { topics, runs, ideas } = useSession();
  const topic = topics.find((t) => t.id === id);
  const topicRuns = useMemo(() => runs.filter((r) => r.topicId === id), [runs, id]);
  const topicIdeas = useMemo(() => ideas.filter((i) => i.topicId === id), [ideas, id]);

  if (!topic) {
    return (
      <Screen>
        <Muted>This topic isn't here anymore.</Muted>
      </Screen>
    );
  }
  const setDefault = (t: ResearchTiming) => setTopicDefaultTiming(uid, topic.id, t);

  return (
    <Screen>
      <Stack.Screen options={{ title: topic.name }} />
      {topic.summary ? (
        <Text style={styles.body}>{topic.summary}</Text>
      ) : (
        <Muted>No summary yet. It grows as research comes in.</Muted>
      )}
      {topic.lastResearchedAt ? (
        <Muted>Last researched {new Date(topic.lastResearchedAt).toLocaleDateString()}</Muted>
      ) : null}

      {topic.openQuestions.length ? (
        <Card>
          <Label>Open questions</Label>
          {topic.openQuestions.map((q, i) => (
            <Text key={i} style={styles.body}>
              • {q}
            </Text>
          ))}
        </Card>
      ) : null}

      <Label>Default research timing</Label>
      <Row>
        {TIMING_OPTIONS.map((o) => (
          <Chip
            key={o.value}
            label={o.label}
            selected={(topic.defaultTiming ?? 'endOfDay') === o.value}
            onPress={() => setDefault(o.value)}
          />
        ))}
      </Row>

      <Label>Research runs</Label>
      {topicRuns.length === 0 ? <Muted>None yet.</Muted> : null}
      {topicRuns.map((r) => (
        <Card
          key={r.id}
          onPress={
            r.status === 'done' ? () => router.push({ pathname: '/run/[id]', params: { id: r.id } }) : undefined
          }>
          <Text style={[styles.body, { fontWeight: '600' }]}>{r.title}</Text>
          <Muted>
            {new Date(r.completedAt ?? r.createdAt).toLocaleDateString()} ·{' '}
            {r.status === 'done' ? 'Ready' : r.status === 'failed' ? 'Will retry' : 'In progress'}
          </Muted>
        </Card>
      ))}

      <Label>Ideas</Label>
      {topicIdeas.map((i) => (
        <IdeaRow key={i.id} idea={i} />
      ))}
    </Screen>
  );
}

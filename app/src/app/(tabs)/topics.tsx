import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text } from 'react-native';

import { findTopicByName, sortTopics } from '@/logic/grouping';
import { createTopic } from '@/services/ideas';
import { useSession, useUid } from '@/services/session';
import { Card, Chip, Field, Muted, Row, Screen, styles } from '@/ui/components';

function lastResearchedLabel(ms?: number): string {
  if (!ms) return 'Not researched yet';
  return `Last researched ${new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

export default function TopicsTab() {
  const uid = useUid();
  const { topics, ideas } = useSession();
  const [name, setName] = useState('');
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of ideas) if (i.topicId) m.set(i.topicId, (m.get(i.topicId) ?? 0) + 1);
    return m;
  }, [ideas]);

  const add = () => {
    const n = name.trim();
    if (!n || findTopicByName(topics, n)) return setName('');
    createTopic(uid, n);
    setName('');
  };

  return (
    <Screen>
      <Row>
        <Field value={name} onChangeText={setName} placeholder="New topic" onSubmitEditing={add} style={{ flex: 1 }} />
        <Chip label="Add" onPress={add} />
      </Row>
      {topics.length === 0 ? <Muted>Topics keep related ideas together, like "Stocks" or "New tech".</Muted> : null}
      {sortTopics(topics).map((t) => (
        <Card key={t.id} onPress={() => router.push({ pathname: '/topic/[id]', params: { id: t.id } })}>
          <Text style={[styles.body, { fontWeight: '600' }]}>{t.name}</Text>
          {t.summary ? (
            <Text style={styles.body} numberOfLines={3}>
              {t.summary}
            </Text>
          ) : null}
          {t.openQuestions.length > 0 ? (
            <Muted>
              {t.openQuestions.length} open question{t.openQuestions.length === 1 ? '' : 's'}: {t.openQuestions[0]}
            </Muted>
          ) : null}
          <Muted>
            {counts.get(t.id) ?? 0} ideas · {lastResearchedLabel(t.lastResearchedAt)}
          </Muted>
        </Card>
      ))}
    </Screen>
  );
}

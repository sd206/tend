import { router } from 'expo-router';
import { useMemo } from 'react';
import { Text } from 'react-native';

import { unreadRuns } from '@/logic/grouping';
import { useSession } from '@/services/session';
import { Card, Muted, Screen, styles } from '@/ui/components';

export default function TonightTab() {
  const { runs, ideasById, topics } = useSession();
  const ready = useMemo(() => unreadRuns(runs, ideasById), [runs, ideasById]);
  const topicName = (id?: string) => topics.find((t) => t.id === id)?.name;
  const inProgress = runs.filter((r) => r.status === 'queued' || r.status === 'running').length;

  return (
    <Screen>
      {ready.length === 0 ? (
        <Muted>
          {inProgress > 0
            ? `Nothing to read yet. ${inProgress} ${inProgress === 1 ? 'look is' : 'looks are'} underway.`
            : "You're all caught up. Anything you capture will be looked into and waiting here."}
        </Muted>
      ) : (
        <Muted>
          {ready.length === 1 ? 'One thing is ready for you.' : `${ready.length} things are ready for you.`}
        </Muted>
      )}
      {ready.map((r) => (
        <Card key={r.id} onPress={() => router.push({ pathname: '/run/[id]', params: { id: r.id } })}>
          <Text style={[styles.body, { fontWeight: '600' }]}>{r.title}</Text>
          <Muted>{[topicName(r.topicId), `${r.sources.length} sources`].filter(Boolean).join(' · ')}</Muted>
        </Card>
      ))}
    </Screen>
  );
}

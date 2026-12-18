import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { markIdeasRead } from '@/services/ideas';
import { useSession, useUid } from '@/services/session';
import { Card, Label, Muted, Screen, styles } from '@/ui/components';
import { Markdown, openLink } from '@/ui/Markdown';

/**
 * Reading view for one research run. Opening it marks the run's ideas
 * researchStatus='read' (ResearchRun itself is server-written), which is
 * what removes it from Tonight and syncs across devices.
 */
export default function RunDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUid();
  const { runs, ideasById } = useSession();
  const run = runs.find((r) => r.id === id);

  useEffect(() => {
    if (!run || run.status !== 'done') return;
    const unread = run.ideaIds.filter((i) => {
      const s = ideasById.get(i)?.researchStatus;
      return s !== undefined && s !== 'read';
    });
    if (unread.length) markIdeasRead(uid, unread);
  }, [run, ideasById, uid]);

  if (!run) {
    return (
      <Screen>
        <Muted>This write-up isn't available.</Muted>
      </Screen>
    );
  }
  return (
    <Screen>
      <Stack.Screen options={{ title: run.title.slice(0, 40) }} />
      <Text style={styles.title}>{run.title}</Text>
      {run.completedAt ? <Muted>{new Date(run.completedAt).toLocaleString()}</Muted> : null}
      {run.body ? <Markdown source={run.body} /> : <Muted>Still being written.</Muted>}
      {run.sources.length ? (
        <Card>
          <Label>Sources</Label>
          {run.sources.map((s) => (
            <Text
              key={s.url}
              style={[styles.body, { textDecorationLine: 'underline' }]}
              onPress={() => openLink(s.url)}>
              {s.title || s.url}
            </Text>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

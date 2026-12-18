import type { Idea, Topic } from '@shared/model';
import { router } from 'expo-router';
import { Text } from 'react-native';

import { ideaTitle } from '@/logic/idea';
import { statusChip } from '@/logic/status';
import { Card, Chip, Muted, Row, styles } from './components';

export function IdeaRow({ idea, topic }: { idea: Idea; topic?: Topic }) {
  const chip = statusChip(idea.researchStatus);
  const time = new Date(idea.createdAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return (
    <Card onPress={() => router.push({ pathname: '/idea/[id]', params: { id: idea.id } })}>
      <Text style={styles.body} numberOfLines={3}>
        {ideaTitle(idea)}
      </Text>
      <Row>
        <Muted>{time}</Muted>
        {idea.source === 'voice' ? <Muted>· voice</Muted> : null}
        {idea.sourceUrl ? <Muted>· link</Muted> : null}
        {topic ? <Chip label={topic.name} /> : null}
        {chip ? <Chip label={chip.label} tone={chip.tone} /> : null}
      </Row>
    </Card>
  );
}

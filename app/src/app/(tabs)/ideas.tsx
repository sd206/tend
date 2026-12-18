import { useMemo, useState } from 'react';
import { SectionList, Text, View } from 'react-native';

import { dateKey, dayLabel } from '@/logic/dates';
import { filterByTopic, groupByDay, sortTopics } from '@/logic/grouping';
import { useSession } from '@/services/session';
import { Chip, Muted, Row, styles } from '@/ui/components';
import { IdeaRow } from '@/ui/IdeaRow';
import { colors, space } from '@/ui/theme';

export default function IdeasTab() {
  const { ideas, topics, timeZone } = useSession();
  const [topicId, setTopicId] = useState<string | null>(null);
  const topicsById = useMemo(() => new Map(topics.map((t) => [t.id, t])), [topics]);
  const sections = useMemo(() => groupByDay(filterByTopic(ideas, topicId), timeZone), [ideas, topicId, timeZone]);
  const todayKey = dateKey(Date.now(), timeZone);

  return (
    <SectionList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: space.lg, gap: space.sm }}
      sections={sections}
      keyExtractor={(i) => i.id}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={
        <Row style={{ marginBottom: space.sm }}>
          <Chip label="All" selected={topicId === null} onPress={() => setTopicId(null)} />
          {sortTopics(topics).map((t) => (
            <Chip key={t.id} label={t.name} selected={topicId === t.id} onPress={() => setTopicId(t.id)} />
          ))}
        </Row>
      }
      renderSectionHeader={({ section }) => (
        <Text style={[styles.label, { marginTop: space.md }]}>{dayLabel(section.key, todayKey)}</Text>
      )}
      renderItem={({ item }) => (
        <View style={{ marginTop: space.sm }}>
          <IdeaRow idea={item} topic={item.topicId ? topicsById.get(item.topicId) : undefined} />
        </View>
      )}
      ListEmptyComponent={<Muted>Nothing here yet. Ideas you capture will gather here.</Muted>}
    />
  );
}

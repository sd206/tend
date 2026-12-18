import * as WebBrowser from 'expo-web-browser';
import { Text, View } from 'react-native';

import { parseMarkdown, type Inline } from '@/logic/markdown';
import { isSafeHttpUrl } from '@/logic/url';
import { styles } from './components';
import { colors, space } from './theme';

export function openLink(url: string) {
  if (isSafeHttpUrl(url)) WebBrowser.openBrowserAsync(url).catch(() => undefined);
}

function Inlines({ items }: { items: Inline[] }) {
  return (
    <>
      {items.map((it, i) =>
        it.kind === 'link' ? (
          <Text
            key={i}
            accessibilityRole="link"
            onPress={() => openLink(it.url)}
            style={{ color: colors.accent, textDecorationLine: 'underline' }}>
            {it.text}
          </Text>
        ) : (
          <Text key={i} style={it.bold ? { fontWeight: '700' } : undefined}>
            {it.text}
          </Text>
        ),
      )}
    </>
  );
}

const headingSize = { 1: 22, 2: 19, 3: 17 } as const;

export function Markdown({ source }: { source: string }) {
  const blocks = parseMarkdown(source);
  return (
    <View style={{ gap: space.sm }}>
      {blocks.map((b, i) => {
        if (b.kind === 'heading')
          return (
            <Text
              key={i}
              style={[styles.body, { fontSize: headingSize[b.level], fontWeight: '600', marginTop: space.sm }]}>
              <Inlines items={b.inlines} />
            </Text>
          );
        if (b.kind === 'bullet')
          return (
            <View key={i} style={{ flexDirection: 'row', gap: space.sm, paddingLeft: space.xs }}>
              <Text style={styles.body}>{b.marker}</Text>
              <Text style={[styles.body, { flex: 1 }]}>
                <Inlines items={b.inlines} />
              </Text>
            </View>
          );
        return (
          <Text key={i} style={styles.body}>
            <Inlines items={b.inlines} />
          </Text>
        );
      })}
    </View>
  );
}

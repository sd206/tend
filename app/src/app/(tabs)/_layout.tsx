import { Link, Tabs } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Pressable, type ColorValue } from 'react-native';

import { unreadRuns } from '@/logic/grouping';
import { useSession } from '@/services/session';
import { colors } from '@/ui/theme';

type SymbolName = SymbolViewProps['name'];

function icon(name: SymbolName) {
  return ({ color }: { color: ColorValue }) => <SymbolView name={name} tintColor={color as string} size={24} />;
}

function SettingsButton() {
  return (
    <Link href="/settings" asChild>
      <Pressable accessibilityLabel="Settings" hitSlop={8} style={{ marginRight: 16 }}>
        <SymbolView
          name={{ ios: 'gearshape', android: 'settings', web: 'settings' }}
          tintColor={colors.muted}
          size={22}
        />
      </Pressable>
    </Link>
  );
}

export default function TabLayout() {
  const { runs, ideasById } = useSession();
  const unread = unreadRuns(runs, ideasById).length;
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.border },
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        headerRight: () => <SettingsButton />,
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Capture',
          tabBarIcon: icon({ ios: 'square.and.pencil', android: 'edit_note', web: 'edit_note' }),
        }}
      />
      <Tabs.Screen
        name="ideas"
        options={{ title: 'Ideas', tabBarIcon: icon({ ios: 'lightbulb', android: 'lightbulb', web: 'lightbulb' }) }}
      />
      <Tabs.Screen
        name="topics"
        options={{ title: 'Topics', tabBarIcon: icon({ ios: 'folder', android: 'folder', web: 'folder' }) }}
      />
      <Tabs.Screen
        name="tonight"
        options={{
          title: 'Tonight',
          tabBarIcon: icon({ ios: 'moon.stars', android: 'bedtime', web: 'bedtime' }),
          // A soft count of what's ready to read (sage, never red).
          tabBarBadge: unread > 0 ? unread : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.accent, color: colors.onAccent },
        }}
      />
      <Tabs.Screen
        name="journal"
        options={{ title: 'Journal', tabBarIcon: icon({ ios: 'book', android: 'book', web: 'book' }) }}
      />
    </Tabs>
  );
}

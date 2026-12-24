import { Tabs } from 'expo-router';

import { Icon, type IconName } from '@/components/kit';
import { useTheme } from '@/hooks/use-theme';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'groups', title: 'Groups', icon: 'everyone' },
  { name: 'friends', title: 'Friends', icon: 'person' },
  { name: 'activity', title: 'Activity', icon: 'history' },
  { name: 'more', title: 'More', icon: 'more' },
];

export default function TabLayout() {
  const theme = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarStyle: { backgroundColor: theme.card, borderTopColor: theme.border },
        tabBarHideOnKeyboard: true,
      }}>
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{ title: t.title, tabBarIcon: ({ color, size }) => <Icon name={t.icon} size={size} color={String(color)} /> }}
        />
      ))}
    </Tabs>
  );
}

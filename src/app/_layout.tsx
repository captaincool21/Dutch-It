import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { LedgerProvider } from '@/state/ledger';
import { SessionProvider } from '@/state/session';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const theme = useTheme();

  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <LedgerProvider>
        <SessionProvider>
          <Stack
            screenOptions={{
              headerBackTitle: 'Back',
              headerShadowVisible: false,
              headerStyle: { backgroundColor: theme.background },
              headerTintColor: theme.accent,
              headerTitleStyle: { color: theme.text, fontWeight: '700' },
              contentStyle: { backgroundColor: theme.background },
            }}>
            <Stack.Screen name="(tabs)" options={{ title: '', headerShown: false }} />
            <Stack.Screen name="group/[id]" options={{ title: 'Group' }} />
            <Stack.Screen name="group/edit" options={{ title: 'Group' }} />
            <Stack.Screen name="friend/[id]" options={{ title: 'Friend' }} />
            <Stack.Screen name="expense/[id]" options={{ title: 'Expense' }} />
            <Stack.Screen name="expense/edit" options={{ title: 'Expense' }} />
            <Stack.Screen name="settle" options={{ title: 'Settle up' }} />
            <Stack.Screen name="insights" options={{ title: 'Spending' }} />
            <Stack.Screen name="review" options={{ title: 'Check the bill' }} />
            <Stack.Screen name="people" options={{ title: 'Who was there?' }} />
            <Stack.Screen name="assign" options={{ title: 'Who had what?' }} />
            <Stack.Screen name="summary" options={{ title: 'Who pays what' }} />
          </Stack>
        </SessionProvider>
      </LedgerProvider>
    </ThemeProvider>
  );
}

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { RecordPayments } from '@/components/save-split';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { restoreLook } from '@/state/appearance';
import { LedgerProvider } from '@/state/ledger';
import { SessionProvider } from '@/state/session';

SplashScreen.preventAutoHideAsync();
restoreLook();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const theme = useTheme();

  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  const base = colorScheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigation = {
    ...base,
    colors: { ...base.colors, primary: theme.accent, background: theme.background, card: theme.card, text: theme.text, border: theme.border },
  };

  return (
    <ThemeProvider value={navigation}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <LedgerProvider>
        <SessionProvider>
          <RecordPayments />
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
            <Stack.Screen name="privacy" options={{ title: 'Privacy policy' }} />
            <Stack.Screen name="join/[code]" options={{ title: 'Join a bill' }} />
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

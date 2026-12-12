import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { SessionProvider } from '@/state/session';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();

  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <SessionProvider>
        <Stack screenOptions={{ headerBackTitle: 'Back' }}>
          <Stack.Screen name="index" options={{ title: 'Dutch It' }} />
          <Stack.Screen name="review" options={{ title: 'Check the bill' }} />
          <Stack.Screen name="people" options={{ title: 'Who was there?' }} />
          <Stack.Screen name="assign" options={{ title: 'Who had what?' }} />
          <Stack.Screen name="summary" options={{ title: 'Who pays what' }} />
        </Stack>
      </SessionProvider>
    </ThemeProvider>
  );
}

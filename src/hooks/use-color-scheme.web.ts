import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

import { getLook, subscribeLook } from '@/state/appearance';

function subscribe(onStoreChange: () => void) {
  const system = Appearance.addChangeListener(onStoreChange);
  const chosen = subscribeLook(onStoreChange);
  return () => {
    system.remove();
    chosen();
  };
}

function current() {
  const look = getLook();
  return look === 'system' ? Appearance.getColorScheme() : look;
}

export function useColorScheme() {
  // Match the server's fallback during hydration before reading the browser's color scheme.
  return useSyncExternalStore(subscribe, current, () => 'light');
}

import { useSyncExternalStore } from 'react';

import { applyScheme } from '@/lib/apply-scheme';
import { load, save } from '@/lib/storage';

// Light, dark, or whatever the phone uses. Remembered on this phone.

export type Look = 'system' | 'light' | 'dark';
const KEY = 'dutchit.look.v1';
const listeners = new Set<() => void>();
let look: Look | null = null;

export function getLook(): Look {
  if (look === null) {
    let saved: string | null = null;
    try {
      saved = load(KEY);
    } catch {
      // Follow the phone.
    }
    look = saved === 'light' || saved === 'dark' ? saved : 'system';
  }
  return look;
}

export function setLook(next: Look) {
  look = next;
  try {
    save(KEY, next);
  } catch {
    // It still applies until the app closes.
  }
  applyScheme(next);
  listeners.forEach((l) => l());
}

/** Call once when the app starts. */
export const restoreLook = () => applyScheme(getLook());

export function subscribeLook(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useLook = (): Look => useSyncExternalStore(subscribeLook, getLook, () => 'system');

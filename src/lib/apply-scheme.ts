import { Appearance } from 'react-native';

/** Tells the phone too, so the keyboard and system dialogs match. */
export function applyScheme(look: 'system' | 'light' | 'dark') {
  Appearance.setColorScheme(look === 'system' ? 'auto' : look);
}

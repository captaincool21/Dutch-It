/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#24211E',
    background: '#F7F5F2',
    backgroundElement: '#F0EDE8',
    backgroundSelected: '#E4DFD8',
    textSecondary: '#7A736C',
    card: '#FFFFFF',
    border: '#ECE7E0',
    accent: '#B9653F',
    accentSoft: '#F6ECE5',
    onAccent: '#FFFFFF',
    success: '#3E7A5A',
    successSoft: '#E9F2EC',
    warn: '#8E6420',
    warnSoft: '#F7F0E2',
    danger: '#B4483F',
    veg: '#2E8540',
    nonveg: '#9B3A22',
  },
  dark: {
    text: '#EDEAE6',
    background: '#121212',
    backgroundElement: '#1E1E1E',
    backgroundSelected: '#2B2B2B',
    textSecondary: '#A39D96',
    card: '#1A1A1A',
    border: '#292929',
    accent: '#D9906C',
    accentSoft: '#2B211C',
    onAccent: '#1A1310',
    success: '#7DBF98',
    successSoft: '#18241D',
    warn: '#D9B06A',
    warnSoft: '#262014',
    danger: '#E08B83',
    veg: '#6CC07E',
    nonveg: '#E08A6A',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 640;

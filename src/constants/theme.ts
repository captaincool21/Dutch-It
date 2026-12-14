/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#1B1A19',
    background: '#F6F4F1',
    backgroundElement: '#EFECE8',
    backgroundSelected: '#E3DFDA',
    textSecondary: '#6B6661',
    card: '#FFFFFF',
    border: '#ECE7E1',
    accent: '#E8611A',
    accentSoft: '#FDEBDF',
    onAccent: '#FFFFFF',
    success: '#1E8A5A',
    successSoft: '#E3F4EA',
    warn: '#A55A00',
    warnSoft: '#FDF1DE',
    danger: '#C93636',
    veg: '#1E8A3C',
    nonveg: '#9C2A10',
  },
  dark: {
    text: '#F4F2EF',
    background: '#0E0E10',
    backgroundElement: '#1F1F23',
    backgroundSelected: '#2C2C31',
    textSecondary: '#A9A49E',
    card: '#18181B',
    border: '#2A2A2F',
    accent: '#F27434',
    accentSoft: '#3A2216',
    onAccent: '#FFFFFF',
    success: '#4CC38A',
    successSoft: '#15291F',
    warn: '#F0A94B',
    warnSoft: '#2E2212',
    danger: '#F06A6A',
    veg: '#4CC36A',
    nonveg: '#E0603F',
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

/**
 * Every colour in the app. A soft mint on light, deep forest green on dark.
 * Text colours are kept at 4.5:1 contrast or better on the backgrounds they sit on.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#0B2B26',
    background: '#F2F9F4',
    backgroundElement: '#E4F1E8',
    backgroundSelected: '#C9E0D1',
    textSecondary: '#4F6B61',
    card: '#FFFFFF',
    border: '#D7E8DD',
    accent: '#2C6B57',
    accentSoft: '#DAF1DE',
    onAccent: '#FFFFFF',
    success: '#2B7048',
    successSoft: '#DDF3E3',
    warn: '#7C5A17',
    warnSoft: '#FBF1D9',
    danger: '#A9443E',
    veg: '#2E8540',
    nonveg: '#9B3A22',
  },
  dark: {
    text: '#E4F3E8',
    background: '#051F20',
    backgroundElement: '#113230',
    backgroundSelected: '#235347',
    textSecondary: '#9DBCAB',
    card: '#0B2B26',
    border: '#1B423A',
    accent: '#9BD0AC',
    accentSoft: '#163832',
    onAccent: '#051F20',
    success: '#8FD6A6',
    successSoft: '#12382C',
    warn: '#E6C583',
    warnSoft: '#2E2C18',
    danger: '#F2A59D',
    veg: '#7ACB8B',
    nonveg: '#EFA083',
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

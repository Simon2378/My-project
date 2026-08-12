/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
    tint: '#3c87f7',
    success: '#1f9254',
    danger: '#d9433e',
    onTint: '#ffffff',
    border: '#E0E1E6',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
    tint: '#5b9dff',
    success: '#3fc37a',
    danger: '#ff6b66',
    onTint: '#001531',
    border: '#2E3135',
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

// Corner radius scale — sm for compact controls (chips, small badges), md
// for the everyday buttons/inputs/cards, lg for large hero-style surfaces.
export const Radius = {
  sm: 8,
  md: 12,
  lg: 20,
} as const;

// Subtle elevation for surfaces that should read as "raised" above the
// background — cards, the primary CTA button, dropdown panels. Kept faint
// on purpose: a heavy drop shadow reads as dated, a barely-there one reads
// as considered. Shadows are effectively invisible against a black dark-mode
// background, so `elevation` (Android's own depth system, independent of
// shadow color) is what actually carries the effect there.
export const Shadows = {
  card: {
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  raised: {
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

// One accent color per weekday (Monday → Saturday), used to color-code the
// Timetable screen so each day reads as visually distinct at a glance.
// These work as accents on top of themed cards (badges, left-border
// stripes) rather than full backgrounds, so the same values suit both
// light and dark mode.
export const WeekdayAccentColors = [
  '#4F6EF7', // Monday — indigo
  '#12B76A', // Tuesday — green
  '#F79009', // Wednesday — amber
  '#9E77ED', // Thursday — violet
  '#EE46BC', // Friday — pink
  '#06AED4', // Saturday — cyan
] as const;

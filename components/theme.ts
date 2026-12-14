// V3 design: one color per feature (same on the menu, cards and panels) and a light/dark
// palette that follows the phone. App.tsx re-mounts the tree when the phone switches, so
// styles made with themed() are rebuilt for the new palette.
import {useColorScheme} from 'react-native';
import {useMemo} from 'react';

/** Feature colors: identical in light and dark mode. */
export const FEATURE = {
  accent: '#FF6B4A', // the menu ball
  friends: '#8B5CF6',
  parking: '#2F7BFF',
  favorites: '#EC4899',
  alarms: '#F59E0B',
  stats: '#22C55E',
  features: '#14B8A6',
  home: '#14B8A6',
  sos: '#E11D48',
  route: '#2F7BFF',
  me: '#2F7BFF',
} as const;

const DARK = {
  dark: true,
  bg: '#081329', // screens
  card: '#102342', // cards, sheets
  field: '#152E51', // inputs, secondary buttons
  button: '#23416A',
  chrome: '#13264B', // floating controls over the map
  text: '#FFFFFF',
  soft: '#BECEE6',
  muted: '#7F93B5',
  link: '#78CBFF',
  line: '#243754',
  scrim: 'rgba(4,10,24,0.55)',
  shadow: '#000000',
};

const LIGHT: typeof DARK = {
  dark: false,
  bg: '#F3F6FB',
  card: '#FFFFFF',
  field: '#EBF0F7',
  button: '#E1E8F2',
  chrome: '#FFFFFF',
  text: '#14213D',
  soft: '#3D4B66',
  muted: '#6B7A94',
  link: '#1D63D8',
  line: '#DCE3EE',
  scrim: 'rgba(10,20,40,0.30)',
  shadow: '#1B2A4A',
};

export type Palette = typeof DARK;
export const palettes = {dark: DARK, light: LIGHT};

export function useTheme(): Palette {
  return useColorScheme() === 'light' ? LIGHT : DARK;
}

/** Styles that depend on the palette: const useStyles = themed(t => StyleSheet.create({...})). */
export function themed<T>(make: (t: Palette) => T) {
  const cache = new Map<Palette, T>();
  return function useStyles(): T {
    const t = useTheme();
    return useMemo(() => {
      if (!cache.has(t)) cache.set(t, make(t));
      return cache.get(t) as T;
    }, [t]);
  };
}

import { useColorScheme } from 'react-native';
import { colors, radius, size, space, touch, type } from './tokens';

export * from './tokens';

/** The current theme: colour roles for the phone's light/dark setting, plus type, space and radius tokens. */
export function useTheme() {
  const dark = useColorScheme() === 'dark';
  return { dark, ...(dark ? colors.dark : colors.light), type, space, radius, touch, size };
}

export type Theme = ReturnType<typeof useTheme>;

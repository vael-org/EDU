import { useFonts } from 'expo-font';
// Per-weight imports: the packages' main entry would bundle every weight.
import { NotoSans_400Regular } from '@expo-google-fonts/noto-sans/400Regular';
import { NotoSans_600SemiBold } from '@expo-google-fonts/noto-sans/600SemiBold';
import { NotoSans_700Bold } from '@expo-google-fonts/noto-sans/700Bold';
import { NotoSerif_600SemiBold } from '@expo-google-fonts/noto-serif/600SemiBold';
import { NotoSerif_700Bold } from '@expo-google-fonts/noto-serif/700Bold';

/**
 * Loads the app's Noto fonts (bundled with the app, SIL Open Font License 1.1; no font service is contacted).
 * Returns true when loading is finished, also when it failed: the app then falls back to the system font
 * instead of staying on the splash screen.
 */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({ NotoSans_400Regular, NotoSans_600SemiBold, NotoSans_700Bold, NotoSerif_600SemiBold, NotoSerif_700Bold });
  return loaded || !!error;
}

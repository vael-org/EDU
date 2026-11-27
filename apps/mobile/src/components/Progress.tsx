import { View } from 'react-native';
import { useTheme } from '../theme';

/** Course progress bar. Always pair it with a visible percentage: colour isn't the only cue. */
export function Progress({ value, label }: { value: number; label: string }) {
  const theme = useTheme();
  const now = Math.round(Math.min(100, Math.max(0, value)));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now }}
      style={{ height: 6, borderRadius: theme.radius.full, backgroundColor: theme.border, overflow: 'hidden' }}
    >
      <View style={{ width: `${now}%`, height: '100%', backgroundColor: theme.primary }} />
    </View>
  );
}

import { Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import type { ColorRole } from '../theme';
import { Icon, type IconName } from './Icon';

/**
 * A 44 × 44 icon button. `label` is required: it's what a screen reader says.
 * `badge`: shows the unread dot; its text (already translated by the caller) is added to the label.
 */
export function IconButton({ icon, label, onPress, badge, color = 'text' }: { icon: IconName; label: string; onPress: () => void; badge?: string; color?: ColorRole }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge}` : label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({ minWidth: theme.touch.min, minHeight: theme.touch.min, borderRadius: theme.radius.full, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name={icon} color={color} />
      {badge ? <View style={{ position: 'absolute', top: 7, right: 7, width: 10, height: 10, borderRadius: 5, backgroundColor: theme.danger }} /> : null}
    </Pressable>
  );
}

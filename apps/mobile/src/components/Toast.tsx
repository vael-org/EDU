import { Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { Text } from './ui';

/** Feedback after an action that worked (failures are shown inline, not in a toast). */
export function Toast({ message, actionLabel, onAction }: { message: string; actionLabel?: string; onAction?: () => void }) {
  const theme = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[3], paddingHorizontal: theme.space[4], paddingVertical: theme.space[3], borderRadius: theme.radius.md, backgroundColor: theme.inverseBg }}
    >
      <Text style={{ color: theme.inverseText, flex: 1 }}>{message}</Text>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} onPress={onAction} hitSlop={8} style={{ minHeight: theme.touch.min, justifyContent: 'center' }}>
          <Text style={[theme.type.label, { color: theme.inverseText, textDecorationLine: 'underline' }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

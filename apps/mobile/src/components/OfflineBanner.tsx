import { View } from 'react-native';
import { useTheme } from '../theme';
import { Icon } from './Icon';
import { Text } from './ui';

/** Shown at the top while offline. Cached screens stay readable; actions wait for the connection. */
export function OfflineBanner({ offline, message }: { offline: boolean; message: string }) {
  const theme = useTheme();
  if (!offline) return null;
  return (
    <View accessible accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2], paddingHorizontal: theme.space[4], paddingVertical: theme.space[2], backgroundColor: theme.inverseBg }}>
      <Icon name="wifi-off" size={18} color="inverseText" />
      <Text style={[theme.type.metaStrong, { color: theme.inverseText, flex: 1 }]}>{message}</Text>
    </View>
  );
}

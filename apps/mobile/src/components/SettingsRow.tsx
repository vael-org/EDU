import { Pressable, View } from 'react-native';
import { useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { Text } from './ui';

/** A row in a settings list: icon, label, optional value, chevron. Read as "label, value". */
export function SettingsRow({ icon, label, value, onPress, danger }: { icon: IconName; label: string; value?: string; onPress: () => void; danger?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: theme.size.row, flexDirection: 'row', alignItems: 'center', gap: theme.space[3], paddingHorizontal: theme.space[4], backgroundColor: pressed ? theme.surface : theme.bg })}
    >
      <Icon name={icon} color={danger ? 'danger' : 'text'} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: danger ? theme.danger : theme.text }}>{label}</Text>
      </View>
      {value ? <Text style={[theme.type.meta, { color: theme.muted }]}>{value}</Text> : null}
      <Icon name="chevron-right" size={20} color="muted" />
    </Pressable>
  );
}

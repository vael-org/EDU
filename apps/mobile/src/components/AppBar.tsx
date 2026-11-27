import { router } from 'expo-router';
import { View } from 'react-native';
import { useTheme } from '../theme';
import { useI18n } from '../i18n';
import { IconButton } from './IconButton';
import { Text } from './ui';

/** Top bar. Large = tab root (serif title). With `back`: pushed screen (system back also works). */
export function AppBar({ title, back, action }: { title: string; back?: boolean; action?: React.ReactNode }) {
  const theme = useTheme();
  const { t } = useI18n();
  return (
    <View style={{ minHeight: theme.size.bar, flexDirection: 'row', alignItems: 'center', gap: theme.space[1], paddingLeft: back ? theme.space[1] : theme.space[4], paddingRight: theme.space[1], backgroundColor: theme.bg }}>
      {back ? <IconButton icon="chevron-left" label={t('common.back')} onPress={() => router.back()} /> : null}
      <Text accessibilityRole="header" numberOfLines={1} style={[back ? theme.type.heading : theme.type.title, { flex: 1 }]}>{title}</Text>
      {action}
    </View>
  );
}

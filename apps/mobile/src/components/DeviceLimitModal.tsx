import { View } from 'react-native';
import type { DeviceLimitDetails } from '@edu/shared';
import { useI18n } from '../i18n';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { Button, Text, useTheme } from './ui';

/** "Te veel apparaten" (design: Apparaatlimiet): pick a device to sign out, or cancel. */
export function DeviceLimitModal({ limit, onReplace, onCancel }: { limit: DeviceLimitDetails | null; onReplace: (id: string) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  return (
    <Sheet visible={!!limit} title={t('auth.deviceLimitTitle')} onClose={onCancel}>
      <Text style={{ color: theme.muted }}>{t('auth.deviceLimitBody', { max: limit?.maxDevices ?? 2 })}</Text>
      {limit?.devices.map((d) => (
        <View key={d.id} style={{ borderWidth: 1, borderColor: theme.border, borderRadius: theme.radius.md, padding: theme.space[3], gap: theme.space[2] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[3] }}>
            <Icon name={d.platform === 'WEB' ? 'laptop' : 'device'} />
            <View style={{ flex: 1 }}>
              <Text style={theme.type.bodyStrong}>{d.name ?? d.platform}</Text>
              <Text style={[theme.type.meta, { color: theme.muted }]}>{new Date(d.lastSeenAt).toLocaleString()}</Text>
            </View>
          </View>
          <Button variant="outline" title={t('auth.signOutThisDevice')} onPress={() => onReplace(d.id)} />
        </View>
      ))}
      <Button variant="ghost" title={t('common.cancel')} onPress={onCancel} />
    </Sheet>
  );
}

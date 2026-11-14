import { Modal, View } from 'react-native';
import type { DeviceLimitDetails } from '@edu/shared';
import { useI18n } from '../i18n';
import { Button, Text, useTheme } from './ui';

export function DeviceLimitModal({ limit, onReplace, onCancel }: { limit: DeviceLimitDetails | null; onReplace: (id: string) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  return (
    <Modal visible={!!limit} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}>
        <View style={{ backgroundColor: theme.bg, padding: 20, gap: 14, borderTopLeftRadius: 16, borderTopRightRadius: 16 }}>
          <Text style={{ fontSize: 20, fontWeight: '700' }}>{t('auth.deviceLimitTitle')}</Text>
          <Text style={{ color: theme.muted }}>{t('auth.deviceLimitBody', { max: limit?.maxDevices ?? 2 })}</Text>
          {limit?.devices.map((d) => (
            <View key={d.id} style={{ borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 12, gap: 8 }}>
              <Text style={{ fontWeight: '600' }}>{d.name ?? d.platform}</Text>
              <Text style={{ color: theme.muted, fontSize: 13 }}>{new Date(d.lastSeenAt).toLocaleString()}</Text>
              <Button variant="outline" title={t('auth.signOutThisDevice')} onPress={() => onReplace(d.id)} />
            </View>
          ))}
          <Button variant="ghost" title={t('common.cancel')} onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

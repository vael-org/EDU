import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import type { DeviceDto } from '@edu/shared';
import { api } from '../../src/api/client';
import { Icon } from '../../src/components/Icon';
import { Group, Page } from '../../src/components/Page';
import { ErrorState } from '../../src/components/States';
import { Button, ErrorBanner, Text, useTheme } from '../../src/components/ui';
import { useI18n } from '../../src/i18n';

/** Apparaten (design): where you're signed in; sign out other devices. */
export default function DevicesScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const [devices, setDevices] = useState<DeviceDto[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const load = useCallback(() => {
    setFailed(false);
    api<DeviceDto[]>('/me/devices').then(setDevices).catch(() => setFailed(true));
  }, []);
  useFocusEffect(load);

  const signOut = (d: DeviceDto) => {
    const name = d.name ?? d.platform;
    Alert.alert(t('app.devices.confirm', { device: name }), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('app.devices.signOut'),
        style: 'destructive',
        onPress: async () => {
          setSignOutError(null);
          try {
            await api(`/me/devices/${d.id}`, { method: 'DELETE' });
            load();
          } catch {
            setSignOutError(t('app.devices.signOutFailed'));
          }
        },
      },
    ]);
  };

  return (
    <Page title={t('app.devices.title')} back>
      <Text style={{ color: theme.muted }}>{t('app.devices.intro')}</Text>
      <ErrorBanner message={signOutError} />
      {failed ? (
        <ErrorState title={t('app.noConnection.title')} body={t('app.noConnection.body')} retryLabel={t('app.retry')} onRetry={load} offline />
      ) : devices ? (
        <Group>
          {devices.map((d) => (
            <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[3], padding: theme.space[4] }}>
              <Icon name={d.platform === 'WEB' ? 'laptop' : 'device'} />
              <View style={{ flex: 1 }}>
                <Text style={theme.type.bodyStrong}>{d.current ? `${d.name ?? d.platform} · ${t('app.devices.thisDevice')}` : d.name ?? d.platform}</Text>
                <Text style={[theme.type.meta, { color: d.current ? theme.success : theme.muted }]}>{d.current ? t('app.devices.activeNow') : new Date(d.lastSeenAt).toLocaleDateString()}</Text>
              </View>
              {!d.current ? <Button variant="outline" title={t('app.devices.signOut')} onPress={() => signOut(d)} /> : null}
            </View>
          ))}
        </Group>
      ) : null}
    </Page>
  );
}

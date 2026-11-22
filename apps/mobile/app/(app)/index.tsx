import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import type { DeviceDto, UserDto } from '@edu/shared';
import { toApiLocale } from '@edu/i18n';
import { api } from '../../src/api/client';
import { useAuth } from '../../src/auth/AuthProvider';
import { Screen } from '../../src/components/Screen';
import { Button, Text, useTheme } from '../../src/components/ui';
import { useI18n } from '../../src/i18n';

/** Phase 1 home: profile, language, signed-in devices. The course catalog replaces this in Phase 2. */
export default function HomeScreen() {
  const { t, locale, setLocale } = useI18n();
  const theme = useTheme();
  const { user, logout, setUser } = useAuth();
  const [devices, setDevices] = useState<DeviceDto[]>([]);

  useFocusEffect(
    useCallback(() => {
      void api<DeviceDto[]>('/me/devices').then(setDevices).catch(() => undefined);
    }, []),
  );

  const switchLanguage = async () => {
    const next = locale === 'en' ? 'nl' : 'en';
    setLocale(next);
    const updated = await api<UserDto>('/me', { method: 'PATCH', json: { locale: toApiLocale(next) } }).catch(() => null);
    if (updated) setUser(updated);
  };

  const signOutDevice = (d: DeviceDto) =>
    Alert.alert(d.name ?? d.platform, t('auth.signOutThisDevice'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('auth.signOut'),
        style: 'destructive',
        onPress: async () => {
          await api(`/me/devices/${d.id}`, { method: 'DELETE' });
          setDevices((list) => list.filter((x) => x.id !== d.id));
        },
      },
    ]);

  if (!user) return null;
  return (
    <Screen showLocale={false}>
      <Text style={{ fontSize: 26, fontWeight: '700' }}>{user.name}</Text>
      <Text style={{ color: theme.muted }}>{user.email ?? user.phone}</Text>
      <Text style={{ color: theme.muted }}>{t('profile.role')}: {user.role}</Text>

      <Button variant="outline" title={`${t('common.language')}: ${locale === 'en' ? 'English' : 'Nederlands'}`} onPress={switchLanguage} />

      <Text style={{ fontSize: 18, fontWeight: '700', marginTop: 8 }}>{t('profile.devices')}</Text>
      {devices.map((d) => (
        <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: theme.border, borderRadius: 10, padding: 12 }}>
          <View style={{ flexShrink: 1 }}>
            <Text style={{ fontWeight: '600' }}>{d.name ?? d.platform}</Text>
            <Text style={{ color: theme.muted, fontSize: 13 }}>{d.current ? t('profile.thisDevice') : new Date(d.lastSeenAt).toLocaleDateString()}</Text>
          </View>
          {!d.current && <Button variant="ghost" title={t('auth.signOut')} onPress={() => signOutDevice(d)} />}
        </View>
      ))}

      <Button title={t('auth.signOut')} variant="outline" onPress={logout} />
      <Button title={t('profile.deleteAccount')} variant="ghost" onPress={() => router.push('/delete-account')} />
    </Screen>
  );
}

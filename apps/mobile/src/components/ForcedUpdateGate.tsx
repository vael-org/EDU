import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import type { AppVersionCheck } from '@edu/shared';
import { api } from '../api/client';
import { APP_VERSION } from '../config';
import { Button, Text, useTheme } from './ui';

/** Blocks the app when the installed version is below the server's minimum. Fails open when offline. */
export function ForcedUpdateGate({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  const [check, setCheck] = useState<AppVersionCheck | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
    const platform = Platform.OS === 'ios' ? 'IOS' : 'ANDROID';
    void api<AppVersionCheck>(`/app-version?platform=${platform}&version=${APP_VERSION}`, { auth: false })
      .then(setCheck)
      .catch(() => undefined);
  }, []);

  if (!check?.updateRequired) return <>{children}</>;
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: theme.bg }}>
      <Text style={{ fontSize: 22, fontWeight: '700' }}>Update required · အပ်ဒိတ်လုပ်ရန် လိုအပ်ပါသည်</Text>
      <Text style={{ color: theme.muted }}>Version {check.latestVersion}</Text>
      <Button title="Update · အပ်ဒိတ်လုပ်မည်" onPress={() => Linking.openURL(check.storeUrl)} />
    </View>
  );
}

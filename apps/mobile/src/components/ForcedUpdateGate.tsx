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
    <View style={{ flex: 1, justifyContent: 'center', padding: theme.space[5], gap: theme.space[4], backgroundColor: theme.bg }}>
      <Text accessibilityRole="header" style={theme.type.title}>Update vereist · Update required</Text>
      <Text style={{ color: theme.muted }}>Versie · Version {check.latestVersion}</Text>
      <Button title="Bijwerken · Update" onPress={() => Linking.openURL(check.storeUrl)} />
    </View>
  );
}

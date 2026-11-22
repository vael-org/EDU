import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/auth/AuthProvider';
import { ForcedUpdateGate } from '../src/components/ForcedUpdateGate';
import { I18nProvider, useI18n } from '../src/i18n';
import { useAppFonts } from '../src/theme/fonts';

void SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { status } = useAuth();
  const { ready } = useI18n();
  const fontsReady = useAppFonts();
  const loading = status === 'loading' || !ready || !fontsReady;

  useEffect(() => {
    if (!loading) void SplashScreen.hideAsync();
  }, [loading]);
  if (loading) return null;

  return (
    <ForcedUpdateGate>
      <Stack screenOptions={{ headerShown: false }}>
        {/* expo-router 58 needs an explicit target: without one a guarded "/" shows "Unmatched Route". */}
        <Stack.Protected guard={status === 'signedIn'} redirectTo="/welkom">
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedOut'} redirectTo="/">
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
    </ForcedUpdateGate>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <AuthProvider>
          <StatusBar style="auto" />
          <RootNavigator />
        </AuthProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}

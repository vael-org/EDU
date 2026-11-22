import { Stack } from 'expo-router';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/auth/AuthProvider';
import { ErrorState } from '../../src/components/States';
import { useTheme } from '../../src/components/ui';
import { useI18n } from '../../src/i18n';

/**
 * Signed-in area. Without a profile (offline start, nothing saved yet) every screen would be empty,
 * so it shows "no connection" with a retry instead (O22).
 */
export default function AppLayout() {
  const { user, refresh } = useAuth();
  const { t } = useI18n();
  const theme = useTheme();
  const [retrying, setRetrying] = useState(false);

  if (!user) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
        <ErrorState
          offline
          title={t('app.noConnection.title')}
          body={t('app.noConnection.body')}
          retryLabel={t('app.retry')}
          onRetry={() => {
            if (retrying) return;
            setRetrying(true);
            void refresh().finally(() => setRetrying(false));
          }}
        />
      </SafeAreaView>
    );
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}

import { Stack } from 'expo-router';
import { useRef } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../src/auth/AuthProvider';
import { ErrorState } from '../../src/components/States';
import { useTheme } from '../../src/components/ui';
import { useI18n } from '../../src/i18n';

/**
 * Signed-in area. Without a profile every screen would be empty, so it shows why (no connection, or a
 * server error) with a retry and a way out (sign out) instead.
 */
export default function AppLayout() {
  const { user, refresh, logout, loadError } = useAuth();
  const { t } = useI18n();
  const theme = useTheme();
  const retrying = useRef(false);

  if (!user) {
    const kind = loadError === 'server' ? 'serverError' : 'noConnection';
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
        <ErrorState
          offline={kind === 'noConnection'}
          title={t(`app.${kind}.title`)}
          body={t(`app.${kind}.body`)}
          retryLabel={t('app.retry')}
          onRetry={() => {
            if (retrying.current) return; // a second tap while the first retry runs
            retrying.current = true;
            void refresh().finally(() => { retrying.current = false; });
          }}
          secondaryLabel={t('app.profile.signOut')}
          onSecondary={() => void logout()}
        />
      </SafeAreaView>
    );
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}

import { router } from 'expo-router';
import { useState } from 'react';
import { ApiError, api } from '../../src/api/client';
import { useAuth } from '../../src/auth/AuthProvider';
import { Screen } from '../../src/components/Screen';
import { Button, ErrorBanner, Field, Text, useTheme } from '../../src/components/ui';
import { errorMessage, useI18n } from '../../src/i18n';

/** In-app account deletion (required by the App Store). */
export default function DeleteAccountScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const { user, logout } = useAuth();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api('/me', { method: 'DELETE', json: { confirm: 'DELETE', password: password || undefined } });
      await logout();
    } catch (e) {
      setError(errorMessage(t, e instanceof ApiError ? e.code : undefined));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('profile.deleteAccount')} showLocale={false}>
      <Text style={{ color: theme.muted }}>
        {t('profile.deleteAccount')} — {user?.email ?? user?.phone}
      </Text>
      {user?.hasPassword && <Field label={t('auth.password')} value={password} onChangeText={setPassword} secureTextEntry />}
      <ErrorBanner message={error} />
      <Button variant="danger" title={t('profile.deleteAccount')} loading={busy} disabled={user?.hasPassword && !password} onPress={remove} />
      <Button variant="ghost" title={t('common.cancel')} onPress={() => router.back()} />
    </Screen>
  );
}

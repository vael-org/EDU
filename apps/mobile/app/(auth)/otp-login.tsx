import { router } from 'expo-router';
import { useState } from 'react';
import { ApiError } from '../../src/api/client';
import { useAuth } from '../../src/auth/AuthProvider';
import { Screen } from '../../src/components/Screen';
import { Button, ErrorBanner, Field } from '../../src/components/ui';
import { errorMessage, useI18n } from '../../src/i18n';

export default function OtpLoginScreen() {
  const { t } = useI18n();
  const auth = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await auth.sendOtp(identifier, 'LOGIN');
      router.push({ pathname: '/verify', params: { mode: 'login', identifier } });
    } catch (e) {
      setError(errorMessage(t, e instanceof ApiError ? e.code : undefined));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('auth.useOtp')}>
      <Field label={t('auth.identifier')} placeholder={t('auth.identifierHint')} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" keyboardType="email-address" />
      <ErrorBanner message={error} />
      <Button title={t('auth.sendCode')} loading={busy} disabled={!identifier} onPress={send} />
      <Button variant="ghost" title={t('common.back')} onPress={() => router.back()} />
    </Screen>
  );
}

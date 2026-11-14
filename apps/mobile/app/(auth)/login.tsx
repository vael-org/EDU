import { Link, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { ApiError } from '../../src/api/client';
import { useAuth } from '../../src/auth/AuthProvider';
import { useDeviceLimit } from '../../src/auth/useDeviceLimit';
import { DeviceLimitModal } from '../../src/components/DeviceLimitModal';
import { Screen } from '../../src/components/Screen';
import { SocialButtons } from '../../src/components/SocialButtons';
import { Button, ErrorBanner, Field, Text, useTheme } from '../../src/components/ui';
import { errorMessage, useI18n } from '../../src/i18n';

export default function LoginScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const auth = useAuth();
  const device = useDeviceLimit();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attempt = async (fn: (replace?: string) => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await device.run(fn);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'INTERNAL_ERROR';
      if (code === 'ACCOUNT_NOT_VERIFIED') {
        await auth.sendOtp(identifier, 'REGISTER').catch(() => undefined);
        router.push({ pathname: '/verify', params: { mode: 'register', identifier } });
      } else setError(errorMessage(t, code));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('auth.signIn')}>
      <Field label={t('auth.identifier')} placeholder={t('auth.identifierHint')} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" autoComplete="username" keyboardType="email-address" textContentType="username" />
      <Field label={t('auth.password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" />
      <ErrorBanner message={error} />
      <Button title={t('auth.signIn')} loading={busy} disabled={!identifier || !password} onPress={() => attempt((r) => auth.login(identifier, password, r))} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <Link href="/forgot" style={{ color: theme.primary }}>{t('auth.forgotPassword')}</Link>
        <Link href="/otp-login" style={{ color: theme.primary }}>{t('auth.useOtp')}</Link>
      </View>
      <SocialButtons onToken={(p) => attempt((r) => auth.socialLogin(p, r))} onError={(c) => setError(errorMessage(t, c))} />
      <Link href="/register" style={{ color: theme.primary, textAlign: 'center', marginTop: 8 }}>
        <Text style={{ color: theme.primary }}>{t('auth.noAccount')}</Text>
      </Link>
      <DeviceLimitModal limit={device.limit} onCancel={device.dismiss} onReplace={(id) => attempt(() => device.replace(id))} />
    </Screen>
  );
}

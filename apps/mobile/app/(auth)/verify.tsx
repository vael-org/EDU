import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ApiError } from '../../src/api/client';
import { useAuth } from '../../src/auth/AuthProvider';
import { useDeviceLimit } from '../../src/auth/useDeviceLimit';
import { DeviceLimitModal } from '../../src/components/DeviceLimitModal';
import { Screen } from '../../src/components/Screen';
import { Button, ErrorBanner, Field, Text, useTheme } from '../../src/components/ui';
import { errorMessage, useI18n } from '../../src/i18n';

const RESEND_SECONDS = 60;

/** Enter a 6-digit code: finishes registration (mode=register) or signs in (mode=login). */
export default function VerifyScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const auth = useAuth();
  const device = useDeviceLimit();
  const { mode, identifier, destination } = useLocalSearchParams<{ mode: 'register' | 'login'; identifier: string; destination?: string }>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const verify = async (fn: (replace?: string) => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await device.run(fn);
    } catch (e) {
      setError(errorMessage(t, e instanceof ApiError ? e.code : undefined));
    } finally {
      setBusy(false);
    }
  };
  const submit = () =>
    verify((r) => (mode === 'login' ? auth.loginWithOtp(identifier, code, r) : auth.verifyRegistration(identifier, code, r)));

  const resend = async () => {
    setError(null);
    try {
      await auth.sendOtp(identifier, mode === 'login' ? 'LOGIN' : 'REGISTER');
      setCooldown(RESEND_SECONDS);
    } catch (e) {
      setError(errorMessage(t, e instanceof ApiError ? e.code : undefined));
    }
  };

  return (
    <Screen title={t('auth.otpTitle')}>
      <Text style={{ color: theme.muted }}>{t('auth.otpSentTo', { destination: destination ?? identifier })}</Text>
      <Field
        label={t('auth.otpCode')}
        value={code}
        onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={6}
        style={[theme.type.title, { letterSpacing: 8, textAlign: 'center' }]}
      />
      <ErrorBanner message={error} />
      <Button title={t('auth.verify')} loading={busy} disabled={code.length !== 6} onPress={submit} />
      <Button
        variant="ghost"
        disabled={cooldown > 0}
        title={cooldown > 0 ? t('auth.resendIn', { seconds: cooldown }) : t('auth.resend')}
        onPress={resend}
      />
      <Button variant="ghost" title={t('common.back')} onPress={() => router.back()} />
      <DeviceLimitModal limit={device.limit} onCancel={device.dismiss} onReplace={(id) => verify(() => device.replace(id))} />
    </Screen>
  );
}

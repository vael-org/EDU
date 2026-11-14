import { router } from 'expo-router';
import { useState } from 'react';
import { PasswordSchema } from '@edu/shared';
import { ApiError } from '../../src/api/client';
import { useAuth } from '../../src/auth/AuthProvider';
import { Screen } from '../../src/components/Screen';
import { Button, ErrorBanner, Field } from '../../src/components/ui';
import { errorMessage, useI18n } from '../../src/i18n';

export default function ForgotPasswordScreen() {
  const { t } = useI18n();
  const auth = useAuth();
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(t, e instanceof ApiError ? e.code : undefined));
    } finally {
      setBusy(false);
    }
  };

  const passwordError = password && !PasswordSchema.safeParse(password).success ? PasswordSchema.safeParse(password).error?.issues[0]?.message : undefined;

  return (
    <Screen title={t('auth.resetTitle')}>
      <Field label={t('auth.identifier')} placeholder={t('auth.identifierHint')} value={identifier} onChangeText={setIdentifier} autoCapitalize="none" keyboardType="email-address" editable={step === 'request'} />
      {step === 'request' ? (
        <Button title={t('auth.sendCode')} loading={busy} disabled={!identifier} onPress={() => run(async () => {
          await auth.sendOtp(identifier, 'RESET_PASSWORD');
          setStep('reset');
        })} />
      ) : (
        <>
          <Field label={t('auth.otpCode')} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" textContentType="oneTimeCode" />
          <Field label={t('auth.newPassword')} value={password} onChangeText={setPassword} secureTextEntry textContentType="newPassword" error={passwordError} />
          <Button title={t('common.save')} loading={busy} disabled={code.length !== 6 || !password || !!passwordError} onPress={() => run(async () => {
            await auth.resetPassword(identifier, code, password);
            router.replace('/login');
          })} />
        </>
      )}
      <ErrorBanner message={error} />
      <Button variant="ghost" title={t('common.back')} onPress={() => router.back()} />
    </Screen>
  );
}

import { Link, router } from 'expo-router';
import { useState } from 'react';
import { RegisterSchema } from '@edu/shared';
import { toApiLocale } from '@edu/i18n';
import { ApiError } from '../../src/api/client';
import { useAuth } from '../../src/auth/AuthProvider';
import { Screen } from '../../src/components/Screen';
import { Button, ErrorBanner, Field, useTheme } from '../../src/components/ui';
import { errorMessage, useI18n } from '../../src/i18n';

export default function RegisterScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const auth = useAuth();
  const [form, setForm] = useState({ name: '', identifier: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    // Same Zod schema as the API: instant feedback, no round trip.
    const parsed = RegisterSchema.safeParse({ ...form, locale: toApiLocale(locale) });
    if (!parsed.success) {
      setFieldErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setFieldErrors({});
    setBusy(true);
    setError(null);
    try {
      const sent = await auth.register({ ...form, locale: toApiLocale(locale) });
      router.push({ pathname: '/verify', params: { mode: 'register', identifier: form.identifier, destination: sent.destination } });
    } catch (e) {
      setError(errorMessage(t, e instanceof ApiError ? e.code : undefined));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('auth.signUp')}>
      <Field label={t('auth.name')} value={form.name} onChangeText={set('name')} autoComplete="name" error={fieldErrors.name} />
      <Field label={t('auth.identifier')} placeholder={t('auth.identifierHint')} value={form.identifier} onChangeText={set('identifier')} autoCapitalize="none" keyboardType="email-address" error={fieldErrors.identifier} />
      <Field label={t('auth.password')} value={form.password} onChangeText={set('password')} secureTextEntry autoComplete="new-password" textContentType="newPassword" error={fieldErrors.password} />
      <ErrorBanner message={error} />
      <Button title={t('auth.signUp')} loading={busy} onPress={submit} />
      <Link href="/login" style={{ color: theme.primary, textAlign: 'center' }}>{t('auth.haveAccount')}</Link>
    </Screen>
  );
}

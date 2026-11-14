'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useFormState } from 'react-dom';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/components/i18n-provider';
import { loginAction, type AuthState } from '../actions';
import { DeviceLimitChooser, FormError, Submit } from '../auth-ui';

const DEMO = [
  ['Learner', 'learner1@edu.local'],
  ['Instructor', 'instructor2@edu.local'],
  ['Admin', 'admin@edu.local'],
] as const;

export function LoginForm({ next }: { next: string }) {
  const t = useT();
  const [state, action] = useFormState<AuthState, FormData>(loginAction, {});
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t('auth.signIn')}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t('auth.noAccount').split('?')[0]}? <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-medium text-primary hover:underline">{t('auth.signUp')}</Link></p>
      </div>
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <div className="space-y-2">
          <Label htmlFor="identifier">{t('auth.identifier')}</Label>
          <Input id="identifier" name="identifier" autoComplete="username" required value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder={t('auth.identifierHint')} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">{t('auth.password')}</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <FormError code={state.error} />
        {state.deviceLimit ? <DeviceLimitChooser limit={state.deviceLimit} /> : <Submit className="w-full" size="lg">{t('auth.signIn')}</Submit>}
      </form>
      <div className="rounded-lg border border-dashed p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Demo accounts · Password123</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {DEMO.map(([role, email]) => (
            <button key={email} type="button" onClick={() => { setIdentifier(email); setPassword('Password123'); }}
              className="rounded-full border px-3 py-1 text-xs font-medium hover:border-primary hover:text-primary">
              {role}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

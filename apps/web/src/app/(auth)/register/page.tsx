'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useFormState } from 'react-dom';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/components/i18n-provider';
import { registerAction, type AuthState } from '../actions';
import { FormError, Submit } from '../auth-ui';

export default function RegisterPage() {
  const t = useT();
  const next = useSearchParams().get('next') ?? '';
  const [state, action] = useFormState<AuthState, FormData>(registerAction, {});
  const err = (f: string) => state.fields?.[f] && <p className="text-xs text-destructive">{state.fields[f]}</p>;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t('auth.signUp')}</h1>
        <p className="mt-2 text-sm text-muted-foreground"><Link href="/login" className="font-medium text-primary hover:underline">{t('auth.haveAccount')}</Link></p>
      </div>
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <div className="space-y-2"><Label htmlFor="name">{t('auth.name')}</Label><Input id="name" name="name" autoComplete="name" required />{err('name')}</div>
        <div className="space-y-2"><Label htmlFor="identifier">{t('auth.identifier')}</Label><Input id="identifier" name="identifier" autoComplete="username" required placeholder={t('auth.identifierHint')} />{err('identifier')}</div>
        <div className="space-y-2"><Label htmlFor="password">{t('auth.password')}</Label><Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />{err('password')}</div>
        <FormError code={state.error === 'VALIDATION_FAILED' ? undefined : state.error} />
        <Submit className="w-full" size="lg">{t('auth.signUp')}</Submit>
      </form>
    </div>
  );
}

'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useFormState } from 'react-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/components/i18n-provider';
import { resendAction, verifyAction, type AuthState } from '../actions';
import { DeviceLimitChooser, FormError, Submit } from '../auth-ui';

export default function VerifyPage() {
  const t = useT();
  const params = useSearchParams();
  const identifier = params.get('identifier') ?? '';
  const [state, action] = useFormState<AuthState, FormData>(verifyAction, {});
  const [cooldown, setCooldown] = useState(60);
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t('auth.otpTitle')}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t('auth.otpSentTo', { destination: params.get('destination') ?? identifier })}</p>
        <p className="mt-2 rounded-md bg-secondary px-3 py-2 text-xs text-muted-foreground">Demo: emails arrive in Mailpit (localhost:8025); SMS codes print in the worker log.</p>
      </div>
      <form action={action} className="space-y-4">
        <input type="hidden" name="identifier" value={identifier} />
        <input type="hidden" name="next" value={params.get('next') ?? ''} />
        <div className="space-y-2">
          <Label htmlFor="code">{t('auth.otpCode')}</Label>
          <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required className="h-14 text-center text-2xl tracking-[0.5em]" />
        </div>
        <FormError code={state.error} />
        {state.deviceLimit ? <DeviceLimitChooser limit={state.deviceLimit} /> : <Submit className="w-full" size="lg">{t('auth.verify')}</Submit>}
      </form>
      <Button variant="ghost" className="w-full" disabled={cooldown > 0}
        onClick={async () => {
          const err = await resendAction(identifier);
          if (err) toast.error(t(`errors.${err}`));
          else setCooldown(60);
        }}>
        {cooldown > 0 ? t('auth.resendIn', { seconds: cooldown }) : t('auth.resend')}
      </Button>
    </div>
  );
}

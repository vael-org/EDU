'use client';
import { Loader2 } from 'lucide-react';
import { useFormStatus } from 'react-dom';
import type { DeviceLimitDetails } from '@edu/shared';
import { Button } from '@/components/ui/button';
import { useT } from '@/components/i18n-provider';

export function Submit({ children, ...rest }: React.ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} {...rest}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" />} {children}
    </Button>
  );
}

export function FormError({ code }: { code?: string }) {
  const t = useT();
  if (!code) return null;
  return <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{t(`errors.${code}`)}</p>;
}

/** Shown when the account is signed in on the maximum number of devices. */
export function DeviceLimitChooser({ limit }: { limit: DeviceLimitDetails }) {
  const t = useT();
  return (
    <div role="alert" className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
      <p className="font-semibold">{t('auth.deviceLimitTitle')}</p>
      <p className="text-sm">{t('auth.deviceLimitBody', { max: limit.maxDevices })}</p>
      <ul className="space-y-2">
        {limit.devices.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-2 rounded-md bg-background/70 p-2 text-sm text-foreground">
            <span>{d.name ?? d.platform}<span className="block text-xs text-muted-foreground">{new Date(d.lastSeenAt).toLocaleDateString()}</span></span>
            <Submit name="replaceDeviceId" value={d.id} size="sm" variant="outline">{t('auth.signOutThisDevice')}</Submit>
          </li>
        ))}
      </ul>
    </div>
  );
}

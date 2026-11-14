'use client';
import { Laptop, Smartphone } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import type { DeviceDto, UserDto } from '@edu/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { StatusBadge } from '@/components/status-badge';
import { useT } from '@/components/i18n-provider';
import { ClientApiError, clientApi } from '@/lib/client-api';

export function Devices({ devices }: { devices: DeviceDto[] }) {
  const t = useT();
  const router = useRouter();
  return (
    <ul className="mt-4 divide-y rounded-lg border">
      {devices.map((d) => (
        <li key={d.id} className="flex items-center gap-3 p-4">
          {d.platform === 'WEB' ? <Laptop className="h-5 w-5 text-muted-foreground" /> : <Smartphone className="h-5 w-5 text-muted-foreground" />}
          <div className="flex-1">
            <p className="text-sm font-medium">{d.name ?? d.platform}</p>
            <p className="text-xs text-muted-foreground">{d.current ? t('profile.thisDevice') : new Date(d.lastSeenAt).toLocaleString()}</p>
          </div>
          {!d.current && (
            <Button size="sm" variant="outline" onClick={async () => { await clientApi(`/me/devices/${d.id}`, { method: 'DELETE' }); router.refresh(); }}>
              {t('auth.signOut')}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function TeachForm({ status, role }: { status: UserDto['instructorStatus']; role: UserDto['role'] }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (role !== 'LEARNER') return <p className="mt-2 text-sm text-muted-foreground">✓ {role}</p>;
  if (status === 'PENDING') return <p className="mt-3 text-sm">Your application is <StatusBadge status="PENDING" label="under review" />. We'll notify you once an admin approves it.</p>;
  return (
    <form
      className="mt-4 space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setBusy(true);
        try {
          await clientApi('/me/instructor-application', { method: 'POST', json: { headline: f.get('headline'), bio: f.get('bio'), website: f.get('website') || undefined } });
          toast.success('Application submitted');
          router.refresh();
        } catch (err) {
          toast.error(t(`errors.${err instanceof ClientApiError ? err.code : 'INTERNAL_ERROR'}`));
        } finally {
          setBusy(false);
        }
      }}
    >
      {status === 'REJECTED' && <p className="text-sm text-destructive">Your previous application was not approved. You can apply again.</p>}
      <p className="text-sm text-muted-foreground">{t('home.teachBody')}</p>
      <div className="space-y-2"><Label htmlFor="headline">Headline</Label><Input id="headline" name="headline" required minLength={3} placeholder="e.g. Mathematics teacher, 10 years' experience" /></div>
      <div className="space-y-2"><Label htmlFor="bio">About you</Label><Textarea id="bio" name="bio" required minLength={20} /></div>
      <div className="space-y-2"><Label htmlFor="website">Website ({t('common2.optional')})</Label><Input id="website" name="website" type="url" placeholder="https://" /></div>
      <Button disabled={busy}>{t('home.teachCta')}</Button>
    </form>
  );
}


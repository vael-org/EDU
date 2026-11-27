'use client';
import { Laptop, Smartphone } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { DeviceDto, UserDto } from '@edu/shared';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/status-badge';
import { useT } from '@/components/i18n-provider';
import { clientApi } from '@/lib/client-api';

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

const TEACH_STATUS: Record<string, string> = {
  DRAFT: 'You have a draft application.',
  PENDING: 'Your application is being reviewed. You get a notification when the EDU team decides.',
  CHANGES_REQUESTED: 'The EDU team asked for changes to your application.',
  REJECTED: 'Your previous application was not approved. You can apply again.',
};

/** The application itself lives on /teach; the account page only shows where it stands. */
export function TeachForm({ status, role }: { status: UserDto['instructorStatus']; role: UserDto['role'] }) {
  const t = useT();
  if (role !== 'LEARNER') return <p className="mt-2 text-sm text-muted-foreground">✓ {role}</p>;
  return (
    <div className="mt-3 space-y-3">
      {status && status !== 'APPROVED' && <p className="flex flex-wrap items-center gap-2 text-sm"><StatusBadge status={status} /> {TEACH_STATUS[status]}</p>}
      {!status && <p className="text-sm text-muted-foreground">{t('home.teachBody')}</p>}
      <Button asChild variant={status ? 'outline' : 'default'}><Link href="/teach">{status ? 'Open your application' : t('home.teachCta')}</Link></Button>
    </div>
  );
}


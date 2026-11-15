import type { DeviceDto, MyReportDto } from '@edu/shared';
import { StatusBadge } from '@/components/status-badge';
import { formatDate } from '@/lib/format';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { getT } from '@/lib/i18n';
import { getMe } from '@/lib/me';
import { Devices, TeachForm } from './account-forms';

export const metadata = { title: 'Account' };

export default async function AccountPage() {
  const t = getT();
  const me = await getMe();
  const [devices, reports] = await Promise.all([api<DeviceDto[]>('/me/devices'), api<MyReportDto[]>('/me/reports')]);
  return (
    <div className="container-page max-w-4xl space-y-8 py-10">
      <div className="flex items-center gap-4">
        <Avatar name={me.name} src={me.avatarUrl} className="h-16 w-16 text-lg" />
        <div>
          <h1 className="text-2xl font-bold">{me.name}</h1>
          <p className="text-muted-foreground">{me.email ?? me.phone} <Badge variant="secondary" className="ml-2">{me.role}</Badge></p>
        </div>
      </div>
      <Card className="p-6">
        <h2 className="text-lg font-semibold">{t('profile.devices')}</h2>
        <Devices devices={devices} />
      </Card>
      <Card className="p-6">
        <h2 className="text-lg font-semibold">{t('report.mine')}</h2>
        {reports.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">{t('report.none')}</p> : (
          <ul className="mt-4 divide-y rounded-lg border">
            {reports.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
                <span className="min-w-0 flex-1"><span className="font-medium">{r.summary}</span><span className="block text-xs text-muted-foreground">{t(`report.${r.reason}`)} · {formatDate(r.createdAt)}</span></span>
                <StatusBadge status={r.status === 'RESOLVED' ? 'APPROVED' : r.status === 'OPEN' ? 'PENDING' : 'DRAFT'} label={t(`report.${r.status}`)} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card className="p-6" id="teach">
        <h2 className="text-lg font-semibold">{t('home.teachCta')}</h2>
        <TeachForm status={me.instructorStatus} role={me.role} />
      </Card>
    </div>
  );
}

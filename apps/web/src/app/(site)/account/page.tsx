import type { DeviceDto } from '@edu/shared';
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
  const devices = await api<DeviceDto[]>('/me/devices');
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
      <Card className="p-6" id="teach">
        <h2 className="text-lg font-semibold">{t('home.teachCta')}</h2>
        <TeachForm status={me.instructorStatus} role={me.role} />
      </Card>
    </div>
  );
}

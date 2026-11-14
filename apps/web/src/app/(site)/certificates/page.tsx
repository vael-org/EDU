import { Award } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { getLocale, getT } from '@/lib/i18n';
import { getMe } from '@/lib/me';

export const metadata = { title: 'Certificates' };

export default async function MyCertificatesPage() {
  const t = getT();
  const locale = getLocale();
  await getMe();
  const certs = await api<{ serial: string; courseTitle: string; courseSlug: string; issuedAt: string }[]>('/me/certificates');
  return (
    <div className="container-page max-w-5xl py-10">
      <h1 className="text-3xl font-bold tracking-tight">{t('certificate.mine')}</h1>
      {certs.length === 0 ? (
        <div className="mt-8"><EmptyState icon={Award} title={t('certificate.none')} action={<Button asChild><Link href="/my-learning">{t('nav.myLearning')}</Link></Button>} /></div>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {certs.map((c) => (
            <Link key={c.serial} href={`/certificates/${c.serial}`} className="group flex gap-4 rounded-xl border bg-card p-5 transition-shadow hover:shadow-md">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"><Award className="h-6 w-6" /></span>
              <div className="min-w-0">
                <p className="font-semibold group-hover:text-primary">{c.courseTitle}</p>
                <p className="text-sm text-muted-foreground">{formatDate(c.issuedAt, locale)} · <span className="font-mono">{c.serial}</span></p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

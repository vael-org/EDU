import { BadgeCheck, ShieldAlert } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { CertificateDto } from '@edu/shared';
import { api, ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { getT } from '@/lib/i18n';
import { PrintButton } from '../../orders/[id]/print-button';

async function load(serial: string) {
  try {
    return await api<CertificateDto>(`/certificates/${encodeURIComponent(serial)}`, { token: '' });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
}

export async function generateMetadata({ params }: { params: { serial: string } }): Promise<Metadata> {
  const c = await load(params.serial);
  return { title: `${c.learnerName} — ${c.courseTitle}` };
}

/** Public verification page; the QR code on the certificate points here. */
export default async function CertificatePage({ params }: { params: { serial: string } }) {
  const t = getT();
  const c = await load(params.serial);
  return (
    <div className="container-page max-w-5xl py-10">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-4">
        <p className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${c.valid ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-rose-100 text-rose-800'}`}>
          {c.valid ? <BadgeCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />} {c.valid ? t('certificate.verified') : t('certificate.invalid')}
        </p>
        <PrintButton label={t('certificate.print')} />
      </div>

      <article className="relative aspect-[1.414/1] w-full overflow-hidden rounded-lg bg-white text-zinc-900 shadow-2xl print:shadow-none" style={{ fontFamily: 'Georgia, var(--font-myanmar), serif' }}>
        <div className="absolute inset-3 rounded border-[3px] border-indigo-900/80" />
        <div className="absolute inset-5 rounded border border-amber-600/70" />
        <div className="absolute -left-20 -top-20 h-[26%] w-[18%] min-h-24 min-w-24 rounded-br-full bg-gradient-to-br from-indigo-700 to-violet-600 opacity-90" />
        <div className="absolute -bottom-16 -right-16 h-[22%] w-[15%] min-h-20 min-w-20 rounded-tl-full bg-gradient-to-tr from-amber-500 to-amber-300 opacity-80" />
        <div className="relative flex h-full flex-col items-center justify-center px-[12%] text-center">
          <p className="text-[clamp(10px,1.4vw,14px)] font-semibold uppercase tracking-[0.35em] text-indigo-900">EDU Learning</p>
          <h1 className="mt-[2%] text-[clamp(20px,3.6vw,40px)] font-bold tracking-wide text-indigo-950">{t('certificate.title')}</h1>
          <p className="mt-[3%] text-[clamp(10px,1.3vw,15px)] italic text-zinc-600">{t('certificate.presentedTo')}</p>
          <p className="mt-[1.5%] border-b-2 border-amber-600/60 px-6 pb-1 text-[clamp(22px,4.2vw,48px)] font-bold text-zinc-900">{c.learnerName}</p>
          <p className="mt-[2%] text-[clamp(10px,1.3vw,15px)] italic text-zinc-600">{t('certificate.forCompleting')}</p>
          <p className="mt-[1%] max-w-[80%] text-[clamp(14px,2.2vw,26px)] font-semibold text-indigo-900">{c.courseTitle}</p>
          <div className="mt-[5%] grid w-full grid-cols-3 items-end gap-4 text-[clamp(8px,1.1vw,13px)]">
            <div className="text-left">
              <p className="border-b border-zinc-400 pb-1 font-semibold" style={{ fontFamily: 'cursive' }}>{c.instructorName}</p>
              <p className="mt-1 uppercase tracking-wide text-zinc-500">{t('certificate.instructor')}</p>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-[38%] min-w-[56px]" dangerouslySetInnerHTML={{ __html: c.qrSvg }} role="img" aria-label={`QR: ${c.verifyUrl}`} />
            </div>
            <div className="text-right">
              <p className="font-semibold">{formatDate(c.issuedAt)}</p>
              <p className="mt-1 uppercase tracking-wide text-zinc-500">{t('certificate.issued')}</p>
              <p className="mt-2 font-mono text-zinc-700">{c.serial}</p>
            </div>
          </div>
        </div>
      </article>
      <p className="mt-4 text-center text-sm text-muted-foreground">{t('certificate.verifyAt')} <span className="font-mono">{c.verifyUrl}</span></p>
    </div>
  );
}

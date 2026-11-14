import { notFound } from 'next/navigation';
import type { OrderDto } from '@edu/shared';
import { Logo } from '@/components/logo';
import { StatusBadge } from '@/components/status-badge';
import { api, ApiError } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { getLocale, getT } from '@/lib/i18n';
import { PrintButton } from './print-button';

export const metadata = { title: 'Invoice' };
const PROVIDER: Record<string, string> = { STRIPE: 'Card (Stripe)', KBZPAY: 'KBZPay', BANK_TRANSFER: 'Bank transfer' };

/** downloadInvoice: a print-ready page; "Save as PDF" from the print dialog. */
export default async function InvoicePage({ params }: { params: { id: string } }) {
  const t = getT();
  const locale = getLocale();
  let o: OrderDto;
  try {
    o = await api<OrderDto>(`/me/orders/${params.id}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  return (
    <div className="container-page max-w-3xl py-10">
      <div className="no-print mb-4 flex justify-end"><PrintButton label={t('orders.print')} /></div>
      <article className="rounded-xl border bg-card p-8 shadow-sm print:border-0 print:shadow-none md:p-12">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <Logo />
            <p className="mt-3 text-sm text-muted-foreground">EDU Learning Co., Ltd.<br />No. 1, Kabar Aye Pagoda Road, Yangon</p>
          </div>
          <div className="text-right">
            <h1 className="text-2xl font-bold uppercase tracking-wide">{t('orders.invoice')}</h1>
            <p className="mt-1 font-mono text-sm">{o.invoiceNumber ?? '—'}</p>
            <div className="mt-2"><StatusBadge status={o.status} /></div>
          </div>
        </header>
        <div className="mt-10 grid gap-6 text-sm sm:grid-cols-3">
          <div><p className="text-xs uppercase text-muted-foreground">{t('orders.billedTo')}</p><p className="mt-1 font-medium">{o.buyer.name}</p><p className="text-muted-foreground">{o.buyer.email ?? o.buyer.phone}</p></div>
          <div><p className="text-xs uppercase text-muted-foreground">{t('orders.date')}</p><p className="mt-1 font-medium">{formatDate(o.paidAt ?? o.createdAt, locale)}</p></div>
          <div><p className="text-xs uppercase text-muted-foreground">{t('orders.paidWith')}</p><p className="mt-1 font-medium">{o.payment ? PROVIDER[o.payment.provider] : '—'}</p></div>
        </div>
        <table className="mt-10 w-full text-sm">
          <thead className="border-b text-left text-xs uppercase text-muted-foreground"><tr><th className="pb-3 font-medium">{t('orders.item')}</th><th className="pb-3 text-right font-medium">{t('orders.amount')}</th></tr></thead>
          <tbody>{o.items.map((i) => <tr key={i.courseId} className="border-b"><td className="py-3">{i.title}</td><td className="py-3 text-right tabular-nums">{formatMoney(i.price, o.currency)}</td></tr>)}</tbody>
        </table>
        <dl className="ml-auto mt-6 w-full max-w-xs space-y-2 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">{t('orders.subtotal')}</dt><dd className="tabular-nums">{formatMoney(o.subtotal, o.currency)}</dd></div>
          <div className="flex justify-between border-t pt-2 text-base font-bold"><dt>{t('orders.total')}</dt><dd className="tabular-nums">{formatMoney(o.total, o.currency)}</dd></div>
        </dl>
        <p className="mt-12 text-center text-xs text-muted-foreground">Thank you for learning with EDU.</p>
      </article>
    </div>
  );
}

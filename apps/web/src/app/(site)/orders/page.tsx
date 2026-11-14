import { Receipt } from 'lucide-react';
import Link from 'next/link';
import type { OrderDto } from '@edu/shared';
import { EmptyState } from '@/components/empty-state';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { getLocale, getT } from '@/lib/i18n';

export const metadata = { title: 'Purchase history' };

const PROVIDER: Record<string, string> = { STRIPE: 'Card', KBZPAY: 'KBZPay', BANK_TRANSFER: 'Bank transfer' };

export default async function OrdersPage() {
  const t = getT();
  const locale = getLocale();
  const orders = await api<OrderDto[]>('/me/orders');
  return (
    <div className="container-page max-w-5xl py-10">
      <h1 className="text-3xl font-bold tracking-tight">{t('orders.title')}</h1>
      {orders.length === 0 ? (
        <div className="mt-8"><EmptyState icon={Receipt} title={t('orders.empty')} action={<Button asChild><Link href="/courses">{t('cart.browse')}</Link></Button>} /></div>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-secondary/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr><th className="p-4 font-medium">{t('orders.item')}</th><th className="p-4 font-medium">{t('orders.date')}</th><th className="p-4 font-medium">{t('orders.paidWith')}</th><th className="p-4 font-medium">{t('orders.status')}</th><th className="p-4 text-right font-medium">{t('orders.total')}</th><th className="p-4" /></tr>
            </thead>
            <tbody className="divide-y">
              {orders.map((o) => (
                <tr key={o.id} className="align-top">
                  <td className="p-4">{o.items.map((i) => <Link key={i.courseId} href={`/courses/${i.slug}`} className="block font-medium hover:text-primary">{i.title}</Link>)}</td>
                  <td className="whitespace-nowrap p-4 text-muted-foreground">{formatDate(o.createdAt, locale)}</td>
                  <td className="p-4">{o.payment ? PROVIDER[o.payment.provider] : '—'}</td>
                  <td className="p-4"><StatusBadge status={o.status} /></td>
                  <td className="whitespace-nowrap p-4 text-right font-semibold tabular-nums">{formatMoney(o.total, o.currency)}</td>
                  <td className="p-4 text-right">
                    {o.status === 'PAID' ? <Button asChild size="sm" variant="outline"><Link href={`/orders/${o.id}`}>{t('orders.invoice')}</Link></Button>
                      : o.status === 'PENDING' && o.payment ? <Button asChild size="sm"><Link href={`/checkout/${o.payment.id}`}>{t('checkout.placeOrder')}</Link></Button> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

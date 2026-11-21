import Link from 'next/link';
import type { OrderDto, Paginated } from '@edu/shared';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';

export const metadata = { title: 'Payments · Admin' };
const PROVIDER: Record<string, string> = { IDEAL: 'iDEAL', STRIPE: 'Card' };

export default async function AdminPayments({ searchParams }: { searchParams: { page?: string } }) {
  const page = Math.max(1, Number(searchParams.page) || 1);
  const tx = await api<Paginated<OrderDto>>(`/admin/transactions?page=${page}&pageSize=15`);
  const pages = Math.ceil(tx.total / tx.pageSize);
  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">Transactions</h1>
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/50 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 font-medium">Buyer</th><th className="px-4 py-3 font-medium">Course</th><th className="px-4 py-3 font-medium">Method</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 text-right font-medium">Amount</th></tr></thead>
            <tbody className="divide-y">
              {tx.items.map((o) => (
                <tr key={o.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDate(o.createdAt)}</td>
                  <td className="px-4 py-3">{o.buyer.name}</td>
                  <td className="max-w-xs truncate px-4 py-3">{o.items.map((i) => i.title).join(', ')}</td>
                  <td className="px-4 py-3">{o.payment ? (PROVIDER[o.payment.provider] ?? o.payment.provider) : '—'}</td>
                  <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums">{formatMoney(o.total, o.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        {pages > 1 && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Page {page} of {pages} · {tx.total} orders</span>
            <div className="flex gap-2">
              <Button asChild size="sm" variant="outline" className={page <= 1 ? 'pointer-events-none opacity-50' : ''}><Link href={`/admin/payments?page=${page - 1}`}>Previous</Link></Button>
              <Button asChild size="sm" variant="outline" className={page >= pages ? 'pointer-events-none opacity-50' : ''}><Link href={`/admin/payments?page=${page + 1}`}>Next</Link></Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

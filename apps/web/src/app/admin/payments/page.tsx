import { Banknote } from 'lucide-react';
import Link from 'next/link';
import type { OrderDto, Paginated } from '@edu/shared';
import { EmptyState } from '@/components/empty-state';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { ProofActions } from './proof-actions';

export const metadata = { title: 'Payments · Admin' };
const PROVIDER: Record<string, string> = { STRIPE: 'Card', KBZPAY: 'KBZPay', BANK_TRANSFER: 'Bank transfer' };

interface Proof { id: string; imageUrl: string; transferRef: string | null; bankName: string | null; submittedAt: string; order: OrderDto }

export default async function AdminPayments({ searchParams }: { searchParams: { page?: string } }) {
  const page = Math.max(1, Number(searchParams.page) || 1);
  const [pending, tx] = await Promise.all([api<Proof[]>('/admin/payments/pending'), api<Paginated<OrderDto>>(`/admin/transactions?page=${page}&pageSize=15`)]);
  const pages = Math.ceil(tx.total / tx.pageSize);
  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">Bank transfers to verify</h1>
        {pending.length === 0 ? (
          <EmptyState icon={Banknote} title="All caught up" body="No transfer receipts are waiting for approval." />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {pending.map((p) => (
              <Card key={p.id} className="flex gap-4 p-4">
                <a href={p.imageUrl} target="_blank" rel="noreferrer" className="block w-32 shrink-0 overflow-hidden rounded-md border bg-secondary" aria-label="Open receipt">
                  <img src={p.imageUrl} alt="Transfer receipt" className="h-48 w-full object-cover object-top" />
                </a>
                <div className="min-w-0 flex-1 space-y-2 text-sm">
                  <p className="text-xl font-bold tabular-nums">{formatMoney(p.order.total, p.order.currency)}</p>
                  <p><span className="text-muted-foreground">From</span> {p.order.buyer.name} <span className="text-muted-foreground">({p.order.buyer.email ?? p.order.buyer.phone})</span></p>
                  <p><span className="text-muted-foreground">For</span> {p.order.items.map((i) => i.title).join(', ')}</p>
                  <p><span className="text-muted-foreground">Ref</span> <span className="font-mono">{p.transferRef}</span> · {p.bankName}</p>
                  <p className="text-xs text-muted-foreground">Submitted {formatDate(p.submittedAt)}</p>
                  <ProofActions id={p.id} />
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold tracking-tight">Transactions</h2>
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/50 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 font-medium">Buyer</th><th className="px-4 py-3 font-medium">Course</th><th className="px-4 py-3 font-medium">Method</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 text-right font-medium">Amount</th></tr></thead>
            <tbody className="divide-y">
              {tx.items.map((o) => (
                <tr key={o.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDate(o.createdAt)}</td>
                  <td className="px-4 py-3">{o.buyer.name}</td>
                  <td className="max-w-xs truncate px-4 py-3">{o.items.map((i) => i.title).join(', ')}</td>
                  <td className="px-4 py-3">{o.payment ? PROVIDER[o.payment.provider] : '—'}</td>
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

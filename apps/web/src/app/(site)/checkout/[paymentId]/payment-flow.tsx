'use client';
import { CheckCircle2, CreditCard, Landmark, Loader2, Lock, RefreshCw, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { OrderDto } from '@edu/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useT } from '@/components/i18n-provider';
import { ClientApiError, clientApi } from '@/lib/client-api';
import { formatMoney } from '@/lib/format';

interface Props {
  payment: { id: string; provider: string; status: string; amount: number; currency: string; providerRef: string | null; order: OrderDto };
}

export function PaymentFlow({ payment }: Props) {
  const t = useT();
  const router = useRouter();
  const [order, setOrder] = useState(payment.order);
  const [busy, setBusy] = useState(false);
  const amount = formatMoney(payment.amount, payment.currency);

  const simulate = async (outcome: 'success' | 'fail') => {
    setBusy(true);
    try {
      // Demo: plays the provider's webhook. Real gateways confirm server-to-server.
      await new Promise((r) => setTimeout(r, 900));
      setOrder(await clientApi<OrderDto>(`/payments/${payment.id}/simulate`, { method: 'POST', json: { outcome } }));
      router.refresh();
    } catch (e) {
      toast.error(t(`errors.${e instanceof ClientApiError ? e.code : 'INTERNAL_ERROR'}`));
    } finally {
      setBusy(false);
    }
  };

  if (order.status === 'PAID') {
    return (
      <Result icon={<CheckCircle2 className="h-14 w-14 text-success" />} title={t('checkout.success')} body={t('checkout.successBody')}>
        <Button asChild size="lg"><Link href={order.items.length === 1 ? `/learn/${order.items[0]!.slug}` : '/my-learning'}>{t('checkout.goLearn')}</Link></Button>
        <Button asChild size="lg" variant="outline"><Link href={`/orders/${order.id}`}>{t('checkout.viewInvoice')}</Link></Button>
      </Result>
    );
  }
  if (order.status === 'FAILED') {
    return (
      <Result icon={<XCircle className="h-14 w-14 text-destructive" />} title={t('checkout.failed')} body={t('checkout.failedBody')}>
        <Button asChild size="lg"><Link href="/cart">{t('checkout.tryAgain')}</Link></Button>
      </Result>
    );
  }
  if (order.status === 'CANCELLED') {
    // Replaced by a newer checkout for the same course (e.g. another payment method): nothing to pay here.
    return (
      <Result icon={<RefreshCw aria-hidden className="h-14 w-14 text-muted-foreground" />} title={t('checkout.replaced')} body={t('checkout.replacedBody')}>
        <Button asChild size="lg" variant="outline"><Link href="/orders">{t('nav.orders')}</Link></Button>
      </Result>
    );
  }
  if (payment.provider !== 'IDEAL' && payment.provider !== 'STRIPE') {
    // A payment method from an earlier market (bank transfer, KBZPay): it can no longer be completed here.
    return (
      <Result icon={<XCircle aria-hidden className="h-14 w-14 text-muted-foreground" />} title={t('checkout.unavailable')} body={t('checkout.unavailableBody')}>
        <Button asChild size="lg"><Link href="/cart">{t('checkout.tryAgain')}</Link></Button>
        <Button asChild size="lg" variant="outline"><Link href="/orders">{t('nav.orders')}</Link></Button>
      </Result>
    );
  }
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <Card className="p-6 md:p-8">
        <p className="mb-6 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">{t('checkout.demo')}</p>
        {payment.provider === 'STRIPE' && <CardForm amount={amount} busy={busy} onPay={() => simulate('success')} onDecline={() => simulate('fail')} />}
        {payment.provider === 'IDEAL' && <Ideal amount={amount} busy={busy} onPay={() => simulate('success')} onDecline={() => simulate('fail')} />}
      </Card>
      <OrderSummary order={order} />
    </div>
  );
}

function CardForm({ amount, busy, onPay, onDecline }: { amount: string; busy: boolean; onPay: () => void; onDecline: () => void }) {
  const t = useT();
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onPay(); }}>
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><CreditCard className="h-5 w-5" /> {t('checkout.card')}</h2>
        <span className="flex gap-1 text-[10px] font-bold">
          <span className="rounded bg-[#1a1f71] px-1.5 py-0.5 text-white">VISA</span>
          <span className="rounded bg-[#eb001b] px-1.5 py-0.5 text-white">MC</span>
        </span>
      </div>
      <div className="space-y-2"><Label htmlFor="cc">{t('checkout.cardNumber')}</Label><Input id="cc" inputMode="numeric" autoComplete="cc-number" defaultValue="4242 4242 4242 4242" /></div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2"><Label htmlFor="exp">{t('checkout.expiry')}</Label><Input id="exp" autoComplete="cc-exp" defaultValue="12 / 29" /></div>
        <div className="space-y-2"><Label htmlFor="cvc">{t('checkout.cvc')}</Label><Input id="cvc" inputMode="numeric" autoComplete="cc-csc" defaultValue="123" /></div>
      </div>
      <div className="space-y-2"><Label htmlFor="name">{t('checkout.nameOnCard')}</Label><Input id="name" autoComplete="cc-name" defaultValue="Demo Learner" /></div>
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />} {busy ? t('checkout.processing') : t('checkout.pay', { amount })}
      </Button>
      <button type="button" className="w-full text-center text-xs text-muted-foreground underline" onClick={onDecline} disabled={busy}>{t('checkout.simulateDecline')}</button>
    </form>
  );
}

/** Simulated iDEAL: in production the button redirects to the bank and the provider's webhook confirms. */
function Ideal({ amount, busy, onPay, onDecline }: { amount: string; busy: boolean; onPay: () => void; onDecline: () => void }) {
  const t = useT();
  return (
    <div className="space-y-5">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Landmark className="h-5 w-5" /> {t('checkout.idealTitle')}</h2>
      <p className="text-sm text-muted-foreground">{t('checkout.idealBody')}</p>
      <dl className="flex items-center justify-between rounded-lg bg-secondary/60 p-4 text-sm">
        <dt className="text-muted-foreground">{t('checkout.amount')}</dt>
        <dd className="font-semibold tabular-nums">{amount}</dd>
      </dl>
      <Button size="lg" className="w-full" onClick={onPay} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />} {busy ? t('checkout.processing') : t('checkout.idealPay', { amount })}
      </Button>
      <button type="button" className="w-full text-center text-xs text-muted-foreground underline" onClick={onDecline} disabled={busy}>{t('checkout.simulateDecline')}</button>
    </div>
  );
}

function OrderSummary({ order }: { order: OrderDto }) {
  const t = useT();
  return (
    <Card className="h-fit p-6">
      <h3 className="font-semibold">{t('checkout.summary')}</h3>
      <ul className="mt-4 space-y-3 text-sm">
        {order.items.map((i) => (
          <li key={i.courseId} className="flex justify-between gap-3"><span className="line-clamp-2">{i.title}</span><span className="shrink-0 tabular-nums">{formatMoney(i.price, order.currency)}</span></li>
        ))}
      </ul>
      <div className="mt-4 flex justify-between border-t pt-4 font-semibold"><span>{t('cart.total')}</span><span className="tabular-nums">{formatMoney(order.total, order.currency)}</span></div>
    </Card>
  );
}

function Result({ icon, title, body, children }: { icon: ReactNode; title: string; body: string; children: ReactNode }) {
  return (
    <Card className="mx-auto flex max-w-xl flex-col items-center gap-4 p-10 text-center">
      {icon}
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-muted-foreground">{body}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-3">{children}</div>
    </Card>
  );
}

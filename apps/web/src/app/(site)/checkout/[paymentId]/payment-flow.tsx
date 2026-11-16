'use client';
import { CheckCircle2, Clock, CreditCard, Loader2, Lock, RefreshCw, Upload, XCircle } from 'lucide-react';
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
  payment: { id: string; provider: 'STRIPE' | 'KBZPAY' | 'BANK_TRANSFER'; status: string; amount: number; currency: 'USD' | 'MMK'; providerRef: string | null; order: OrderDto };
  qrSvg: string | null;
}

export function PaymentFlow({ payment, qrSvg }: Props) {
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
  if (order.status === 'AWAITING_APPROVAL') {
    return (
      <Result icon={<Clock className="h-14 w-14 text-warning" />} title={t('checkout.awaiting')} body={t('checkout.awaitingBody')}>
        <Button asChild size="lg" variant="outline"><Link href="/orders">{t('nav.orders')}</Link></Button>
      </Result>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <Card className="p-6 md:p-8">
        <p className="mb-6 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">{t('checkout.demo')}</p>
        {payment.provider === 'STRIPE' && <CardForm amount={amount} busy={busy} onPay={() => simulate('success')} onDecline={() => simulate('fail')} />}
        {payment.provider === 'KBZPAY' && (
          <div className="flex flex-col items-center gap-5 text-center">
            <div className="flex items-center gap-2 text-lg font-semibold"><span className="rounded bg-blue-700 px-2 py-0.5 text-sm font-bold text-white">KBZPay</span> {t('checkout.scanQr')}</div>
            <div className="rounded-2xl border-4 border-blue-700 bg-white p-3 shadow-lg" dangerouslySetInnerHTML={{ __html: qrSvg ?? '' }} style={{ width: 240, height: 240 }} aria-label="KBZPay QR code" role="img" />
            <p className="text-3xl font-bold tabular-nums">{amount}</p>
            <p className="max-w-sm text-sm text-muted-foreground">{t('checkout.scanQrBody')}</p>
            <Button size="lg" onClick={() => simulate('success')} disabled={busy} className="bg-blue-700 hover:bg-blue-800">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} {t('checkout.confirmApp')}
            </Button>
            <button type="button" className="text-xs text-muted-foreground underline" onClick={() => simulate('fail')} disabled={busy}>{t('checkout.simulateDecline')}</button>
          </div>
        )}
        {payment.provider === 'BANK_TRANSFER' && <BankTransfer paymentId={payment.id} amount={amount} reference={order.id.slice(-8).toUpperCase()} onDone={setOrder} />}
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
          <span className="rounded bg-[#0e4c96] px-1.5 py-0.5 text-white">JCB</span>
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
      <p className="text-center text-xs text-muted-foreground">Powered by Stripe (simulated)</p>
    </form>
  );
}

function BankTransfer({ paymentId, amount, reference, onDone }: { paymentId: string; amount: string; reference: string; onDone: (o: OrderDto) => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">{t('checkout.bankTitle')}</h2>
        <dl className="mt-4 grid grid-cols-[140px_1fr] gap-y-2 rounded-lg bg-secondary/60 p-4 text-sm">
          <dt className="text-muted-foreground">{t('checkout.bankLabel')}</dt><dd className="font-medium">KBZ Bank</dd>
          <dt className="text-muted-foreground">{t('checkout.accountName')}</dt><dd className="font-medium">EDU Learning Co., Ltd.</dd>
          <dt className="text-muted-foreground">{t('checkout.accountNo')}</dt><dd className="font-mono font-medium">0123 4567 8901</dd>
          <dt className="text-muted-foreground">{t('checkout.amount')}</dt><dd className="font-semibold tabular-nums">{amount}</dd>
          <dt className="text-muted-foreground">{t('checkout.reference')}</dt><dd className="font-mono font-medium">EDU-{reference}</dd>
        </dl>
      </div>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            onDone(await clientApi<OrderDto>(`/payments/${paymentId}/proof`, { method: 'POST', body: new FormData(e.currentTarget) }));
          } catch (err) {
            toast.error(t(`errors.${err instanceof ClientApiError ? err.code : 'INTERNAL_ERROR'}`));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="file">{t('checkout.uploadReceipt')}</Label>
          <label htmlFor="file" className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-sm text-muted-foreground hover:border-primary/50 hover:bg-accent/30">
            <Upload className="h-6 w-6" /> JPEG · PNG · WebP
            <input id="file" name="file" type="file" accept="image/jpeg,image/png,image/webp" required className="text-xs" />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="transferRef">{t('checkout.transferRef')}</Label><Input id="transferRef" name="transferRef" required minLength={3} placeholder="KBZ-20261115-…" /></div>
          <div className="space-y-2"><Label htmlFor="bankName">{t('checkout.bankName')}</Label><Input id="bankName" name="bankName" placeholder="KBZ / AYA / CB" /></div>
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} {t('checkout.submitReceipt')}</Button>
      </form>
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

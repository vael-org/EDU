'use client';
import { Building2, CreditCard, Loader2, Lock, Smartphone, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { CheckoutResultDto, Currency } from '@edu/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useT } from '@/components/i18n-provider';
import { ClientApiError, clientApi } from '@/lib/client-api';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

type Method = 'STRIPE' | 'KBZPAY' | 'BANK_TRANSFER';

export function CheckoutPanel({ totals, defaultCurrency }: { totals: { usd: number; mmk: number }; defaultCurrency: Currency }) {
  const t = useT();
  const router = useRouter();
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [method, setMethod] = useState<Method>(defaultCurrency === 'MMK' ? 'KBZPAY' : 'STRIPE');
  const [busy, setBusy] = useState(false);
  const total = currency === 'USD' ? totals.usd : totals.mmk;

  const methods: { id: Method; icon: LucideIcon; title: string; hint: string; currencies: Currency[] }[] = [
    { id: 'STRIPE', icon: CreditCard, title: t('checkout.card'), hint: t('checkout.cardHint'), currencies: ['USD', 'MMK'] },
    { id: 'KBZPAY', icon: Smartphone, title: t('checkout.kbzpay'), hint: t('checkout.kbzpayHint'), currencies: ['MMK'] },
    { id: 'BANK_TRANSFER', icon: Building2, title: t('checkout.bank'), hint: t('checkout.bankHint'), currencies: ['MMK', 'USD'] },
  ];

  const pickCurrency = (c: Currency) => {
    setCurrency(c);
    if (!methods.find((m) => m.id === method)!.currencies.includes(c)) setMethod('STRIPE');
  };

  const placeOrder = async () => {
    setBusy(true);
    try {
      const res = await clientApi<CheckoutResultDto>('/checkout', { method: 'POST', json: { currency, provider: method } });
      router.push(`/checkout/${res.paymentId}`);
    } catch (e) {
      toast.error(t(`errors.${e instanceof ClientApiError ? e.code : 'INTERNAL_ERROR'}`));
      setBusy(false);
    }
  };

  return (
    <Card className="h-fit space-y-5 p-6 lg:sticky lg:top-20">
      <div>
        <p className="text-sm text-muted-foreground">{t('cart.total')}</p>
        <p className="text-4xl font-bold tabular-nums">{formatMoney(total, currency)}</p>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t('cart.payIn')}</legend>
        <div className="grid grid-cols-2 gap-2 rounded-lg bg-secondary p-1">
          {(['MMK', 'USD'] as const).map((c) => (
            <button key={c} type="button" onClick={() => pickCurrency(c)} aria-pressed={currency === c}
              className={cn('rounded-md py-2 text-sm font-medium transition-colors', currency === c ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
              {c === 'MMK' ? 'Kyat (Ks)' : 'US Dollar ($)'}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-semibold">{t('checkout.method')}</legend>
        {methods.filter((m) => m.currencies.includes(currency)).map((m) => (
          <MethodOption key={m.id} selected={method === m.id} onSelect={() => setMethod(m.id)} icon={m.icon} title={m.title} hint={m.hint} badge={m.id === 'KBZPAY' ? <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">KBZ</span> : undefined} />
        ))}
      </fieldset>

      <Button size="lg" className="w-full" onClick={placeOrder} disabled={busy || total === 0}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} {t('checkout.placeOrder')}
      </Button>
      <p className="flex items-start gap-2 text-xs text-muted-foreground"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {t('checkout.secure')}</p>
      <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">{t('checkout.demo')}</p>
    </Card>
  );
}

function MethodOption({ selected, onSelect, icon: Icon, title, hint, badge }: { selected: boolean; onSelect: () => void; icon: LucideIcon; title: string; hint: string; badge?: ReactNode }) {
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onSelect}
      className={cn('flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', selected ? 'border-primary bg-accent/60 ring-1 ring-primary' : 'hover:bg-secondary')}>
      <span className={cn('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border', selected && 'border-primary')}>{selected && <span className="h-2 w-2 rounded-full bg-primary" />}</span>
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-sm font-medium">{title} {badge}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </button>
  );
}

export function RemoveButton({ courseId, label, icon }: { courseId: string; label: string; icon: ReactNode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button variant="ghost" size="sm" disabled={busy} className="text-muted-foreground"
      onClick={async () => {
        setBusy(true);
        await clientApi(`/cart/${courseId}`, { method: 'DELETE' }).catch(() => undefined);
        router.refresh();
      }}>
      {icon} {label}
    </Button>
  );
}

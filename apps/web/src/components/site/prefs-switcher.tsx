'use client';
import { Globe } from 'lucide-react';
import { useTransition } from 'react';
import { setCurrencyAction, setLocaleAction } from '@/app/actions';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { useLocale, useT } from '../i18n-provider';
import { Check } from 'lucide-react';

/** Language + currency in one compact menu. */
export function PrefsSwitcher({ currency }: { currency: 'USD' | 'MMK' }) {
  const locale = useLocale();
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-1.5" disabled={pending} aria-label={`${t('common.language')}: ${locale === 'my' ? 'မြန်မာ' : 'English'}, ${currency}`}>
          <Globe className="h-4 w-4" />
          <span className="hidden sm:inline">{locale === 'my' ? 'မြန်မာ' : 'EN'} · {currency === 'MMK' ? 'Ks' : '$'}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-[180px]">
        <DropdownMenuLabel className="text-xs uppercase tracking-wide text-muted-foreground">{t('common.language')}</DropdownMenuLabel>
        {(['en', 'my'] as const).map((l) => (
          <DropdownMenuItem key={l} onSelect={() => start(() => setLocaleAction(l))}>
            <Check className={locale === l ? 'h-4 w-4' : 'h-4 w-4 opacity-0'} />
            {l === 'en' ? 'English' : 'မြန်မာ'}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs uppercase tracking-wide text-muted-foreground">Currency</DropdownMenuLabel>
        {(['USD', 'MMK'] as const).map((c) => (
          <DropdownMenuItem key={c} onSelect={() => start(() => setCurrencyAction(c))}>
            <Check className={currency === c ? 'h-4 w-4' : 'h-4 w-4 opacity-0'} />
            {c === 'USD' ? 'US Dollar ($)' : 'Myanmar Kyat (Ks)'}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

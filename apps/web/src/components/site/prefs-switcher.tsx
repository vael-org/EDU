'use client';
import { Check, Globe } from 'lucide-react';
import { useTransition } from 'react';
import { setLocaleAction } from '@/app/actions';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { useLocale, useT } from '../i18n-provider';

const NAMES = { nl: 'Nederlands', en: 'English' } as const;

/** Language menu. Prices are always in euros. */
export function PrefsSwitcher() {
  const locale = useLocale();
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-1.5" disabled={pending} aria-label={`${t('common.language')}: ${NAMES[locale]}`}>
          <Globe className="h-4 w-4" />
          <span className="hidden sm:inline">{locale.toUpperCase()}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-[180px]">
        <DropdownMenuLabel className="text-xs uppercase tracking-wide text-muted-foreground">{t('common.language')}</DropdownMenuLabel>
        {(['nl', 'en'] as const).map((l) => (
          <DropdownMenuItem key={l} onSelect={() => start(() => setLocaleAction(l))}>
            <Check className={locale === l ? 'h-4 w-4' : 'h-4 w-4 opacity-0'} />
            <span lang={l}>{NAMES[l]}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

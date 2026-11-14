import 'server-only';
import { cookies } from 'next/headers';
import type { Currency } from '@edu/shared';
import { COOKIE } from './config';
import { getLocale } from './i18n';

export function getCurrency(): Currency {
  const c = cookies().get(COOKIE.currency)?.value;
  if (c === 'USD' || c === 'MMK') return c;
  return getLocale() === 'my' ? 'MMK' : 'USD';
}

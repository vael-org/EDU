import 'server-only';
import { cookies } from 'next/headers';
import { messages, translate, type AppLocale } from '@edu/i18n';
import { COOKIE } from './config';

export function getLocale(): AppLocale {
  return cookies().get(COOKIE.locale)?.value === 'my' ? 'my' : 'en';
}

export function getT() {
  const dict = messages[getLocale()];
  return (key: string, vars?: Record<string, string | number>) => translate(dict, key, vars);
}

import 'server-only';
import { cookies } from 'next/headers';
import { messages, translate, type AppLocale } from '@edu/i18n';
import { COOKIE } from './config';

export function getLocale(): AppLocale {
  // Dutch by default; English when chosen.
  return cookies().get(COOKIE.locale)?.value === 'en' ? 'en' : 'nl';
}

export function getT() {
  const dict = messages[getLocale()];
  return (key: string, vars?: Record<string, string | number>) => translate(dict, key, vars);
}

import en from './en.json';
import nl from './nl.json';

export type Messages = typeof en;
export type AppLocale = 'nl' | 'en';

export const messages: Record<AppLocale, Messages> = { nl, en };
export const SUPPORTED_LOCALES: AppLocale[] = ['nl', 'en'];
export const DEFAULT_LOCALE: AppLocale = 'nl';

/** API uses NL/EN, clients use BCP-47 "nl"/"en". A legacy "MY" account setting reads as English. */
export const toApiLocale = (l: AppLocale) => (l === 'en' ? 'EN' : 'NL') as 'EN' | 'NL';
export const fromApiLocale = (l: string): AppLocale => (l === 'NL' ? 'nl' : 'en');

/** Tiny interpolating lookup: t(messages.en, 'auth.otpSentTo', { destination }). */
export function translate(
  dict: Messages,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const value = key.split('.').reduce<unknown>(
    (node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined),
    dict,
  );
  if (typeof value !== 'string') return key;
  return vars ? value.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars[k] ?? '')) : value;
}

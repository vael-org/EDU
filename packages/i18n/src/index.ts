import en from './en.json';
import my from './my.json';

export type Messages = typeof en;
export type AppLocale = 'en' | 'my';

export const messages: Record<AppLocale, Messages> = { en, my };
export const SUPPORTED_LOCALES: AppLocale[] = ['en', 'my'];
export const DEFAULT_LOCALE: AppLocale = 'en';

/** API uses EN/MY, clients use BCP-47 "en"/"my". */
export const toApiLocale = (l: AppLocale) => (l === 'my' ? 'MY' : 'EN') as 'EN' | 'MY';
export const fromApiLocale = (l: string): AppLocale => (l === 'MY' ? 'my' : 'en');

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

import en from './en.json';
import nl from './nl.json';

export { translate } from './translate';

export type Messages = typeof en;
export type AppLocale = 'nl' | 'en';

export const messages: Record<AppLocale, Messages> = { nl, en };
export const SUPPORTED_LOCALES: AppLocale[] = ['nl', 'en'];
export const DEFAULT_LOCALE: AppLocale = 'nl';

/** API uses NL/EN, clients use BCP-47 "nl"/"en". A legacy "MY" account setting reads as English. */
export const toApiLocale = (l: AppLocale) => (l === 'en' ? 'EN' : 'NL') as 'EN' | 'NL';
export const fromApiLocale = (l: string): AppLocale => (l === 'NL' ? 'nl' : 'en');

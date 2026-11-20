import { getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { messages, translate, type AppLocale } from '@edu/i18n';
import { loadLocale, saveLocale } from '../auth/storage';

interface I18nValue {
  locale: AppLocale;
  setLocale: (l: AppLocale) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  ready: boolean;
}

const Ctx = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>('nl');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void (async () => {
      const saved = await loadLocale();
      const device = getLocales()[0]?.languageCode;
      // Dutch by default; English when saved or when the device is set to English.
      setLocaleState(saved === 'nl' || saved === 'en' ? saved : device === 'en' ? 'en' : 'nl');
      setReady(true);
    })();
  }, []);

  const setLocale = useCallback((l: AppLocale) => {
    setLocaleState(l);
    void saveLocale(l);
  }, []);

  const value = useMemo<I18nValue>(
    () => ({ locale, setLocale, ready, t: (key, vars) => translate(messages[locale], key, vars) }),
    [locale, setLocale, ready],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n outside I18nProvider');
  return v;
}

/** Translates an API error code; unknown codes fall back to a generic message. */
export function errorMessage(t: I18nValue['t'], code: string | undefined) {
  const key = `errors.${code ?? 'INTERNAL_ERROR'}`;
  const msg = t(key);
  return msg === key ? t('errors.INTERNAL_ERROR') : msg;
}

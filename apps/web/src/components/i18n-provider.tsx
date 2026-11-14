'use client';
import type { ReactNode } from 'react';
import { createContext, useCallback, useContext } from 'react';
import { messages, translate, type AppLocale } from '@edu/i18n';

const Ctx = createContext<AppLocale>('en');

export function I18nProvider({ locale, children }: { locale: AppLocale; children: ReactNode }) {
  return <Ctx.Provider value={locale}>{children}</Ctx.Provider>;
}

export function useT() {
  const locale = useContext(Ctx);
  return useCallback((key: string, vars?: Record<string, string | number>) => translate(messages[locale], key, vars), [locale]);
}

export const useLocale = () => useContext(Ctx);

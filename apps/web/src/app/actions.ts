'use server';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api } from '@/lib/api';
import { COOKIE } from '@/lib/config';

const YEAR = 60 * 60 * 24 * 365;

export async function setLocaleAction(locale: 'en' | 'my') {
  cookies().set(COOKIE.locale, locale === 'my' ? 'my' : 'en', { path: '/', maxAge: YEAR, sameSite: 'lax' });
  // Keep the account's preferred language (emails, push) in sync when signed in.
  await api('/me', { method: 'PATCH', json: { locale: locale === 'my' ? 'MY' : 'EN' } }).catch(() => undefined);
  revalidatePath('/', 'layout');
}

export async function setCurrencyAction(currency: 'USD' | 'MMK') {
  cookies().set(COOKIE.currency, currency === 'MMK' ? 'MMK' : 'USD', { path: '/', maxAge: YEAR, sameSite: 'lax' });
  revalidatePath('/', 'layout');
}

export async function logoutAction() {
  await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
  cookies().delete(COOKIE.access);
  cookies().delete(COOKIE.refresh);
  redirect('/');
}

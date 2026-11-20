'use server';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api } from '@/lib/api';
import { COOKIE } from '@/lib/config';

const YEAR = 60 * 60 * 24 * 365;

export async function setLocaleAction(locale: 'en' | 'nl') {
  cookies().set(COOKIE.locale, locale === 'en' ? 'en' : 'nl', { path: '/', maxAge: YEAR, sameSite: 'lax' });
  // Keep the account's preferred language (emails, push) in sync when signed in.
  await api('/me', { method: 'PATCH', json: { locale: locale === 'en' ? 'EN' : 'NL' } }).catch(() => undefined);
  revalidatePath('/', 'layout');
}

export async function logoutAction() {
  await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
  cookies().delete(COOKIE.access);
  cookies().delete(COOKIE.refresh);
  redirect('/');
}

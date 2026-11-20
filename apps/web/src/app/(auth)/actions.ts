'use server';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { randomUUID } from 'node:crypto';
import { safeRedirectPath, type AuthResponse, type DeviceLimitDetails, type OtpSentResponse } from '@edu/shared';
import { api, ApiError } from '@/lib/api';
import { COOKIE, cookieBase, tokenCookies } from '@/lib/config';
import { getLocale } from '@/lib/i18n';

export interface AuthState {
  error?: string;
  fields?: Record<string, string>;
  deviceLimit?: DeviceLimitDetails;
}

function deviceInfo() {
  const jar = cookies();
  let key = jar.get(COOKIE.device)?.value;
  if (!key) {
    key = `web-${randomUUID()}`;
    jar.set(COOKIE.device, key, { ...cookieBase, maxAge: 60 * 60 * 24 * 365 * 5 });
  }
  const ua = headers().get('user-agent') ?? '';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : '';
  return { deviceKey: key, platform: 'WEB' as const, name: `${browser}${os ? ` on ${os}` : ''}` };
}

/** Where to go after sign-in: only a page on this site (see safeRedirectPath). */
const safeNext = (next: FormDataEntryValue | null) => safeRedirectPath(next);

function fail(e: unknown): AuthState {
  if (e instanceof ApiError) {
    if (e.code === 'DEVICE_LIMIT_REACHED') return { deviceLimit: e.details as DeviceLimitDetails };
    if (e.code === 'VALIDATION_FAILED') {
      const fields = Object.fromEntries(((e.details as { fields?: { path: string; message: string }[] })?.fields ?? []).map((f) => [f.path, f.message]));
      return { error: e.code, fields };
    }
    return { error: e.code };
  }
  return { error: 'INTERNAL_ERROR' };
}

function signIn(res: AuthResponse, next: string | null) {
  for (const c of tokenCookies(res.tokens)) cookies().set(c);
  const home = res.user.role === 'ADMIN' ? '/admin' : res.user.role === 'INSTRUCTOR' ? '/studio' : '/my-learning';
  redirect(next ?? home);
}

export async function loginAction(_prev: AuthState, form: FormData): Promise<AuthState> {
  let res: AuthResponse;
  try {
    res = await api<AuthResponse>('/auth/login', {
      method: 'POST',
      token: '',
      json: { identifier: form.get('identifier'), password: form.get('password'), device: deviceInfo(), replaceDeviceId: (form.get('replaceDeviceId') as string) || undefined },
    });
  } catch (e) {
    const state = fail(e);
    if (state.error === 'ACCOUNT_NOT_VERIFIED') {
      await api('/auth/otp/send', { method: 'POST', token: '', json: { identifier: form.get('identifier'), purpose: 'REGISTER' } }).catch(() => undefined);
      redirect(`/verify?identifier=${encodeURIComponent(String(form.get('identifier')))}`);
    }
    return state;
  }
  signIn(res, safeNext(form.get('next')));
  return {};
}

export async function registerAction(_prev: AuthState, form: FormData): Promise<AuthState> {
  let sent: OtpSentResponse;
  try {
    sent = await api<OtpSentResponse>('/auth/register', {
      method: 'POST',
      token: '',
      json: { name: form.get('name'), identifier: form.get('identifier'), password: form.get('password'), locale: getLocale() === 'en' ? 'EN' : 'NL' },
    });
  } catch (e) {
    return fail(e);
  }
  const next = safeNext(form.get('next'));
  redirect(`/verify?identifier=${encodeURIComponent(String(form.get('identifier')))}&destination=${encodeURIComponent(sent.destination)}${next ? `&next=${encodeURIComponent(next)}` : ''}`);
}

export async function verifyAction(_prev: AuthState, form: FormData): Promise<AuthState> {
  let res: AuthResponse;
  try {
    res = await api<AuthResponse>('/auth/verify-otp', {
      method: 'POST',
      token: '',
      json: { identifier: form.get('identifier'), code: form.get('code'), device: deviceInfo(), replaceDeviceId: (form.get('replaceDeviceId') as string) || undefined },
    });
  } catch (e) {
    return fail(e);
  }
  signIn(res, safeNext(form.get('next')));
  return {};
}

export async function resendAction(identifier: string): Promise<string | null> {
  try {
    await api('/auth/otp/send', { method: 'POST', token: '', json: { identifier, purpose: 'REGISTER' } });
    return null;
  } catch (e) {
    return e instanceof ApiError ? e.code : 'INTERNAL_ERROR';
  }
}

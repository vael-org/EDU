export const API_URL = process.env.API_URL ?? 'http://localhost:4000/v1';

export const COOKIE = {
  access: 'edu_at',
  refresh: 'edu_rt',
  device: 'edu_did',
  locale: 'edu_locale',
  currency: 'edu_currency',
} as const;

const secure = process.env.NODE_ENV === 'production';
export const cookieBase = { httpOnly: true, sameSite: 'lax' as const, secure, path: '/' };

/** Cookie lifetimes follow the token expiries the API returns. */
export function tokenCookies(t: { accessToken: string; accessTokenExpiresAt: string; refreshToken: string; refreshTokenExpiresAt: string }) {
  return [
    { name: COOKIE.access, value: t.accessToken, ...cookieBase, expires: new Date(new Date(t.accessTokenExpiresAt).getTime() - 30_000) },
    { name: COOKIE.refresh, value: t.refreshToken, ...cookieBase, expires: new Date(t.refreshTokenExpiresAt) },
  ];
}

/** Paths that need a signed-in user (middleware redirects to /login?next=…). */
export const PROTECTED_PREFIXES = ['/my-learning', '/cart', '/checkout', '/orders', '/learn', '/studio', '/admin', '/account', '/messages'];

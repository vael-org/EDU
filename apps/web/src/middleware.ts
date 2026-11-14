import { NextResponse, type NextRequest } from 'next/server';
import type { AuthTokens } from '@edu/shared';
import { API_URL, COOKIE, PROTECTED_PREFIXES, tokenCookies } from './lib/config';

/**
 * 1. Keeps sessions alive: if the short-lived access cookie expired but a refresh cookie
 *    exists, rotate here so pages, server actions and the API proxy all see a valid token.
 * 2. Sends signed-out visitors on protected pages to /login?next=….
 */
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  let access = req.cookies.get(COOKIE.access)?.value;
  const refresh = req.cookies.get(COOKIE.refresh)?.value;
  let rotated: AuthTokens | null = null;
  let refreshFailed = false;

  if (!access && refresh) {
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: refresh }),
      });
      if (res.ok) {
        rotated = (await res.json()) as AuthTokens;
        access = rotated.accessToken;
      } else refreshFailed = true;
    } catch {
      // API unreachable: treat as signed out for this request
    }
  }

  const isProtected = PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!access && isProtected) {
    const url = new URL('/login', req.url);
    url.searchParams.set('next', pathname + search);
    const res = NextResponse.redirect(url);
    if (refreshFailed) res.cookies.delete(COOKIE.refresh);
    return res;
  }
  if (access && (pathname === '/login' || pathname === '/register')) {
    return NextResponse.redirect(new URL('/', req.url));
  }
  if (!rotated) {
    const res = NextResponse.next();
    if (refreshFailed) res.cookies.delete(COOKIE.refresh);
    return res;
  }

  const cookies = tokenCookies(rotated);
  for (const c of cookies) req.cookies.set(c.name, c.value);
  const res = NextResponse.next({ request: { headers: new Headers(req.headers) } });
  for (const c of cookies) res.cookies.set(c);
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|demo/|.*\\.(?:png|jpg|svg|ico|vtt)$).*)'],
};

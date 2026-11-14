import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { API_URL, COOKIE } from '@/lib/config';

/**
 * Same-origin proxy for client components: forwards to the API with the access token
 * from the httpOnly cookie. Mutations must come from this origin (CSRF guard on top of
 * SameSite=Lax cookies).
 */
async function forward(req: NextRequest, { params }: { params: { path: string[] } }) {
  if (req.method !== 'GET') {
    const origin = req.headers.get('origin');
    if (origin && new URL(origin).host !== req.headers.get('host')) {
      return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Cross-origin request blocked' } }, { status: 403 });
    }
  }
  const token = cookies().get(COOKIE.access)?.value;
  const headers = new Headers();
  const contentType = req.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  if (token) headers.set('authorization', `Bearer ${token}`);
  const ua = req.headers.get('user-agent');
  if (ua) headers.set('user-agent', ua);

  const url = `${API_URL}/${params.path.map(encodeURIComponent).join('/')}${req.nextUrl.search}`;
  const res = await fetch(url, {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.arrayBuffer(),
    cache: 'no-store',
  });
  return new NextResponse(res.status === 204 ? null : res.body, {
    status: res.status,
    headers: { 'content-type': res.headers.get('content-type') ?? 'application/json' },
  });
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };

import 'server-only';
import { cookies } from 'next/headers';
import type { ApiErrorBody, ErrorCode } from '@edu/shared';
import { API_URL, COOKIE } from './config';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'NETWORK',
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/**
 * Server-side API client. The access token lives in an httpOnly cookie and never reaches
 * browser JavaScript; middleware.ts refreshes it before it expires.
 */
export async function api<T>(path: string, init: RequestInit & { json?: unknown; token?: string } = {}): Promise<T> {
  const token = init.token ?? cookies().get(COOKIE.access)?.value;
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.json !== undefined) headers.set('Content-Type', 'application/json');

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers,
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'API unreachable');
  }

  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = (body as ApiErrorBody).error;
    throw new ApiError(res.status, e?.code ?? 'INTERNAL_ERROR', e?.message ?? res.statusText, e?.details);
  }
  return body as T;
}

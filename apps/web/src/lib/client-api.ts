'use client';
import type { ApiErrorBody } from '@edu/shared';

export class ClientApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/**
 * Browser-side calls go through the Next.js proxy (/api/v1/*), which attaches the
 * httpOnly access token. Tokens never touch client JavaScript.
 */
export async function clientApi<T>(path: string, init: { method?: string; json?: unknown; body?: FormData } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method: init.method ?? 'GET',
      headers: init.json !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
      credentials: 'same-origin',
    });
  } catch {
    throw new ClientApiError(0, 'NETWORK', 'Network error');
  }
  if (res.status === 204) return undefined as T;
  // An empty body is the API returning null (e.g. a progress report that completed nothing). It must
  // not become `{}`, which is truthy and reads like a result.
  const text = await res.text().catch(() => '');
  if (res.ok && text === '') return null as T;
  let body: unknown = {};
  try {
    body = JSON.parse(text);
  } catch {
    /* non-JSON body: handled as {} below */
  }
  if (!res.ok) {
    const e = (body as ApiErrorBody).error;
    throw new ClientApiError(res.status, e?.code ?? 'INTERNAL_ERROR', e?.message ?? 'Request failed', e?.details);
  }
  return body as T;
}

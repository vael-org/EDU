import type { ApiErrorBody, AuthTokens } from '@edu/shared';
import { API_URL } from '../config';
import { clearTokens, loadTokens, saveTokens } from '../auth/storage';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

type Listener = () => void;
let onSessionExpired: Listener | null = null;
export function setSessionExpiredListener(fn: Listener | null): void {
  onSessionExpired = fn;
}

const TIMEOUT_MS = 20_000; // generous for slow mobile networks

async function rawFetch(path: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(`${API_URL}${path}`, { ...init, signal: controller.signal });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Network request failed');
  } finally {
    clearTimeout(timer);
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = (body as ApiErrorBody).error;
    throw new ApiError(res.status, e?.code ?? 'INTERNAL_ERROR', e?.message ?? 'Request failed', e?.details);
  }
  return body as T;
}

// Single-flight refresh: many parallel 401s trigger one rotation, not many.
let refreshing: Promise<AuthTokens | null> | null = null;

async function refreshTokens(): Promise<AuthTokens | null> {
  refreshing ??= (async () => {
    const current = await loadTokens();
    if (!current) return null;
    // Retry transient network failures: a lost response is safe thanks to the server's reuse grace window.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await rawFetch('/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: current.refreshToken }),
        });
        if (res.status === 401) {
          await clearTokens();
          return null;
        }
        const next = await parse<AuthTokens>(res);
        await saveTokens(next);
        return next;
      } catch (e) {
        if (!(e instanceof ApiError && e.code === 'NETWORK') || attempt === 2) throw e;
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      }
    }
    return null;
  })().finally(() => (refreshing = null));
  return refreshing;
}

export async function api<T>(path: string, init: { method?: string; json?: unknown; body?: FormData; auth?: boolean } = {}): Promise<T> {
  const send = async (token?: string) => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (init.json !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    return rawFetch(path, {
      method: init.method ?? 'GET',
      headers,
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
    });
  };

  if (init.auth === false) return parse<T>(await send());

  let tokens = await loadTokens();
  if (tokens && new Date(tokens.accessTokenExpiresAt).getTime() < Date.now() + 30_000) {
    tokens = await refreshTokens();
  }
  let res = await send(tokens?.accessToken);
  if (res.status === 401 && tokens) {
    tokens = await refreshTokens();
    if (!tokens) {
      onSessionExpired?.();
      return parse<T>(res);
    }
    res = await send(tokens.accessToken);
  }
  return parse<T>(res);
}

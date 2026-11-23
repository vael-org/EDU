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

/**
 * Session epoch: bumped at every sign-in and sign-out (`endSession`). A refresh or a retry that started in an
 * earlier session must not touch the token store or signal expiry: otherwise a refresh still running at
 * sign-out would save the old account's tokens again, and a request sent before sign-out could be retried
 * with the next account's tokens.
 */
let sessionEpoch = 0;
export function endSession(): void {
  sessionEpoch += 1;
  refreshing = null;
}

async function refreshTokens(): Promise<AuthTokens | null> {
  const epoch = sessionEpoch;
  if (refreshing) return refreshing;
  const run: Promise<AuthTokens | null> = (async () => {
    const current = await loadTokens();
    if (!current || epoch !== sessionEpoch) return null;
    // Retry transient network failures: a lost response is safe thanks to the server's reuse grace window.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await rawFetch('/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: current.refreshToken }),
        });
        if (epoch !== sessionEpoch) return null; // signed out meanwhile: leave the store alone
        if (res.status === 401) {
          await clearTokens();
          return null;
        }
        const next = await parse<AuthTokens>(res);
        if (epoch !== sessionEpoch) return null;
        await saveTokens(next);
        return next;
      } catch (e) {
        if (!(e instanceof ApiError && e.code === 'NETWORK') || attempt === 2) throw e;
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      }
    }
    return null;
  })().finally(() => {
    // Only clear our own promise: after a sign-out, the next session may already have its own refresh running.
    if (refreshing === run) refreshing = null;
  });
  refreshing = run;
  return run;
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

  const epoch = sessionEpoch;
  let tokens = await loadTokens();
  if (tokens && expiringSoon(tokens)) {
    tokens = await refreshTokens();
  }
  let res = await send(tokens?.accessToken);
  if (res.status === 401 && tokens) {
    // The session this request belonged to has ended: no refresh, no retry, no expiry signal.
    if (epoch !== sessionEpoch) return parse<T>(res);
    tokens = await refreshTokens();
    if (!tokens) {
      if (epoch === sessionEpoch) onSessionExpired?.();
      return parse<T>(res);
    }
    res = await send(tokens.accessToken);
  }
  return parse<T>(res);
}

const expiringSoon = (t: AuthTokens) => new Date(t.accessTokenExpiresAt).getTime() < Date.now() + 30_000;

/**
 * Ends the device's session on the server, with the token pair read before the app cleared its store.
 * An expired access token is refreshed first (nothing is saved), so an idle app still frees its device slot.
 */
export async function serverLogout(tokens: AuthTokens): Promise<void> {
  let access = tokens.accessToken;
  if (expiringSoon(tokens)) {
    const res = await rawFetch('/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: tokens.refreshToken }),
    });
    access = (await parse<AuthTokens>(res)).accessToken;
  }
  await parse(await rawFetch('/auth/logout', { method: 'POST', headers: { Accept: 'application/json', Authorization: `Bearer ${access}` } }));
}

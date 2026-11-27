// The API client against a fake network (global fetch) and an in-memory token store.
type Tokens = { accessToken: string; refreshToken: string; accessTokenExpiresAt: string };
/** onLoad: runs before a token read (the test's way to sign out while a read is on its way). */
const mockStore: { tokens: Tokens | null; onLoad: ((n: number) => void) | null; loads: number } = { tokens: null, onLoad: null, loads: 0 };
jest.mock('../auth/storage', () => ({
  loadTokens: async () => {
    mockStore.loads += 1;
    mockStore.onLoad?.(mockStore.loads);
    return mockStore.tokens;
  },
  saveTokens: async (t: Tokens) => { mockStore.tokens = t; },
  clearTokens: async () => { mockStore.tokens = null; },
}));
jest.mock('../config', () => ({ API_URL: 'http://api.test/v1' }));

import { ApiError, api, endSession, serverLogout, setSessionExpiredListener } from './client';

const later = () => new Date(Date.now() + 15 * 60_000).toISOString();
const json = (status: number, body: unknown) => ({ status, ok: status >= 200 && status < 300, json: async () => body }) as Response;
const fetchMock = jest.fn<Promise<Response>, [string, RequestInit]>();

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  mockStore.tokens = { accessToken: 'old', refreshToken: 'r1', accessTokenExpiresAt: later() };
  mockStore.onLoad = null;
  mockStore.loads = 0;
  setSessionExpiredListener(null);
});

const bearer = (call: [string, RequestInit]) => (call[1].headers as Record<string, string>).Authorization;

describe('api client', () => {
  it('turns a failed connection into a NETWORK error (status 0)', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    await expect(api('/me')).rejects.toMatchObject({ status: 0, code: 'NETWORK' });
  });

  it('passes the server error code through', async () => {
    fetchMock.mockResolvedValue(json(400, { error: { code: 'PASSWORD_INCORRECT', message: 'wrong' } }));
    const err = await api('/me', { method: 'DELETE' }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 400, code: 'PASSWORD_INCORRECT' });
  });

  it('on a 401 refreshes the tokens once and retries with the new access token', async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, {}))
      .mockResolvedValueOnce(json(200, { accessToken: 'new', refreshToken: 'r2', accessTokenExpiresAt: later() }))
      .mockResolvedValueOnce(json(200, { name: 'Sanne' }));
    await expect(api('/me')).resolves.toEqual({ name: 'Sanne' });
    expect(fetchMock.mock.calls[1]![0]).toBe('http://api.test/v1/auth/refresh');
    expect(bearer(fetchMock.mock.calls[2]!)).toBe('Bearer new');
    expect(mockStore.tokens?.refreshToken).toBe('r2');
  });

  it('when the refresh is refused: clears the tokens, signals session expired, and fails with 401', async () => {
    const expired = jest.fn();
    setSessionExpiredListener(expired);
    fetchMock.mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(401, {}));
    await expect(api('/me')).rejects.toMatchObject({ status: 401 });
    expect(mockStore.tokens).toBeNull();
    expect(expired).toHaveBeenCalledTimes(1);
  });

});

describe('sessions: nothing from an ended session reaches the next one', () => {
  /** A fetch answer the test releases later. */
  function hold() {
    let release!: (r: Response) => void;
    const promise = new Promise<Response>((r) => { release = r; });
    return { promise, release };
  }

  it('a token refresh still running at sign-out does not save the old tokens afterwards', async () => {
    const refresh = hold();
    fetchMock.mockImplementation(async (url) => (url.endsWith('/auth/refresh') ? refresh.promise : json(401, {})));
    const request = api('/me').catch((e) => e);
    await new Promise((r) => setTimeout(r, 0)); // the 401 arrived, the refresh is on its way
    endSession(); // the user signs out
    mockStore.tokens = null;
    refresh.release(json(200, { accessToken: 'stale', refreshToken: 'stale-r', accessTokenExpiresAt: later() }));
    await request;
    expect(mockStore.tokens).toBeNull();
  });

  it("a request sent before sign-out is not retried with the next account's tokens", async () => {
    const expired = jest.fn();
    setSessionExpiredListener(expired);
    const first = hold();
    fetchMock.mockImplementationOnce(() => first.promise); // A's request, slow
    const request = api('/me', { method: 'PATCH', json: { locale: 'EN' } }).catch((e) => e);
    await new Promise((r) => setTimeout(r, 0));
    endSession(); // A signs out, B signs in
    mockStore.tokens = { accessToken: 'b', refreshToken: 'rb', accessTokenExpiresAt: later() };
    first.release(json(401, {})); // the server already ended A's session
    const err = await request;
    expect(err).toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1); // no refresh, no replay
    expect(mockStore.tokens).toEqual({ accessToken: 'b', refreshToken: 'rb', accessTokenExpiresAt: expect.any(String) });
    expect(expired).not.toHaveBeenCalled(); // B is not signed out
  });

  const accountB = () => ({ accessToken: 'b', refreshToken: 'rb', accessTokenExpiresAt: later() });
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it('a refresh refused after sign-out neither signs the next account out nor clears its tokens', async () => {
    const expired = jest.fn();
    setSessionExpiredListener(expired);
    const refresh = hold();
    fetchMock.mockImplementation(async (url) => (url.endsWith('/auth/refresh') ? refresh.promise : json(401, {})));
    const request = api('/me').catch((e) => e);
    await tick(); // A's 401 arrived, A's refresh is on its way
    endSession(); // A signs out, B signs in
    mockStore.tokens = accountB();
    refresh.release(json(401, {})); // the server refuses A's old refresh token
    await request;
    expect(expired).not.toHaveBeenCalled();
    expect(mockStore.tokens).toMatchObject({ refreshToken: 'rb' });
  });

  it("a sign-out while the refresh reads the store does not refresh with the next account's token", async () => {
    mockStore.onLoad = (n) => {
      if (n !== 2) return; // 1: the request's own read; 2: the refresh's read
      endSession();
      mockStore.tokens = accountB();
    };
    fetchMock.mockResolvedValue(json(401, {}));
    await api('/me').catch((e) => e);
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(0);
    expect(mockStore.tokens).toMatchObject({ refreshToken: 'rb' });
  });

  it('a sign-out while the refresh answer is being read does not save the old tokens', async () => {
    fetchMock.mockImplementation(async (url) => {
      if (!url.endsWith('/auth/refresh')) return json(401, {});
      return {
        status: 200,
        ok: true,
        json: async () => {
          endSession(); // the user signs out while the answer is read
          mockStore.tokens = accountB();
          return { accessToken: 'stale', refreshToken: 'stale-r', accessTokenExpiresAt: later() };
        },
      } as Response;
    });
    await api('/me').catch((e) => e);
    expect(mockStore.tokens).toMatchObject({ refreshToken: 'rb' });
  });

  it("an old session's refresh finishing late does not break the next session's shared refresh", async () => {
    const refreshA = hold();
    const refreshB = hold();
    const sent: string[] = [];
    fetchMock.mockImplementation(async (url, init) => {
      if (url.endsWith('/auth/refresh')) {
        const token = (JSON.parse(init.body as string) as { refreshToken: string }).refreshToken;
        sent.push(token);
        return token === 'r1' ? refreshA.promise : refreshB.promise;
      }
      return bearer([url, init]) === 'Bearer b2' ? json(200, { ok: true }) : json(401, {});
    });
    const a = api('/a').catch((e) => e);
    await tick(); // A's refresh is on its way
    endSession(); // A signs out, B signs in
    mockStore.tokens = accountB();
    const b1 = api('/b1');
    await tick(); // B's refresh is on its way
    refreshA.release(json(200, { accessToken: 'stale', refreshToken: 'stale-r', accessTokenExpiresAt: later() }));
    await a;
    const b2 = api('/b2'); // another 401 in B while B's refresh still runs: must join it
    await tick();
    refreshB.release(json(200, { accessToken: 'b2', refreshToken: 'rb2', accessTokenExpiresAt: later() }));
    await expect(Promise.all([b1, b2])).resolves.toEqual([{ ok: true }, { ok: true }]);
    expect(sent).toEqual(['r1', 'rb']); // one refresh per session, not a second rotation of B's token
  });
});

describe('server logout', () => {
  it('uses the access token read at sign-out when it is still valid', async () => {
    fetchMock.mockResolvedValueOnce(json(204, {}));
    await serverLogout({ accessToken: 'kept', refreshToken: 'r1', accessTokenExpiresAt: later(), refreshTokenExpiresAt: later() });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe('http://api.test/v1/auth/logout');
    expect(bearer(fetchMock.mock.calls[0]!)).toBe('Bearer kept');
  });

  it('refreshes first when the access token has expired, without saving anything, then logs out', async () => {
    mockStore.tokens = null; // already cleared on the phone
    fetchMock
      .mockResolvedValueOnce(json(200, { accessToken: 'fresh', refreshToken: 'r2', accessTokenExpiresAt: later() }))
      .mockResolvedValueOnce(json(204, {}));
    await serverLogout({ accessToken: 'old', refreshToken: 'r1', accessTokenExpiresAt: new Date(Date.now() - 1000).toISOString(), refreshTokenExpiresAt: later() });
    expect(fetchMock.mock.calls[0]![0]).toBe('http://api.test/v1/auth/refresh');
    expect(fetchMock.mock.calls[1]![0]).toBe('http://api.test/v1/auth/logout');
    expect(bearer(fetchMock.mock.calls[1]!)).toBe('Bearer fresh');
    expect(mockStore.tokens).toBeNull();
  });
});

describe('api client (more)', () => {

  it('several 401s at the same time share one refresh', async () => {
    fetchMock.mockImplementation(async (url, init) => {
      if (url.endsWith('/auth/refresh')) {
        await new Promise((r) => setTimeout(r, 5));
        return json(200, { accessToken: 'new', refreshToken: 'r2', accessTokenExpiresAt: later() });
      }
      return (init.headers as Record<string, string>).Authorization === 'Bearer new' ? json(200, { ok: true }) : json(401, {});
    });
    await Promise.all([api('/a'), api('/b'), api('/c')]);
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
  });
});

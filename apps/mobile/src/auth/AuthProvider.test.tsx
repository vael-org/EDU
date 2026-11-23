import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import type { UserDto } from '@edu/shared';
import { AuthProvider, useAuth } from './AuthProvider';

const user = { id: 'u1', name: 'Sanne de Vries', email: 'sanne@voorbeeld.nl', phone: null, role: 'LEARNER', hasPassword: true };
const store: { tokens: unknown; user: unknown } = { tokens: null, user: null };

jest.mock('./storage', () => ({
  loadTokens: async () => store.tokens,
  saveTokens: async (t: unknown) => { store.tokens = t; },
  clearTokens: async () => { store.tokens = null; },
  loadUser: async () => store.user,
  saveUser: async (u: unknown) => { store.user = u; },
  clearUser: async () => { store.user = null; },
}));
jest.mock('./device', () => ({ deviceInfo: async () => ({ deviceKey: 'k', platform: 'ANDROID', name: 'Test' }) }));
const mockApi = jest.fn();
const mockEndSession = jest.fn();
const mockServerLogout = jest.fn(async (_t: unknown) => {});
let mockExpired: (() => void) | null = null;
jest.mock('../api/client', () => ({
  api: (...a: unknown[]) => mockApi(...a),
  endSession: () => mockEndSession(),
  serverLogout: (t: unknown) => mockServerLogout(t),
  setSessionExpiredListener: (fn: (() => void) | null) => { mockExpired = fn; },
}));

const networkError = Object.assign(new Error('Network request failed'), { status: 0, code: 'NETWORK' });
const serverError = Object.assign(new Error('Internal'), { status: 500, code: 'INTERNAL_ERROR' });

/** A promise the test resolves or rejects later: an API call still on its way. */
function pending<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function Probe() {
  const { status, user: u, loadError, refresh, login, logout, setUser } = useAuth();
  return (
    <>
      <Text testID="status">{status}</Text>
      <Text testID="user">{u ? u.name : 'none'}</Text>
      <Text testID="error">{loadError ?? 'none'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="refresh" onPress={() => void refresh()} />
      <Pressable accessibilityRole="button" accessibilityLabel="login" onPress={() => void login('sanne@voorbeeld.nl', 'x')} />
      <Pressable accessibilityRole="button" accessibilityLabel="logout" onPress={() => void logout()} />
      <Pressable accessibilityRole="button" accessibilityLabel="late-update" onPress={() => setUser({ ...user, name: 'Late update' } as unknown as UserDto)} />
    </>
  );
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const signedInWithTokens = () => { store.tokens = { accessToken: 'a', refreshToken: 'r' }; };

beforeEach(() => {
  store.tokens = null;
  store.user = null;
  mockApi.mockReset();
  mockEndSession.mockClear();
  mockServerLogout.mockReset().mockImplementation(async () => {});
  mockExpired = null;
});

describe('starting the app offline', () => {
  it('uses the profile saved at sign-in when the server cannot be reached', async () => {
    signedInWithTokens();
    store.user = user;
    mockApi.mockRejectedValue(networkError);
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedIn'));
    expect(screen.getByTestId('user')).toHaveTextContent('Sanne de Vries');
    expect(screen.getByTestId('error')).toHaveTextContent('offline');
  });

  it('without a saved profile, stays signed in with no user, and refresh() loads it once online', async () => {
    signedInWithTokens();
    mockApi.mockRejectedValueOnce(networkError);
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedIn'));
    expect(screen.getByTestId('user')).toHaveTextContent('none');
    mockApi.mockResolvedValueOnce(user);
    await press('refresh');
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('Sanne de Vries'));
    expect(screen.getByTestId('error')).toHaveTextContent('none');
  });

  it('tells a server error apart from no connection', async () => {
    signedInWithTokens();
    mockApi.mockRejectedValue(serverError);
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('error')).toHaveTextContent('server'));
  });

  it('removes a leftover saved profile when there are no tokens at start', async () => {
    store.user = user;
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedOut'));
    expect(store.user).toBeNull();
  });
});

describe('the saved profile', () => {
  it('is saved at sign-in', async () => {
    mockApi.mockResolvedValueOnce({ user, tokens: { accessToken: 'a', refreshToken: 'r' } });
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedOut'));
    await press('login');
    await waitFor(() => expect(store.user).toEqual(user));
  });

  it('is removed when the server says the session is no longer valid', async () => {
    signedInWithTokens();
    store.user = user;
    mockApi.mockRejectedValue(Object.assign(new Error('Unauthorized'), { status: 401 }));
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedOut'));
    expect(store.user).toBeNull();
  });

  it('is removed at sign-out', async () => {
    signedInWithTokens();
    mockApi.mockResolvedValueOnce(user);
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(store.user).toEqual(user));
    await press('logout');
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedOut'));
    expect(store.user).toBeNull();
  });

  it('is removed when the session expires mid-use', async () => {
    signedInWithTokens();
    mockApi.mockResolvedValueOnce(user);
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(store.user).toEqual(user));
    mockExpired?.();
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedOut'));
    expect(store.user).toBeNull();
  });
});

describe('a late answer never crosses into the next account', () => {
  it("account A's late profile update does not land in account B's session", async () => {
    const bea = { ...user, id: 'u2', name: 'Bea Jansen', email: 'bea@voorbeeld.nl' };
    signedInWithTokens();
    mockApi.mockResolvedValueOnce(user); // A's /me at start
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(store.user).toEqual(user));
    await press('logout'); // A signs out
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedOut'));
    mockApi.mockResolvedValueOnce({ user: bea, tokens: { accessToken: 'b', refreshToken: 'rb' } }); // B signs in
    await press('login');
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('Bea Jansen'));
    await press('late-update'); // A's language PATCH answers now, with A's profile
    expect(screen.getByTestId('user')).toHaveTextContent('Bea Jansen');
    expect(store.user).toEqual(bea);
  });
});

describe('signing out is immediate', () => {
  it('does not wait for the server: a logout that never answers still signs out at once', async () => {
    signedInWithTokens();
    mockApi.mockResolvedValueOnce(user);
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(store.user).toEqual(user));
    mockServerLogout.mockImplementation(() => new Promise(() => {})); // the server logout hangs forever
    await press('logout');
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedOut'));
    expect(store.user).toBeNull();
    expect(store.tokens).toBeNull();
    expect(mockServerLogout).toHaveBeenCalledWith({ accessToken: 'a', refreshToken: 'r' }); // the pair read before clearing
  });

  it('ends the token session at sign-out and starts a new one at sign-in', async () => {
    mockApi.mockResolvedValueOnce({ user, tokens: { accessToken: 'a', refreshToken: 'r' } });
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedOut'));
    mockEndSession.mockClear();
    await press('login');
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedIn'));
    expect(mockEndSession).toHaveBeenCalledTimes(1);
    await press('logout');
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedOut'));
    expect(mockEndSession).toHaveBeenCalledTimes(2);
  });
});

describe('signing out wins over answers still on their way', () => {
  it('a /me answer that arrives after sign-out does not sign back in or save the profile', async () => {
    signedInWithTokens();
    store.user = user;
    const me = pending<typeof user>();
    mockApi.mockImplementation((path: string) => (path === '/me' ? me.promise : Promise.resolve(undefined)));
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('Sanne de Vries')); // saved profile shown
    await press('logout');
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedOut'));
    await act(async () => { me.resolve(user); await new Promise((r) => setTimeout(r, 10)); }); // the old request finally answers
    expect(screen.getByTestId('status')).toHaveTextContent('signedOut');
    expect(screen.getByTestId('user')).toHaveTextContent('none');
    expect(store.user).toBeNull();
  });

  it('a /me failure that arrives after sign-out does not switch back to signed in', async () => {
    signedInWithTokens();
    const me = pending<typeof user>();
    mockApi.mockImplementation((path: string) => (path === '/me' ? me.promise : Promise.resolve(undefined)));
    await render(<AuthProvider><Probe /></AuthProvider>);
    await press('logout');
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedOut'));
    await act(async () => { me.reject(networkError); await new Promise((r) => setTimeout(r, 10)); });
    expect(screen.getByTestId('status')).toHaveTextContent('signedOut');
  });

  it('a profile update that arrives after sign-out is not saved', async () => {
    signedInWithTokens();
    mockApi.mockResolvedValueOnce(user);
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(store.user).toEqual(user));
    await press('logout');
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedOut'));
    await press('late-update'); // e.g. the language PATCH answering late
    expect(store.user).toBeNull();
    expect(screen.getByTestId('user')).toHaveTextContent('none');
  });
});

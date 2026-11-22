import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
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
jest.mock('../api/client', () => ({ api: (...a: unknown[]) => mockApi(...a), setSessionExpiredListener: jest.fn() }));

const networkError = Object.assign(new Error('Network request failed'), { status: 0, code: 'NETWORK' });

function Probe() {
  const { status, user: u, refresh, login } = useAuth();
  return (
    <>
      <Text testID="status">{status}</Text>
      <Text testID="user">{u ? u.name : 'none'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="refresh" onPress={() => void refresh()} />
      <Pressable accessibilityRole="button" accessibilityLabel="login" onPress={() => void login('sanne@voorbeeld.nl', 'x')} />
    </>
  );
}

beforeEach(() => { store.tokens = null; store.user = null; mockApi.mockReset(); });

describe('starting the app offline', () => {
  it('uses the profile saved at sign-in when the server cannot be reached', async () => {
    store.tokens = { accessToken: 'a', refreshToken: 'r' };
    store.user = user;
    mockApi.mockRejectedValue(networkError);
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedIn'));
    expect(screen.getByTestId('user')).toHaveTextContent('Sanne de Vries');
  });

  it('without a saved profile, stays signed in with no user, and refresh() loads it once online', async () => {
    store.tokens = { accessToken: 'a', refreshToken: 'r' };
    mockApi.mockRejectedValueOnce(networkError);
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedIn'));
    expect(screen.getByTestId('user')).toHaveTextContent('none');
    mockApi.mockResolvedValueOnce(user);
    await fireEvent.press(screen.getByRole('button', { name: 'refresh' }));
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('Sanne de Vries'));
  });
});

describe('the saved profile', () => {
  it('is saved at sign-in', async () => {
    mockApi.mockResolvedValueOnce({ user, tokens: { accessToken: 'a', refreshToken: 'r' } });
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedOut'));
    await fireEvent.press(screen.getByRole('button', { name: 'login' }));
    await waitFor(() => expect(store.user).toEqual(user));
  });

  it('is removed when the server says the session is no longer valid', async () => {
    store.tokens = { accessToken: 'a', refreshToken: 'r' };
    store.user = user;
    mockApi.mockRejectedValue(Object.assign(new Error('Unauthorized'), { status: 401 }));
    await render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('signedOut'));
    expect(store.user).toBeNull();
  });
});

import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

// The first render loads the whole router: 2.7–3.8 s alone, and over Jest's 5 s default when all suites
// run in parallel (seen once in the full suite, 2026-11-22). Router tests get 20 s.
jest.setTimeout(20_000);

// The real app folder, with the outside world replaced: auth state, stored settings, fonts, version check.
const sanne = { id: 'u1', name: 'Sanne de Vries', email: 'sanne@voorbeeld.nl', phone: null, role: 'LEARNER', hasPassword: true };
const mockAuth = {
  status: 'signedIn' as 'signedIn' | 'signedOut',
  user: sanne as typeof sanne | null,
  loadError: null as 'offline' | 'server' | null,
  refresh: jest.fn(async () => {}),
  logout: jest.fn(async () => {}),
};
jest.mock('../auth/AuthProvider', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({ ...mockAuth, setUser: jest.fn() }),
}));
const mockSaveLocale = jest.fn(async (_l: string) => {});
jest.mock('../auth/storage', () => ({ loadLocale: async () => 'nl', saveLocale: (l: string) => mockSaveLocale(l), loadTokens: async () => null }));
jest.mock('../theme/fonts', () => ({ useAppFonts: () => true }));
jest.mock('../components/ForcedUpdateGate', () => ({ ForcedUpdateGate: ({ children }: { children: React.ReactNode }) => children }));
const mockApi = jest.fn(async (..._args: unknown[]): Promise<unknown> => []);
jest.mock('../api/client', () => {
  class ApiError extends Error {
    mockStatus: number;
    code: string;
    constructor(s: number, c: string, m: string) { super(m); this.mockStatus = s; this.code = c; }
  }
  return { ApiError, api: (...a: unknown[]) => mockApi(...a), setSessionExpiredListener: jest.fn() };
});

describe('Profiel: language', () => {
  beforeEach(() => { mockAuth.status = 'signedIn'; mockAuth.user = sanne; mockAuth.loadError = null; mockSaveLocale.mockClear(); });
  afterEach(() => { mockApi.mockReset().mockImplementation(async () => []); });

  it('switching to English changes the app, is saved on the phone and sent to the account', async () => {
    await renderRouter('app', { initialUrl: '/profiel' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Taal, Nederlands' }));
    await fireEvent.press(await screen.findByRole('radio', { name: 'English' }));
    expect(await screen.findByRole('tab', { name: 'Profile' })).toBeTruthy();
    expect(mockSaveLocale).toHaveBeenCalledWith('en');
    expect(mockApi).toHaveBeenCalledWith('/me', { method: 'PATCH', json: { locale: expect.any(String) } });
  });
});

describe('Account verwijderen', () => {
  beforeEach(() => { mockAuth.status = 'signedIn'; mockAuth.user = sanne; mockAuth.loadError = null; mockAuth.logout.mockClear(); });
  afterEach(() => { mockApi.mockReset().mockImplementation(async () => []); });

  it('needs the password when the account has one, sends it, then signs out', async () => {
    mockApi.mockResolvedValue(undefined);
    await renderRouter('app', { initialUrl: '/delete-account' });
    const button = await screen.findByRole('button', { name: 'Account verwijderen' });
    expect(button).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Wachtwoord'), 'geheim123');
    expect(screen.getByRole('button', { name: 'Account verwijderen' })).toBeEnabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Account verwijderen' }));
    expect(mockApi).toHaveBeenCalledWith('/me', { method: 'DELETE', json: { confirm: 'DELETE', password: 'geheim123' } });
    expect(mockAuth.logout).toHaveBeenCalledTimes(1);
  });

  it('shows the reason when the server refuses, and stays signed in', async () => {
    const { ApiError } = jest.requireMock<{ ApiError: new (s: number, c: string, m: string) => Error }>('../api/client');
    mockApi.mockRejectedValue(new ApiError(400, 'PASSWORD_INCORRECT', 'wrong'));
    await renderRouter('app', { initialUrl: '/delete-account' });
    await fireEvent.changeText(await screen.findByLabelText('Wachtwoord'), 'fout');
    await fireEvent.press(screen.getByRole('button', { name: 'Account verwijderen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Je huidige wachtwoord klopt niet.');
    expect(mockAuth.logout).not.toHaveBeenCalled();
  });
});

describe('Apparaten', () => {
  beforeEach(() => { mockAuth.status = 'signedIn'; mockAuth.user = sanne; mockAuth.loadError = null; });
  afterEach(() => { mockApi.mockReset().mockImplementation(async () => []); jest.restoreAllMocks(); });

  it('says so when signing out another device fails', async () => {
    const { Alert } = jest.requireActual<typeof import('react-native')>('react-native');
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _msg, buttons) => buttons?.[1]?.onPress?.());
    mockApi.mockImplementation(async (path: unknown, init?: unknown) => {
      if (path === '/me/devices' && !init) return [
        { id: 'd1', name: 'Samsung Galaxy', platform: 'ANDROID', current: true, lastSeenAt: '2026-11-22T10:00:00Z' },
        { id: 'd2', name: 'Chrome op Windows', platform: 'WEB', current: false, lastSeenAt: '2026-11-19T21:14:00Z' },
      ];
      throw Object.assign(new Error('fail'), { status: 500, code: 'INTERNAL_ERROR' });
    });
    await renderRouter('app', { initialUrl: '/apparaten' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Uitloggen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Uitloggen van dit apparaat is niet gelukt. Probeer het opnieuw.');
  });
});

describe('signed in without a profile', () => {
  beforeEach(() => {
    mockAuth.status = 'signedIn';
    mockAuth.user = null;
    mockAuth.loadError = 'offline';
    mockAuth.refresh.mockReset().mockImplementation(async () => {});
    mockAuth.logout.mockClear();
  });

  it('no connection: shows "Geen verbinding" with a retry instead of a blank screen', async () => {
    await renderRouter('app', { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: 'Geen verbinding' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    expect(mockAuth.refresh).toHaveBeenCalledTimes(1);
  });

  it('a server error is not called "no connection"', async () => {
    mockAuth.loadError = 'server';
    await renderRouter('app', { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: 'Er ging iets mis' })).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Geen verbinding' })).toBeNull();
  });

  it('always offers a way out: sign out', async () => {
    mockAuth.loadError = 'server';
    await renderRouter('app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Uitloggen' }));
    expect(mockAuth.logout).toHaveBeenCalledTimes(1);
  });

  it('a second tap on retry while the first is running does not retry twice', async () => {
    let finish!: () => void;
    mockAuth.refresh.mockImplementation(() => new Promise<void>((r) => { finish = r; }));
    await renderRouter('app', { initialUrl: '/' });
    const retry = await screen.findByRole('button', { name: 'Opnieuw proberen' });
    await fireEvent.press(retry);
    await fireEvent.press(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    expect(mockAuth.refresh).toHaveBeenCalledTimes(1);
    finish();
  });
});

describe('signed-in navigation', () => {
  beforeEach(() => { mockAuth.status = 'signedIn'; mockAuth.user = sanne; mockAuth.loadError = null; });

  it('shows the four tabs, Leren selected first', async () => {
    await renderRouter('app', { initialUrl: '/' });
    for (const name of ['Leren', 'Ontdekken', 'Berichten', 'Profiel']) {
      expect(await screen.findByRole('tab', { name })).toBeTruthy();
    }
    expect(screen.getByRole('tab', { name: 'Leren' })).toBeSelected();
  });

  it('opens Profiel from its tab', async () => {
    await renderRouter('app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByRole('tab', { name: 'Profiel' }));
    expect(await screen.findByRole('header', { name: 'Profiel' })).toBeTruthy();
    expect(screen.getByText('Sanne de Vries')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Profiel' })).toBeSelected();
  });
});

describe('signed-out start', () => {
  beforeEach(() => { mockAuth.status = 'signedOut'; });

  it('opens on the welcome screen, without tabs', async () => {
    await renderRouter('app', { initialUrl: '/' });
    expect(await screen.findByRole('button', { name: 'Inloggen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Account aanmaken' })).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
  });
});

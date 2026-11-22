import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

// The first render loads the whole router: 2.7–3.8 s alone, and over Jest's 5 s default when all suites
// run in parallel (seen once in the full suite, 2026-11-22). Router tests get 20 s.
jest.setTimeout(20_000);

// The real app folder, with the outside world replaced: auth state, stored settings, fonts, version check.
const sanne = { id: 'u1', name: 'Sanne de Vries', email: 'sanne@voorbeeld.nl', phone: null, role: 'LEARNER', hasPassword: true };
const mockAuth = { status: 'signedIn' as 'signedIn' | 'signedOut', user: sanne as typeof sanne | null, refresh: jest.fn(async () => {}) };
jest.mock('../auth/AuthProvider', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({ ...mockAuth, logout: jest.fn(), setUser: jest.fn() }),
}));
jest.mock('../auth/storage', () => ({ loadLocale: async () => 'nl', saveLocale: async () => {}, loadTokens: async () => null }));
jest.mock('../theme/fonts', () => ({ useAppFonts: () => true }));
jest.mock('../components/ForcedUpdateGate', () => ({ ForcedUpdateGate: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('../api/client', () => ({ api: jest.fn(async () => []), setSessionExpiredListener: jest.fn() }));

describe('signed in, offline start with no saved profile (O22)', () => {
  beforeEach(() => { mockAuth.status = 'signedIn'; mockAuth.user = null; mockAuth.refresh.mockClear(); });

  it('shows "Geen verbinding" with a retry instead of a blank screen', async () => {
    await renderRouter('app', { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: 'Geen verbinding' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    expect(mockAuth.refresh).toHaveBeenCalledTimes(1);
  });
});

describe('signed-in navigation', () => {
  beforeEach(() => { mockAuth.status = 'signedIn'; mockAuth.user = sanne; });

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

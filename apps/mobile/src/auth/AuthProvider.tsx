import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AuthResponse, OtpSentResponse, PublicOtpPurpose, RegisterInput, UserDto } from '@edu/shared';
import { api, endSession, serverLogout, setSessionExpiredListener } from '../api/client';
import { deviceInfo } from './device';
import { clearTokens, clearUser, loadTokens, loadUser, saveTokens, saveUser } from './storage';

type Status = 'loading' | 'signedOut' | 'signedIn';
/** Why the profile couldn't be loaded: no connection, or the server answered with an error. */
type LoadError = 'offline' | 'server' | null;

interface AuthValue {
  status: Status;
  /** null while signed in means the profile couldn't be loaded yet (offline start with nothing saved). */
  user: UserDto | null;
  /** Load the profile from the server again (the retry on the "no connection" screen). */
  refresh: () => Promise<void>;
  /** Set when the last profile load failed: 'offline' (no connection) or 'server' (an error answer). */
  loadError: LoadError;
  login: (identifier: string, password: string, replaceDeviceId?: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<OtpSentResponse>;
  verifyRegistration: (identifier: string, code: string, replaceDeviceId?: string) => Promise<void>;
  sendOtp: (identifier: string, purpose: PublicOtpPurpose) => Promise<void>;
  loginWithOtp: (identifier: string, code: string, replaceDeviceId?: string) => Promise<void>;
  socialLogin: (p: { provider: 'GOOGLE' | 'APPLE'; idToken: string; nonce?: string; name?: string }, replaceDeviceId?: string) => Promise<void>;
  resetPassword: (identifier: string, code: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (u: UserDto) => void;
}

const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUserState] = useState<UserDto | null>(null);
  const [loadError, setLoadError] = useState<LoadError>(null);

  // Session generation: every sign-out starts a new one. An answer that belongs to an older generation
  // (a /me or PATCH still on its way when the user signed out) is dropped, so it can't sign back in
  // or save the profile again.
  const generation = useRef(0);
  const signedIn = useRef(false);
  // Whose session this is. A profile for another account (a late answer from a previous session) is ignored.
  const sessionUserId = useRef<string | null>(null);

  // Every profile we get from the server is also kept for an offline start (only for this session's account).
  const setUser = useCallback((u: UserDto) => {
    if (!signedIn.current) return;
    if (sessionUserId.current && u.id !== sessionUserId.current) return;
    sessionUserId.current = u.id;
    setUserState(u);
    void saveUser(u).catch(() => undefined);
  }, []);

  const signedOut = useCallback(async () => {
    endSession(); // refreshes and retries from this session can no longer touch the token store
    generation.current += 1;
    signedIn.current = false;
    sessionUserId.current = null;
    setUserState(null);
    setLoadError(null);
    setStatus('signedOut');
    await clearTokens();
    await clearUser().catch(() => undefined);
  }, []);

  /** Load /me. No connection: keep the saved profile (or none), stay signed in; 401/403: sign out. */
  const loadProfile = useCallback(async () => {
    const mine = generation.current;
    try {
      const me = await api<UserDto>('/me');
      if (mine !== generation.current) return;
      setLoadError(null);
      setUser(me);
      setStatus('signedIn');
    } catch (e) {
      if (mine !== generation.current) return;
      const { status: code, code: errorCode } = e as { status?: number; code?: string };
      if (code === 401 || code === 403) return signedOut();
      setLoadError(code === 0 || errorCode === 'NETWORK' ? 'offline' : 'server');
      setStatus('signedIn'); // keep whatever profile we have (possibly none)
    }
  }, [setUser, signedOut]);

  // Restore the session on launch: show the saved profile at once, then refresh it from the server.
  useEffect(() => {
    setSessionExpiredListener(() => void signedOut());
    void (async () => {
      if (!(await loadTokens())) {
        await clearUser().catch(() => undefined); // a profile left behind without a session
        return setStatus('signedOut');
      }
      signedIn.current = true;
      const saved = await loadUser().catch(() => null);
      if (saved) {
        sessionUserId.current = saved.id;
        setUserState(saved);
      }
      await loadProfile();
    })();
    return () => setSessionExpiredListener(null);
  }, [signedOut, loadProfile]);

  const accept = useCallback(async (res: AuthResponse) => {
    endSession(); // a new session: nothing from an earlier one may overwrite these tokens
    await saveTokens(res.tokens);
    generation.current += 1;
    signedIn.current = true;
    sessionUserId.current = res.user.id;
    setLoadError(null);
    setUser(res.user);
    setStatus('signedIn');
  }, [setUser]);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      user,
      setUser,
      refresh: loadProfile,
      loadError,
      login: async (identifier, password, replaceDeviceId) =>
        accept(await api<AuthResponse>('/auth/login', { method: 'POST', auth: false, json: { identifier, password, device: await deviceInfo(), replaceDeviceId } })),
      register: (input) => api<OtpSentResponse>('/auth/register', { method: 'POST', auth: false, json: input }),
      verifyRegistration: async (identifier, code, replaceDeviceId) =>
        accept(await api<AuthResponse>('/auth/verify-otp', { method: 'POST', auth: false, json: { identifier, code, device: await deviceInfo(), replaceDeviceId } })),
      sendOtp: async (identifier, purpose) => {
        await api('/auth/otp/send', { method: 'POST', auth: false, json: { identifier, purpose } });
      },
      loginWithOtp: async (identifier, code, replaceDeviceId) =>
        accept(await api<AuthResponse>('/auth/login/otp', { method: 'POST', auth: false, json: { identifier, code, device: await deviceInfo(), replaceDeviceId } })),
      socialLogin: async (p, replaceDeviceId) =>
        accept(await api<AuthResponse>('/auth/social', { method: 'POST', auth: false, json: { ...p, device: await deviceInfo(), replaceDeviceId } })),
      resetPassword: async (identifier, code, newPassword) => {
        await api('/auth/password/reset', { method: 'POST', auth: false, json: { identifier, code, newPassword } });
      },
      // Sign out on the phone at once; end the session on the server afterwards, best effort, with the
      // token pair read first. A hanging network must not keep the user signed in.
      logout: async () => {
        const tokens = await loadTokens().catch(() => null);
        await signedOut();
        if (tokens) void serverLogout(tokens).catch(() => undefined);
      },
    }),
    [status, user, loadError, setUser, loadProfile, accept, signedOut],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { AuthResponse, OtpSentResponse, PublicOtpPurpose, RegisterInput, UserDto } from '@edu/shared';
import { api, setSessionExpiredListener } from '../api/client';
import { deviceInfo } from './device';
import { clearTokens, clearUser, loadTokens, loadUser, saveTokens, saveUser } from './storage';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthValue {
  status: Status;
  /** null while signed in means the profile couldn't be loaded yet (offline start with nothing saved). */
  user: UserDto | null;
  /** Load the profile from the server again (the retry on the "no connection" screen). */
  refresh: () => Promise<void>;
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

  // Every profile we get from the server is also kept for an offline start.
  const setUser = useCallback((u: UserDto) => {
    setUserState(u);
    void saveUser(u).catch(() => undefined);
  }, []);

  const signedOut = useCallback(async () => {
    await clearTokens();
    await clearUser().catch(() => undefined);
    setUserState(null);
    setStatus('signedOut');
  }, []);

  /** Load /me. Offline: keep the saved profile (or none) and stay signed in; 401/403: sign out. */
  const loadProfile = useCallback(async () => {
    try {
      setUser(await api<UserDto>('/me'));
      setStatus('signedIn');
    } catch (e) {
      const code = (e as { status?: number }).status;
      if (code === 401 || code === 403) return signedOut();
      setStatus('signedIn'); // offline: keep whatever profile we have (possibly none)
    }
  }, [setUser, signedOut]);

  // Restore the session on launch: show the saved profile at once, then refresh it from the server.
  useEffect(() => {
    setSessionExpiredListener(() => void signedOut());
    void (async () => {
      if (!(await loadTokens())) return setStatus('signedOut');
      const saved = await loadUser().catch(() => null);
      if (saved) setUserState(saved);
      await loadProfile();
    })();
    return () => setSessionExpiredListener(null);
  }, [signedOut, loadProfile]);

  const accept = useCallback(async (res: AuthResponse) => {
    await saveTokens(res.tokens);
    setUser(res.user);
    setStatus('signedIn');
  }, [setUser]);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      user,
      setUser,
      refresh: loadProfile,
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
      logout: async () => {
        await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
        await signedOut();
      },
    }),
    [status, user, setUser, loadProfile, accept, signedOut],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}

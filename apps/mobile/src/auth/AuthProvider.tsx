import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { AuthResponse, OtpSentResponse, PublicOtpPurpose, RegisterInput, UserDto } from '@edu/shared';
import { api, setSessionExpiredListener } from '../api/client';
import { deviceInfo } from './device';
import { clearTokens, loadTokens, saveTokens } from './storage';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthValue {
  status: Status;
  user: UserDto | null;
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
  const [user, setUser] = useState<UserDto | null>(null);

  const signedOut = useCallback(async () => {
    await clearTokens();
    setUser(null);
    setStatus('signedOut');
  }, []);

  // Restore the session on launch. Offline? Stay signed in with what we have.
  useEffect(() => {
    setSessionExpiredListener(() => void signedOut());
    void (async () => {
      if (!(await loadTokens())) return setStatus('signedOut');
      try {
        setUser(await api<UserDto>('/me'));
        setStatus('signedIn');
      } catch (e) {
        const status = (e as { status?: number }).status;
        if (status === 401 || status === 403) await signedOut();
        else setStatus('signedIn');
      }
    })();
    return () => setSessionExpiredListener(null);
  }, [signedOut]);

  const accept = useCallback(async (res: AuthResponse) => {
    await saveTokens(res.tokens);
    setUser(res.user);
    setStatus('signedIn');
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      user,
      setUser,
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
    [status, user, accept, signedOut],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}

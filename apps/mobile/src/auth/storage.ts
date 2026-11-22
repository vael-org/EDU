import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import type { AuthTokens, UserDto } from '@edu/shared';

// Keychain / Keystore — tokens and the user's own profile are never written to plain AsyncStorage.
const KEYS = { tokens: 'edu.tokens', deviceKey: 'edu.deviceKey', locale: 'edu.locale', user: 'edu.user' } as const;

export async function loadTokens(): Promise<AuthTokens | null> {
  const raw = await SecureStore.getItemAsync(KEYS.tokens);
  return raw ? (JSON.parse(raw) as AuthTokens) : null;
}
export const saveTokens = (t: AuthTokens) => SecureStore.setItemAsync(KEYS.tokens, JSON.stringify(t));
export const clearTokens = () => SecureStore.deleteItemAsync(KEYS.tokens);

/** The signed-in user's own profile, kept so the app can open offline. Removed at sign-out. */
export async function loadUser(): Promise<UserDto | null> {
  const raw = await SecureStore.getItemAsync(KEYS.user);
  try {
    return raw ? (JSON.parse(raw) as UserDto) : null;
  } catch {
    return null;
  }
}
export const saveUser = (u: UserDto) => SecureStore.setItemAsync(KEYS.user, JSON.stringify(u));
export const clearUser = () => SecureStore.deleteItemAsync(KEYS.user);

/** One stable ID per install; identifies this phone for the 2-device limit. */
export async function getDeviceKey(): Promise<string> {
  let key = await SecureStore.getItemAsync(KEYS.deviceKey);
  if (!key) {
    key = Crypto.randomUUID();
    await SecureStore.setItemAsync(KEYS.deviceKey, key);
  }
  return key;
}

export const loadLocale = () => SecureStore.getItemAsync(KEYS.locale);
export const saveLocale = (l: string) => SecureStore.setItemAsync(KEYS.locale, l);

import type { InstructorStatus, Locale, Platform, Role } from './enums';

export interface AuthTokens {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

export interface UserDto {
  id: string;
  name: string;
  email: string | null;
  emailVerified: boolean;
  phone: string | null;
  phoneVerified: boolean;
  avatarUrl: string | null;
  locale: Locale;
  role: Role;
  hasPassword: boolean;
  instructorStatus: InstructorStatus | null;
  createdAt: string;
}

export interface AuthResponse {
  user: UserDto;
  tokens: AuthTokens;
}

export interface OtpSentResponse {
  channel: 'EMAIL' | 'SMS';
  destination: string; // masked
  expiresInSec: number;
  resendAfterSec: number;
}

export interface DeviceDto {
  id: string;
  platform: Platform;
  name: string | null;
  appVersion: string | null;
  lastSeenAt: string;
  createdAt: string;
  current: boolean;
}

/** `details` of a DEVICE_LIMIT_REACHED error. Retry login with `replaceDeviceId`. */
export interface DeviceLimitDetails {
  maxDevices: number;
  devices: Omit<DeviceDto, 'current'>[];
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface AppVersionCheck {
  updateRequired: boolean;
  updateAvailable: boolean;
  latestVersion: string;
  storeUrl: string;
}

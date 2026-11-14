import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import type { UserDto } from '@edu/shared';
import { api, ApiError } from './api';
import { COOKIE } from './config';

/** Signed-in user or null; one API call per request. */
export const getViewer = cache(async (): Promise<UserDto | null> => {
  if (!cookies().get(COOKIE.access)) return null;
  try {
    return await api<UserDto>('/me');
  } catch (e) {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return null;
    throw e;
  }
});

export async function getMe(): Promise<UserDto> {
  const me = await getViewer();
  if (!me) redirect('/login');
  return me;
}

export async function requireRole(...roles: UserDto['role'][]): Promise<UserDto> {
  const me = await getMe();
  if (!roles.includes(me.role)) redirect('/');
  return me;
}

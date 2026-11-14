import { useCallback, useRef, useState } from 'react';
import type { DeviceLimitDetails } from '@edu/shared';
import { ApiError } from '../api/client';

/**
 * Wraps a sign-in call. If the server answers DEVICE_LIMIT_REACHED, keeps the call
 * and lets the user pick a device to sign out, then retries with replaceDeviceId.
 */
export function useDeviceLimit() {
  const [limit, setLimit] = useState<DeviceLimitDetails | null>(null);
  const pending = useRef<((replaceDeviceId: string) => Promise<void>) | null>(null);

  const run = useCallback(async (fn: (replaceDeviceId?: string) => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'DEVICE_LIMIT_REACHED') {
        pending.current = (id) => fn(id);
        setLimit(e.details as DeviceLimitDetails);
        return;
      }
      throw e;
    }
  }, []);

  const replace = useCallback(async (deviceId: string) => {
    const fn = pending.current;
    setLimit(null);
    pending.current = null;
    if (fn) await fn(deviceId);
  }, []);

  const dismiss = useCallback(() => {
    setLimit(null);
    pending.current = null;
  }, []);

  return { limit, run, replace, dismiss };
}

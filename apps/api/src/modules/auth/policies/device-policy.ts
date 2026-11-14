export interface ActiveDevice {
  id: string;
  deviceKey: string;
}

export type DeviceAdmission =
  | { kind: 'existing'; deviceId: string } // same install signing in again
  | { kind: 'new' } // free slot
  | { kind: 'replace'; revokeDeviceId: string } // user chose a device to sign out
  | { kind: 'limit' }; // refuse and let the user choose

/**
 * Decides whether a login from `deviceKey` may proceed under the max-devices rule.
 * Policy (agreed for Phase 1): never evict silently; the client must name a device to replace.
 */
export function decideDeviceAdmission(
  active: ActiveDevice[],
  deviceKey: string,
  maxDevices: number,
  replaceDeviceId?: string,
): DeviceAdmission {
  const same = active.find((d) => d.deviceKey === deviceKey);
  if (same) return { kind: 'existing', deviceId: same.id };
  if (active.length < maxDevices) return { kind: 'new' };
  if (replaceDeviceId && active.some((d) => d.id === replaceDeviceId)) {
    return { kind: 'replace', revokeDeviceId: replaceDeviceId };
  }
  return { kind: 'limit' };
}

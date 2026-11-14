import { decideDeviceAdmission } from './device-policy';

describe('decideDeviceAdmission (max 2)', () => {
  const a = { id: 'd1', deviceKey: 'key-a' };
  const b = { id: 'd2', deviceKey: 'key-b' };

  it('admits a new device when a slot is free', () => {
    expect(decideDeviceAdmission([], 'key-x', 2)).toEqual({ kind: 'new' });
    expect(decideDeviceAdmission([a], 'key-x', 2)).toEqual({ kind: 'new' });
  });

  it('recognises an already-active device even when full', () => {
    expect(decideDeviceAdmission([a, b], 'key-b', 2)).toEqual({ kind: 'existing', deviceId: 'd2' });
  });

  it('refuses a third device', () => {
    expect(decideDeviceAdmission([a, b], 'key-x', 2)).toEqual({ kind: 'limit' });
  });

  it('replaces only a device the user actually owns', () => {
    expect(decideDeviceAdmission([a, b], 'key-x', 2, 'd1')).toEqual({ kind: 'replace', revokeDeviceId: 'd1' });
    expect(decideDeviceAdmission([a, b], 'key-x', 2, 'someone-elses')).toEqual({ kind: 'limit' });
  });

  it('ignores replaceDeviceId when a slot is free', () => {
    expect(decideDeviceAdmission([a], 'key-x', 2, 'd1')).toEqual({ kind: 'new' });
  });
});

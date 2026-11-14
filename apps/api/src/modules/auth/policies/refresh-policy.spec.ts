import { decideRefresh } from './refresh-policy';

describe('decideRefresh', () => {
  const now = new Date('2026-11-15T12:00:00Z');
  const base = { expiresAt: new Date('2026-12-01'), rotatedAt: null, revokedAt: null, deviceRevokedAt: null };

  it('accepts a fresh token', () => expect(decideRefresh(base, now, 30)).toBe('ok'));
  it('rejects unknown tokens', () => expect(decideRefresh(null, now, 30)).toBe('invalid'));
  it('rejects expired tokens', () =>
    expect(decideRefresh({ ...base, expiresAt: new Date('2026-11-15T11:59:59Z') }, now, 30)).toBe('invalid'));
  it('rejects revoked sessions and revoked devices', () => {
    expect(decideRefresh({ ...base, revokedAt: now }, now, 30)).toBe('invalid');
    expect(decideRefresh({ ...base, deviceRevokedAt: now }, now, 30)).toBe('invalid');
  });
  it('tolerates a retry inside the grace window', () =>
    expect(decideRefresh({ ...base, rotatedAt: new Date(now.getTime() - 10_000) }, now, 30)).toBe('reuse_grace'));
  it('flags reuse after the grace window as an attack', () =>
    expect(decideRefresh({ ...base, rotatedAt: new Date(now.getTime() - 31_000) }, now, 30)).toBe('reuse_attack'));
});

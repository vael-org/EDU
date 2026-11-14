export interface RefreshSessionState {
  expiresAt: Date;
  rotatedAt: Date | null;
  revokedAt: Date | null;
  deviceRevokedAt: Date | null;
}

export type RefreshDecision = 'ok' | 'invalid' | 'reuse_grace' | 'reuse_attack';

/**
 * Refresh-token rotation with reuse detection.
 * - A token can be exchanged once.
 * - Re-sending an already-rotated token within `graceSec` is assumed to be a client retry
 *   (response lost on a slow network) and gets a fresh token.
 * - Later reuse means the token leaked: the whole login (family) is revoked.
 */
export function decideRefresh(s: RefreshSessionState | null, now: Date, graceSec: number): RefreshDecision {
  if (!s || s.revokedAt || s.deviceRevokedAt || s.expiresAt <= now) return 'invalid';
  if (s.rotatedAt) {
    return now.getTime() - s.rotatedAt.getTime() <= graceSec * 1000 ? 'reuse_grace' : 'reuse_attack';
  }
  return 'ok';
}

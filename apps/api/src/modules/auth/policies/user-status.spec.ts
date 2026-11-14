import { ErrorCode } from '@edu/shared';
import { AppException } from '../../../common/app-exception';
import { assertUserCanAuthenticate } from './user-status';

const codeOf = (fn: () => void) => {
  try {
    fn();
    return null;
  } catch (e) {
    return (e as AppException).code;
  }
};

describe('assertUserCanAuthenticate', () => {
  const now = new Date('2026-11-15T00:00:00Z');

  it('allows active users', () => {
    expect(codeOf(() => assertUserCanAuthenticate({ status: 'ACTIVE', suspendedUntil: null }, now))).toBeNull();
  });

  it('blocks a running suspension and reports when it ends', () => {
    const until = new Date('2026-11-20T00:00:00Z');
    try {
      assertUserCanAuthenticate({ status: 'SUSPENDED', suspendedUntil: until }, now);
      fail('expected throw');
    } catch (e) {
      expect((e as AppException).code).toBe(ErrorCode.ACCOUNT_SUSPENDED);
      expect((e as AppException).details).toEqual({ until: until.toISOString() });
    }
  });

  it('treats an elapsed suspension as active', () => {
    const until = new Date('2026-11-14T00:00:00Z');
    expect(codeOf(() => assertUserCanAuthenticate({ status: 'SUSPENDED', suspendedUntil: until }, now))).toBeNull();
  });

  it('treats a suspension without end date as indefinite', () => {
    expect(codeOf(() => assertUserCanAuthenticate({ status: 'SUSPENDED', suspendedUntil: null }, now))).toBe(
      ErrorCode.ACCOUNT_SUSPENDED,
    );
  });

  it('blocks banned and deleted users', () => {
    expect(codeOf(() => assertUserCanAuthenticate({ status: 'BANNED', suspendedUntil: null }, now))).toBe(ErrorCode.ACCOUNT_BANNED);
    expect(codeOf(() => assertUserCanAuthenticate({ status: 'DELETED', suspendedUntil: null }, now))).toBe(ErrorCode.UNAUTHENTICATED);
  });
});

import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCode } from '@edu/shared';
import { Public, Roles } from '../../../common/decorators/auth';
import { AppException } from '../../../common/app-exception';
import { RolesGuard } from './roles.guard';

class Ctrl {
  @Public() open() {}
  @Roles('ADMIN') adminOnly() {}
  forgotten() {}
}

const ctxFor = (handler: keyof Ctrl, user?: { role: string }) =>
  ({
    getHandler: () => Ctrl.prototype[handler],
    getClass: () => Ctrl,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  }) as unknown as ExecutionContext;

const codeOf = (fn: () => unknown) => {
  try {
    fn();
    return null;
  } catch (e) {
    return (e as AppException).code;
  }
};

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('lets anyone through public routes', () => {
    expect(guard.canActivate(ctxFor('open'))).toBe(true);
  });

  it('allows a matching role', () => {
    expect(guard.canActivate(ctxFor('adminOnly', { role: 'ADMIN' }))).toBe(true);
  });

  it('forbids other roles', () => {
    expect(codeOf(() => guard.canActivate(ctxFor('adminOnly', { role: 'LEARNER' })))).toBe(ErrorCode.FORBIDDEN);
    expect(codeOf(() => guard.canActivate(ctxFor('adminOnly', { role: 'INSTRUCTOR' })))).toBe(ErrorCode.FORBIDDEN);
  });

  it('requires authentication on role-protected routes', () => {
    expect(codeOf(() => guard.canActivate(ctxFor('adminOnly')))).toBe(ErrorCode.UNAUTHENTICATED);
  });

  it('denies routes with no access decorator (fail-closed)', () => {
    expect(codeOf(() => guard.canActivate(ctxFor('forgotten', { role: 'ADMIN' })))).toBe(ErrorCode.FORBIDDEN);
  });
});

import { RequestMethod } from '@nestjs/common';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { IS_PUBLIC_KEY, ROLES_KEY } from '../src/common/decorators/auth';
import { createTestApp, TestContext } from './helpers';

/** Every route must declare @Public() or @Roles(); prints the access matrix on failure. */
describe('RBAC coverage', () => {
  let ctx: TestContext;
  beforeAll(async () => (ctx = await createTestApp()));
  afterAll(async () => ctx.close());

  it('has an explicit access rule on every endpoint', () => {
    const discovery = ctx.app.get(DiscoveryService, { strict: false }) ?? new DiscoveryService(ctx.app.get('ModulesContainer' as never));
    const reflector = ctx.app.get(Reflector);
    const scanner = new MetadataScanner();
    const missing: string[] = [];
    let routes = 0;

    for (const wrapper of discovery.getControllers()) {
      const instance = wrapper.instance as object | undefined;
      if (!instance) continue;
      const proto = Object.getPrototypeOf(instance);
      for (const name of scanner.getAllMethodNames(proto)) {
        const handler = proto[name];
        if (Reflect.getMetadata(METHOD_METADATA, handler) === undefined) continue;
        routes++;
        const targets = [handler, instance.constructor];
        const isPublic = reflector.getAllAndOverride(IS_PUBLIC_KEY, targets);
        const roles = reflector.getAllAndOverride(ROLES_KEY, targets);
        if (!isPublic && !roles) {
          const method = RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler)];
          missing.push(`${method} ${Reflect.getMetadata(PATH_METADATA, instance.constructor)}/${Reflect.getMetadata(PATH_METADATA, handler)}`);
        }
      }
    }
    expect(routes).toBeGreaterThan(20);
    expect(missing).toEqual([]);
  });
});

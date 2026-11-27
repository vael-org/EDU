import 'reflect-metadata';
import { AdminSupportController, SupportController } from './support/support.controller';
import { InstructorsPublicController, MyApplicationController } from './applications/applications.controller';

/**
 * The e2e app skips throttling (app.module.ts), so these limits are pinned here: a change to one of them
 * has to change this test too.
 */
const limit = (handler: object) => Reflect.getMetadata('THROTTLER:LIMITdefault', handler) as number | undefined;
const ttl = (handler: object) => Reflect.getMetadata('THROTTLER:TTLdefault', handler) as number | undefined;

describe('rate limits on the lecturer routes', () => {
  it.each([
    ['support message (lecturer)', SupportController.prototype.reply, 30],
    ['support message (team)', AdminSupportController.prototype.reply, 30],
    ['new support request', SupportController.prototype.create, 10],
    ['application submit', MyApplicationController.prototype.submit, 10],
    ['application file upload', MyApplicationController.prototype.upload, 20],
    ['sample video upload', MyApplicationController.prototype.uploadVideo, 5],
    ['public portfolio', InstructorsPublicController.prototype.portfolio, 60],
  ] as const)('%s: %i per minute', (_, handler, perMinute) => {
    expect(limit(handler)).toBe(perMinute);
    expect(ttl(handler)).toBe(60_000);
  });
});

import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests for the website (`pnpm --filter @edu/web test:ui`).
 * They run against a local stack that is already up: docker compose, `pnpm db:reset` (demo data; wipes that database),
 * the API on :4000 **without watch mode** (`pnpm --filter @edu/api start`: a watch restart makes requests fail at
 * random) and the website on :3000. Set UI_BASE_URL to test another address.
 *
 * The learner signs in once (the "sign-in" project), the admin once ("admin-sign-in"), and the tests reuse that session: the API limits sign-in
 * attempts per address, and every fresh sign-in also takes one of the account's two device slots.
 */
const phone = { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, locale: 'nl-NL' };
/** The admin pages are used on a computer. */
const desktop = { ...devices['Desktop Chrome'], locale: 'nl-NL' };

export default defineConfig({
  testDir: './ui-tests',
  timeout: 60_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.UI_BASE_URL ?? 'http://127.0.0.1:3000',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'sign-in', testMatch: /sign-in\.setup\.ts/, use: phone },
    { name: 'phone', testMatch: /\.spec\.ts/, testIgnore: /(admin-|lecturer-).*\.spec\.ts/, dependencies: ['sign-in'], use: { ...phone, storageState: 'ui-tests/.auth/learner.json' } },
    { name: 'admin-sign-in', testMatch: /admin\.setup\.ts/, use: desktop },
    { name: 'admin', testMatch: /admin-.*\.spec\.ts/, dependencies: ['admin-sign-in'], use: { ...desktop, storageState: 'ui-tests/.auth/admin.json' } },
    // Lecturer journeys sign in fresh accounts from ui:fixture; the admin side of a journey uses the stored admin session.
    { name: 'lecturer', testMatch: /lecturer-.*\.spec\.ts/, dependencies: ['admin-sign-in'], use: desktop },
  ],
});

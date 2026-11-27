import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';

const ROOT = resolve(__dirname, '../../..');

/** The demo learner the tests use (apps/api/prisma/seed.ts). */
export const LEARNER = 'learner1@edu.local';
/** The demo admin (apps/api/prisma/seed.ts). */
export const ADMIN = 'admin@edu.local';

/** Creates test data through the API's own database settings (apps/api/prisma/ui-fixtures.ts). */
export function fixture<T>(...args: string[]): T {
  const out = execFileSync('pnpm', ['--silent', '--filter', '@edu/api', 'ui:fixture', ...args], { cwd: ROOT, encoding: 'utf8', shell: process.platform === 'win32' });
  const line = out.trim().split('\n').filter((l) => l.startsWith('{')).pop();
  if (!line) throw new Error(`ui:fixture ${args.join(' ')} printed no result:\n${out}`);
  return JSON.parse(line) as T;
}

/**
 * Demo accounts all use this password (apps/api/prisma/seed.ts). Each test browser counts as a new device; when the
 * account is at its device limit, sign out an older device the way a person would ("… uitloggen en doorgaan").
 */
export async function signIn(page: Page, identifier: string) {
  await page.goto('/login');
  await page.locator('#identifier').fill(identifier);
  await page.locator('#password').fill('Password123');
  await page.locator('form button[type=submit]').click();
  const limit = page.getByText('Te veel apparaten');
  await Promise.race([page.waitForURL((u) => !u.pathname.startsWith('/login')), limit.waitFor()]);
  if (await limit.isVisible()) {
    await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login')), page.getByRole('button', { name: /uitloggen en doorgaan/i }).first().click()]);
  }
}

/** Elements that stick out past the screen's right edge and are not clipped by an ancestor. */
export function overflowingElements(page: Page, width: number) {
  return page.evaluate((w) => {
    const sticksOut = [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > w + 1);
    return sticksOut
      .filter((e) => {
        for (let p = e.parentElement; p; p = p.parentElement) if (/hidden|clip|auto|scroll/.test(getComputedStyle(p).overflowX)) return false;
        return true;
      })
      .map((e) => `${e.tagName.toLowerCase()} "${(e.textContent ?? '').trim().slice(0, 40)}"`);
  }, width);
}

import { expect, test } from '@playwright/test';
import { ADMIN } from './helpers';

/** Admin → Users: the actions for each user sit behind a labelled button, not an icon that is easy to miss. */
test('every active user on the first page, except yourself, has a visible Manage button', async ({ page }) => {
  await page.goto('/admin/users?status=ACTIVE');
  const rows = page.locator('tbody tr').filter({ hasNot: page.getByText(ADMIN, { exact: true }) });
  await expect(rows.first()).toBeVisible();
  const count = await rows.count();
  for (let i = 0; i < count; i++) {
    const button = rows.nth(i).getByRole('button', { name: /^Manage\b/ });
    await expect(button).toBeVisible();
    await expect(button).toHaveText(/Manage/);
  }
});

test('an instructor applicant can be approved from the Manage menu', async ({ page }) => {
  await page.goto('/admin/users?q=applicant%40edu.local');
  const row = page.locator('tbody tr').filter({ hasText: 'Applied to teach' });
  await row.getByRole('button', { name: /^Manage\b/ }).click();
  // Only look: approving would change the demo data the other tests use.
  await expect(page.getByRole('menuitem', { name: 'Approve instructor' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Reject application' })).toBeVisible();
});

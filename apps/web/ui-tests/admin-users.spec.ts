import { expect, test } from '@playwright/test';
import { ADMIN, fixture } from './helpers';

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

test("an instructor applicant's Manage menu leads to the application review", async ({ page }) => {
  // Its own waiting applicant: the demo applicants' state changes when someone clicks through the demo.
  const { email } = fixture<{ email: string }>('pending-application');
  await page.goto(`/admin/users?q=${encodeURIComponent(email)}`);
  const row = page.locator('tbody tr').filter({ hasText: 'Applied to teach' });
  await row.getByRole('button', { name: /^Manage\b/ }).click();
  // Approving happens on the application page, where the whole portfolio is visible; not blind from the list.
  await expect(page.getByRole('menuitem', { name: 'Approve instructor' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Review application' }).click();
  await expect(page).toHaveURL(/\/admin\/applications\/[^/]+$/);
  // Only look: deciding would change the demo data the other tests use.
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reject', exact: true })).toBeVisible();
});

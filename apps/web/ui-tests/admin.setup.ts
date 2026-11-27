import { test as setup } from '@playwright/test';
import { ADMIN, signIn } from './helpers';

/** Signs the demo admin in once and stores the session for the admin tests (see playwright.config.ts). */
setup('sign in the demo admin', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.context().storageState({ path: 'ui-tests/.auth/admin.json' });
});

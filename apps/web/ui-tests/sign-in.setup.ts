import { test as setup } from '@playwright/test';
import { LEARNER, signIn } from './helpers';

/** Signs the demo learner in once and stores the session for the tests (see playwright.config.ts). */
setup('sign in the demo learner', async ({ page }) => {
  await signIn(page, LEARNER);
  await page.context().storageState({ path: 'ui-tests/.auth/learner.json' });
});

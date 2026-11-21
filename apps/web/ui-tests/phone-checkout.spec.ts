import { expect, test } from '@playwright/test';
import { fixture, LEARNER, overflowingElements } from './helpers';

// Signed in as LEARNER through the stored session (playwright.config.ts, sign-in.setup.ts).

test('the cart fits a 390 px phone with several courses, in Dutch', async ({ page }) => {
  const { cart } = fixture<{ cart: string[] }>('cart', LEARNER, '3');
  expect(cart.length).toBeGreaterThanOrEqual(2);
  await page.goto('/cart');

  await expect(page.getByRole('heading', { name: 'Winkelwagen' })).toBeVisible();
  await expect(page.getByText(`${cart.length} cursussen in je winkelwagen`)).toBeVisible();
  // Nothing on the page reaches past the right edge of the screen.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(await overflowingElements(page, 390)).toEqual([]);
  // The order button and every "remove" link can be reached without scrolling sideways.
  for (const el of [page.getByRole('button', { name: 'Verder naar betalen' }), ...(await page.getByRole('button', { name: 'Verwijderen' }).filter({ visible: true }).all())]) {
    const box = await el.boundingBox();
    expect(box && box.x + box.width).toBeLessThanOrEqual(390);
  }
  // On a phone, price and "remove" sit under the course title instead of in a third column, so the title keeps
  // room to read (a third column squeezes it to a few characters per line).
  for (const item of await page.locator('li').filter({ has: page.getByRole('button', { name: 'Verwijderen' }) }).all()) {
    const titleLink = item.getByRole('link').nth(1);
    const title = await titleLink.boundingBox();
    const titleColumn = await titleLink.locator('..').boundingBox();
    const remove = await item.getByRole('button', { name: 'Verwijderen' }).filter({ visible: true }).boundingBox();
    expect(titleColumn!.width).toBeGreaterThanOrEqual(160);
    expect(remove!.y).toBeGreaterThan(title!.y + title!.height - 1);
  }
});

test('a course with one chapter says "1 hoofdstuk", not "1 hoofdstukken"', async ({ page }) => {
  // Demo data: "Productivity & Time Management" has one chapter (apps/api/prisma/seed.ts).
  await page.goto('/courses/productivity-time-management');
  await expect(page.getByText(/^1 hoofdstuk · \d+ lessen · .+ in totaal$/)).toBeVisible();
});

/** Counts the remove requests the page sends (DELETE /api/v1/cart/<id>). */
function countRemoveRequests(page: import('@playwright/test').Page) {
  const seen: string[] = [];
  page.on('request', (r) => { if (r.method() === 'DELETE' && r.url().includes('/api/v1/cart/')) seen.push(r.url()); });
  return seen;
}

test('removing courses on a phone: a quick double tap sends one request and removes one course, then one by one to empty', async ({ page }) => {
  const { cart } = fixture<{ cart: string[] }>('cart', LEARNER, '3');
  expect(cart.length).toBe(3);
  await page.goto('/cart');
  const remove = () => page.getByRole('button', { name: 'Verwijderen' }).filter({ visible: true });
  const deletes = countRemoveRequests(page);

  // Two taps on the same spot of the screen, as fast as a person double-taps.
  const box = (await remove().first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  // First the requests (a double removal shows as two URLs here), then what the person sees.
  await expect.poll(() => deletes.length).toBeGreaterThan(0);
  await page.waitForTimeout(1000);
  expect(deletes, 'remove requests sent').toHaveLength(1);
  await expect(page.getByText('2 cursussen in je winkelwagen')).toBeVisible();
  await remove().first().click();
  await expect(page.getByText('1 cursus in je winkelwagen')).toBeVisible();
  await remove().first().click();
  await expect(page.getByText('Je winkelwagen is leeg')).toBeVisible();
  expect(await overflowingElements(page, 390)).toEqual([]);
});

test('a mouse double-click on remove sends one request and removes one course', async ({ page }) => {
  fixture('cart', LEARNER, '2');
  await page.goto('/cart');
  await expect(page.getByText('2 cursussen in je winkelwagen')).toBeVisible();
  const deletes = countRemoveRequests(page);
  await page.getByRole('button', { name: 'Verwijderen' }).filter({ visible: true }).first().dblclick();
  await expect.poll(() => deletes.length).toBeGreaterThan(0);
  await page.waitForTimeout(1000);
  expect(deletes, 'remove requests sent').toHaveLength(1);
  await expect(page.getByText('1 cursus in je winkelwagen')).toBeVisible();
});

test('removing a course when the request fails: an error message, the course stays, and trying again works', async ({ page }) => {
  fixture('cart', LEARNER, '2');
  await page.goto('/cart');
  await expect(page.getByText('2 cursussen in je winkelwagen')).toBeVisible();

  await page.route('**/api/v1/cart/**', (route) => (route.request().method() === 'DELETE' ? route.abort('internetdisconnected') : route.continue()));
  const remove = page.getByRole('button', { name: 'Verwijderen' }).filter({ visible: true }).first();
  await remove.click();
  await expect(page.getByText('Geen verbinding. Controleer je internet en probeer het opnieuw.')).toBeVisible();
  await expect(page.getByText('2 cursussen in je winkelwagen')).toBeVisible();
  await expect(remove).toBeEnabled();

  await page.unroute('**/api/v1/cart/**');
  await remove.click();
  await expect(page.getByText('1 cursus in je winkelwagen')).toBeVisible();
});

test('removing a course after the session cookies are gone opens the login page, set to return to the cart', async ({ page }) => {
  fixture('cart', LEARNER, '2');
  await page.goto('/cart');
  // The session ends while the cart is open (as after it expires or a sign-out elsewhere): no cookies any more.
  await page.context().clearCookies();
  await page.getByRole('button', { name: 'Verwijderen' }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/login\?next=(%2F|\/)cart$/);
  await expect(page.getByRole('heading', { name: 'Inloggen' })).toBeVisible();
});

test('a pending payment with a payment method from the earlier market says it cannot be completed', async ({ page }) => {
  const { orderId, paymentId } = fixture<{ orderId: string; paymentId: string }>('legacy-payment', LEARNER);
  try {
      await page.goto(`/checkout/${paymentId}`);
    await expect(page.getByRole('heading', { name: 'Deze betaling kan niet worden afgerond' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Opnieuw proberen' })).toHaveAttribute('href', '/cart');
    await expect(page.getByRole('link', { name: 'Aankoopgeschiedenis' })).toBeVisible();
    // Refresh, and back after leaving: the same message, no payment form.
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Deze betaling kan niet worden afgerond' })).toBeVisible();
    await page.getByRole('link', { name: 'Aankoopgeschiedenis' }).click();
    await expect(page).toHaveURL(/\/orders$/);
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Deze betaling kan niet worden afgerond' })).toBeVisible();
  } finally {
    fixture('cancel', orderId);
  }
});

test('after an old payment method, buying the course again with iDEAL replaces the old order', async ({ page }) => {
  fixture('cart', LEARNER, '0');
  const { paymentId, courseSlug } = fixture<{ orderId: string; paymentId: string; courseSlug: string }>('legacy-payment', LEARNER);
  await page.goto(`/checkout/${paymentId}`);
  await page.getByRole('link', { name: 'Opnieuw proberen' }).click();
  await expect(page).toHaveURL(/\/cart$/);

  await page.goto(`/courses/${courseSlug}`);
  await page.getByRole('button', { name: 'In winkelwagen' }).click();
  await expect(page.getByRole('button', { name: 'Naar winkelwagen' })).toBeVisible();
  await page.goto('/cart');
  await page.getByRole('button', { name: 'Verder naar betalen' }).click();
  await expect(page.getByRole('heading', { name: 'Betalen met iDEAL' })).toBeVisible();

  // The old order is now closed as replaced.
  await page.goto(`/checkout/${paymentId}`);
  await expect(page.getByRole('heading', { name: 'Deze bestelling is vervangen' })).toBeVisible();
});

import { type Browser, expect, type Page, test } from '@playwright/test';
import { fixture, signIn } from './helpers';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4f00000000049454e44ae426082', 'hex');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%EOF\n');
const BIO = Array.from({ length: 55 }, (_, i) => `word${i}`).join(' ');

async function asAdmin(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ storageState: 'ui-tests/.auth/admin.json' });
  return ctx.newPage();
}
const next = (page: Page) => page.getByRole('button', { name: 'Save and continue' }).click();

test('a learner fills the application step by step, keeps the draft after a refresh, uploads files and submits', async ({ page }) => {
  const { email } = fixture<{ email: string }>('user', 'LEARNER');
  // English site language, so the labels below are exact (the browser itself is Dutch).
  await page.context().addCookies([{ name: 'edu_locale', value: 'en', url: 'http://127.0.0.1:3000' }]);
  await signIn(page, email);
  // Found from the header, not by typing the address.
  await page.goto('/');
  await page.getByRole('banner').getByRole('link', { name: 'Teach on EDU', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Instructor application' })).toBeVisible();

  // Steps open in order: step 3 is locked at the start, and an empty step can't be skipped.
  await expect(page.getByRole('button', { name: /Experience/ })).toBeDisabled();
  await page.getByLabel('Legal first name').fill('');
  await next(page);
  await expect(page.getByRole('alert').filter({ hasText: 'Please add: legal first name, legal last name.' })).toBeVisible();

  await page.getByLabel('Legal first name').fill('Ada');
  await page.getByLabel('Legal last name').fill('Tester');
  await next(page);

  await expect(page.getByRole('heading', { name: '2. Public profile' })).toBeVisible();
  await page.getByLabel('Display name').fill('Ada T.');
  await page.locator('#file-PHOTO').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByRole('link', { name: 'me.png' })).toBeVisible();
  await page.getByLabel('Headline').fill('Statistics for curious people');
  await page.getByLabel('Bio').fill(BIO);
  await expect(page.getByText(/55 words/)).toBeVisible();
  await next(page);

  // The draft survives a refresh: the preview shows the saved name.
  await page.reload();
  await expect(page.getByLabel('Portfolio preview').getByText('Ada T.')).toBeVisible();
  await page.getByRole('button', { name: /Experience/ }).click();
  await page.getByLabel('Years of professional experience').fill('4');
  await next(page);

  await page.getByLabel('Main category').selectOption({ index: 1 });
  await page.getByLabel('Areas of expertise').fill('Statistics, R');
  await page.getByLabel('First course title').fill('Statistics without fear');
  await page.getByLabel('Link to your sample video').fill('https://example.com/sample-lesson');
  await next(page);

  await page.locator('#file-CV').setInputFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: PDF });
  await expect(page.getByRole('link', { name: 'cv.pdf' })).toBeVisible();
  // A wrong file type is refused with a message, and nothing is added.
  await page.locator('#file-CERTIFICATE').setInputFiles({ name: 'cert.txt', mimeType: 'text/plain', buffer: Buffer.from('not a certificate') });
  await expect(page.getByText(/Use PDF, JPEG, PNG or WebP/)).toBeVisible();
  await next(page);
  await next(page);

  await expect(page.getByRole('heading', { name: '7. Review and submit' })).toBeVisible();
  await expect(page.getByRole('alert').getByText('Instructor terms')).toBeVisible();
  for (const name of [/instructor terms/, /publish my/, /information I gave is true/]) await page.getByRole('checkbox', { name }).check();
  await page.getByRole('button', { name: 'Submit application' }).click();

  // Submitting leads to the status page.
  await expect(page).toHaveURL(/\/teach\/status$/);
  await expect(page.getByRole('heading', { name: 'The EDU team is reviewing your application' })).toBeVisible();
  await expect(page.getByText(/Reference APP-\d{6}/)).toBeVisible();
  await expect(page.getByText('Submitted', { exact: true })).toBeVisible();
  // While it's reviewed, the form isn't editable: /teach goes to the status page.
  await page.goto('/teach');
  await expect(page).toHaveURL(/\/teach\/status$/);
  // After applying, the header and the account menu lead to the status.
  await page.goto('/');
  await page.getByRole('banner').getByRole('link', { name: 'Teach on EDU', exact: true }).click();
  await expect(page).toHaveURL(/\/teach\/status$/);
  await page.getByRole('button', { name: 'Account menu' }).click();
  await expect(page.getByRole('menuitem', { name: 'Teaching application', exact: true })).toHaveAttribute('href', '/teach/status');
  // Studio stays closed until approval.
  await page.goto('/studio');
  await expect(page).not.toHaveURL(/\/studio/);
});

test('admin sends an application back with a comment at one field; the lecturer sees it at that field', async ({ page, browser }) => {
  const { id, email } = fixture<{ id: string; email: string }>('pending-application');
  const admin = await asAdmin(browser);
  await admin.goto(`/admin/applications/${id}`);
  await admin.getByRole('button', { name: 'Comment on Bio' }).click();
  await admin.getByRole('textbox', { name: 'Comment on Bio' }).fill('Say what learners will be able to do afterwards.');
  await admin.getByRole('button', { name: 'Send back' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Send back' }).click();
  await expect(admin.getByText('Sent back with these comments:')).toBeVisible();

  await signIn(page, email);
  // The status page says what happened and lists the comments.
  await page.goto('/teach/status');
  await expect(page.getByRole('heading', { name: 'The EDU team asked for changes' })).toBeVisible();
  await expect(page.getByText('Say what learners will be able to do afterwards.')).toBeVisible();
  await page.getByRole('link', { name: 'Fix and submit again' }).click();
  await expect(page.getByText('The EDU team asked for changes.')).toBeVisible();
  await page.getByRole('button', { name: /Public profile/ }).click();
  await expect(page.getByRole('note').filter({ hasText: 'Say what learners will be able to do afterwards.' })).toBeVisible();
});

test('approving publishes the public portfolio, without the private details', async ({ browser }) => {
  const { id, email } = fixture<{ id: string; email: string }>('pending-application');
  const admin = await asAdmin(browser);
  await admin.goto(`/admin/applications/${id}`);
  await admin.getByRole('button', { name: 'Approve', exact: true }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  const link = admin.getByRole('link', { name: 'View public page' });
  await expect(link).toBeVisible();
  const href = (await link.getAttribute('href'))!;

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(href);
  await expect(visitor.getByRole('heading', { level: 1 })).toContainText('UI Lecturer');
  await expect(visitor.getByText('Test lecturer (UI test)')).toBeVisible();
  await expect(visitor.getByText(email)).toHaveCount(0);
  await expect(visitor.getByText('UI test course')).toHaveCount(0);
});

test('a lecturer writes to support and sees the reply from "EDU Support"', async ({ page, browser }) => {
  const { email } = fixture<{ email: string }>('user', 'INSTRUCTOR');
  await signIn(page, email);
  await page.goto('/studio/support');
  await page.getByRole('button', { name: 'New request' }).click();
  await page.getByLabel('Category').selectOption('COMPLAINT');
  await page.getByLabel('Subject').fill('A learner is rude in Q&A');
  await page.getByLabel('Message *').fill('Please have a look at the questions on my first lesson.');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'A learner is rude in Q&A' })).toBeVisible();
  const url = page.url();
  const ticketId = url.split('/').pop()!;

  const admin = await asAdmin(browser);
  await admin.goto(`/admin/support/${ticketId}`);
  await admin.getByLabel('Reply as EDU Support').fill('Thanks, we are looking into it.');
  await admin.getByRole('button', { name: 'Send' }).click();
  await expect(admin.getByText('Thanks, we are looking into it.')).toBeVisible();

  // The lecturer's page picks the reply up by itself (it checks every few seconds).
  await expect(page.getByText('Thanks, we are looking into it.')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/^EDU Support ·/)).toBeVisible();
  await expect(page.getByText('Answered')).toBeVisible();
});

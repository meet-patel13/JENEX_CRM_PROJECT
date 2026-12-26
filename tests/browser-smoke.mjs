// Run after npm run build. Exercises real React UI against an isolated MongoDB.
import { chromium, expect } from '@playwright/test';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
const dbName = `jenex_crm_test_${randomBytes(8).toString('hex')}`;
const uploads = await fs.mkdtemp(path.join(os.tmpdir(), 'jenex-test-'));
process.env.UPLOAD_DIR = uploads;
const { createApp } = await import('../server/app.js');
await mongoose.connect(`mongodb://127.0.0.1:27017/${dbName}`);
const server = createApp().listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
const errors = [];
const password = randomBytes(16).toString('hex');
try {
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }),
    page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await page.getByLabel('Your name', { exact: true }).fill('Browser Tester');
  await page.getByLabel('Email address').fill('browser@example.test');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Create administrator account' }).click();
  await expect(page.getByRole('heading', { name: /Good .*Browser/ })).toBeVisible();
  await page.getByRole('link', { name: 'Leads', exact: true }).click();
  await page.getByRole('button', { name: 'Add lead', exact: true }).first().click();
  let leadDialog = page.getByRole('dialog');
  await leadDialog.getByLabel('Opportunity name', { exact: true }).fill('Social exhibition lead');
  await leadDialog.getByLabel('Company name', { exact: true }).fill('Lead Correction Buyer');
  await leadDialog.getByLabel('Country', { exact: true }).fill('India');
  await leadDialog.getByLabel('Contact person name').fill('Lead Contact');
  await leadDialog.getByLabel('Contact designation').fill('Director');
  await leadDialog.getByLabel('Contact country code').fill('+91');
  await leadDialog.getByLabel('Contact mobile / WhatsApp').fill('9876543210');
  await leadDialog.getByLabel('Contact email', { exact: true }).fill('lead@example.test');
  const source = leadDialog.getByLabel('Lead source', { exact: true });
  await expect(source.locator('option', { hasText: 'Instagram' })).toHaveCount(1);
  await expect(source.locator('option', { hasText: 'Facebook' })).toHaveCount(1);
  await expect(source.locator('option', { hasText: 'Indus Food Exhibition' })).toHaveCount(0);
  await source.selectOption('Trade Exhibition');
  await leadDialog.getByLabel('Trade exhibition name').fill('SIAL');
  await leadDialog.getByLabel('Product interest', { exact: true }).selectOption('Others');
  await leadDialog.getByLabel('Other product name', { exact: true }).fill('Custom ingredient');
  await leadDialog.getByRole('button', { name: 'Save record' }).click();
  await expect(leadDialog).not.toBeVisible();
  await expect(page.getByText('Trade Exhibition — SIAL', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await page.getByRole('link', { name: 'Add buyer', exact: true }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Company name').fill('Browser Test Buyer');
  await dialog.getByLabel('Country', { exact: true }).fill('India');
  await dialog.getByLabel('Contact person name').fill('Buyer Inline Contact');
  await dialog.getByLabel('Contact designation').fill('Manager');
  await dialog.getByLabel('Contact mobile / WhatsApp').fill('9123456789');
  await dialog.getByLabel('Contact email', { exact: true }).fill('buyercontact@example.test');
  await dialog.getByLabel('Buyer category').selectOption('Hotel');
  await dialog.getByLabel('Lead source').selectOption('Trade Exhibition');
  await dialog.getByLabel('Trade exhibition name').fill('Anuga');
  await dialog.getByRole('button', { name: 'Save record' }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole('link', { name: 'Browser Test Buyer', exact: true }).click();
  await page.getByRole('button', { name: 'Add contact', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Contact name').fill('Primary Contact');
  await dialog.getByRole('button', { name: 'Save record' }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole('button', { name: /Contacts2/ }).click();
  await expect(page.getByRole('link', { name: 'Primary Contact', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Products', exact: true }).click();
  await page.getByRole('button', { name: 'Add product', exact: true }).first().click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Product name').fill('Browser Mango');
  await dialog.getByRole('button', { name: 'Save record' }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole('link', { name: 'Inquiries', exact: true }).click();
  await page.getByRole('button', { name: 'Add inquiry', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Inquiry title').fill('Browser Inquiry');
  await dialog.getByLabel('Buyer', { exact: true }).selectOption({ index: 1 });
  await dialog.getByRole('button', { name: 'Add product', exact: true }).click();
  await dialog
    .getByLabel('Product category 1', { exact: true })
    .selectOption('Freeze-Dried Fruits');
  await dialog.getByLabel('Product name 1', { exact: true }).fill('Browser Mango');
  await dialog.getByLabel('Quantity', { exact: true }).fill('10');
  await dialog.getByLabel('Unit price', { exact: true }).fill('250');
  await dialog.getByRole('button', { name: 'Add product', exact: true }).click();
  await dialog.getByLabel('Product category 2', { exact: true }).selectOption('Others');
  await dialog.getByLabel('Product name 2', { exact: true }).fill('Custom seasoning');
  await fs.mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/corrected-inquiry-form.png', fullPage: true });
  await dialog.getByRole('button', { name: 'Save record' }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole('link', { name: 'Browser Inquiry', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'Custom seasoning', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Create quotation', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Quotation PDF', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Quotation PDF', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Status', { exact: true }).selectOption('Accepted');
  await expect(dialog.getByLabel('Product name 2', { exact: true })).toHaveValue(
    'Custom seasoning',
  );
  await dialog.getByRole('button', { name: 'Save record' }).click();
  await expect(dialog).not.toBeVisible();
  await page.getByRole('button', { name: 'Create order', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add receivable', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Browser Inquiry', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await fs.mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/dashboard-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    'No horizontal overflow on mobile',
  );
  await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Buyers', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Buyers', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Buyers', exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Close navigation', exact: true }),
  ).not.toBeVisible();
  await page.screenshot({
    path: 'artifacts/buyers-mobile.png',
    fullPage: true,
    animations: 'disabled',
  });
  assert.deepEqual(errors, [], 'No unhandled browser errors');
  console.log(
    'Browser checks passed: administrator setup, buyer/contact/product/inquiry creation, quotation revision, order conversion, refresh persistence, desktop and mobile layouts.',
  );
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
  assert.match(mongoose.connection.name, /^jenex_crm_test_[a-f0-9]{16}$/);
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  const actual = path.resolve(uploads),
    root = path.resolve(os.tmpdir());
  assert.ok(actual.startsWith(root + path.sep) && path.basename(actual).startsWith('jenex-test-'));
  await fs.rm(actual, { recursive: true, force: true });
}

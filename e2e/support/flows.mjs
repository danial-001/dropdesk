import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { expect as playwrightExpect } from '@playwright/test';

const expect = playwrightExpect.configure({ timeout: 30_000 });

export const fixture = (name) => fileURLToPath(new URL(`../fixtures/cafe-lumen/${name}`, import.meta.url));

export async function signUp(page, options = {}) {
  const name = options.name ?? 'Isabel Moreno';
  const workspace = options.workspace ?? 'Lumen Studio';
  const email = options.email ?? `test-${randomUUID()}@example.com`;
  await page.goto('/signup');
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Workspace name').fill(workspace);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('dropdesk-test-account-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  return { name, workspace, email };
}

export async function createBrandRequest(page, { logo = true, title = 'Brand kit for Café Lumen' } = {}) {
  await page.goto('/requests/new');
  await page.getByLabel('Start from a brand kit').selectOption({ label: 'Brand kit' });
  await page.getByLabel('Request title').fill(title);
  await page.getByLabel('Client name', { exact: true }).fill('Café Lumen');
  await page.getByLabel('Contact name').fill('John');
  await page.getByLabel('Message to your client').fill('Everything needed to bring the brand to life.');
  if (logo) await page.getByLabel('Client logo').setInputFiles(fixture('lumen-logo.png'));
  await page.getByRole('button', { name: 'Create request', exact: true }).click();
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  return new URL(page.url()).pathname;
}

export async function shareRequest(page) {
  await page.getByRole('button', { name: 'Share request' }).click();
  await page.getByRole('button', { name: 'Create private link' }).click();
  const link = page.getByRole('textbox', { name: 'Private link' });
  await expect(link).toBeVisible();
  const url = await link.inputValue();
  await page.getByRole('button', { name: 'Close share dialog' }).click();
  return url;
}

export async function uploadOne(page, slot, file) {
  const input = page.locator('input[type="file"]').and(page.getByLabel(`Upload ${slot}`, { exact: true }));
  const row = page.getByRole('listitem').filter({ has: input });
  await input.setInputFiles(fixture(file));
  await expect(row.getByText('Upload complete')).toBeVisible();
  await expect(row.getByText('Uploaded', { exact: true })).toBeVisible();
}

export async function openReview(page, slot) {
  await page.getByRole('button', { name: `Review ${slot}`, exact: true }).click();
  await expect(page.getByRole('heading', { name: slot, exact: true })).toBeVisible();
}

export async function removeWorkspace(page, name = 'Lumen Studio') {
  await page.goto('/settings');
  await page.getByRole('textbox', { name: /to confirm/ }).fill(name);
  await page.getByRole('button', { name: 'Delete workspace', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
}
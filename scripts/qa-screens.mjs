import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, expect as playwrightExpect } from '@playwright/test';
import { createBrandRequest, openReview, removeWorkspace, shareRequest, signUp, uploadOne } from '../e2e/support/flows.mjs';

const expect = playwrightExpect.configure({ timeout: 30_000 });

const origin = process.argv[2] ?? process.env.BASE_URL ?? 'http://localhost:3100';
const browser = await chromium.launch();
const agency = await browser.newContext({ baseURL: origin, viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
const client = await browser.newContext({ baseURL: origin, viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
const account = await agency.newPage();
const portal = await client.newPage();
const errors = [];
for (const page of [account, portal]) page.on('pageerror', (error) => errors.push(error.message.replaceAll(/\/r\/[\w-]{43}/g, '/r/[redacted]')));

async function shot(page, name, width) {
  await page.setViewportSize({ width, height: width <= 420 ? 844 : 960 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode().catch(() => {})));
  });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 0) {
    const offenders = await page.evaluate(() => [...document.querySelectorAll('body *')]
      .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1)
      .slice(0, 5).map((element) => element.tagName + '.' + element.classList.value));
    throw new Error(`${name} overflows by ${overflow}px at ${width}px (${offenders.join(', ')})`);
  }
  const folder = resolve('docs/qa/screens', String(width));
  await mkdir(folder, { recursive: true });
  await page.screenshot({ path: resolve(folder, `${name}.png`), fullPage: true, animations: 'disabled' });
}

let workspace;
try {
  workspace = await signUp(account);
  const request = await createBrandRequest(account);
  const link = await shareRequest(account);
  await portal.goto(link);
  await expect(portal.getByRole('heading', { name: 'Upload your files' })).toBeVisible();
  for (const [slot, file] of [
    ['Primary logo', 'lumen-logo.svg'], ['Colour guide', 'palette.pdf'], ['Product photos','products.zip'],
    ['Logo variant','logo-dark.svg'], ['Brand guide','brand-guide.pdf'], ['Team photos','team.zip'], ['Icon set','icons.svg'],
  ]) await uploadOne(portal, slot, file);

  await account.goto(request);
  for (const slot of ['Primary logo', 'Colour guide', 'Logo variant', 'Icon set']) {
    await openReview(account, slot);
    await account.getByRole('button', { name: 'Accept file', exact: true }).click();
    await expect(account.locator(".slot-card").filter({ has: account.getByRole('button', { name: `Review ${slot}` }) }).getByText('Accepted')).toBeVisible();
    await account.getByRole('button', { name: 'Close review' }).click();
  }
  await openReview(account, 'Brand guide');
  await account.getByRole('button', { name: 'Request changes', exact: true }).click();
  await account.getByLabel('What should change?').fill('Please include the monochrome logo.');
  await account.getByRole('button', { name: 'Send change request' }).click();
  await expect(account.locator(".slot-card").filter({ has: account.getByRole('button', { name: 'Review Brand guide' }) }).getByText('Needs changes')).toBeVisible();
  await portal.reload();
  await expect(portal.getByText('Please include the monochrome logo.')).toBeVisible();

  const picker = portal.locator('input[type=file]').and(portal.getByLabel('Upload Signed contract', { exact: true }));
  await picker.setInputFiles({ name: 'large-draft.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(25 * 1024 * 1024 + 1) });
  await expect(portal.getByText(/This slot allows files up to 25 MB/)).toBeVisible();
  await shot(portal, 'upload-rejected', 390);
  await portal.reload();

  for (const width of [1440, 1024, 768, 390, 360]) {
    await account.goto(`${request}/edit`);
    await shot(account, 'edit-request', width);
    await account.goto(request);
    await shot(account, 'request', width);
    await openReview(account, 'Brand guide');
    await shot(account, 'request-review', width);
    await shot(portal, 'client', width);
    for (const [path, name] of [
      ['/overview','overview'], ['/requests','requests'], ['/requests?state=closed','requests-empty'],
      ['/files','files'], ['/brand-kits','brand-kits'], ['/settings','settings'], ['/activity','activity'],
    ]) {
      await account.goto(path);
      await shot(account, name, width);
    }
    for (const [path, name] of [['/login','sign-in'], ['/signup','sign-up'], ['/missing-page','not-found']]) {
      await portal.goto(path);
      await shot(portal, name, width);
    }
    await portal.goto(link);
  }
  await account.goto(request);
  await account.getByRole('button', { name: 'Share request' }).click();
  await account.getByRole('button', { name: 'Revoke link' }).click();
  await expect(account.getByText('Link revoked.', { exact: true })).toBeVisible();
  await portal.reload();
  await expect(portal.getByRole('heading', { name: 'This link is closed' })).toBeVisible();
  for (const width of [1440, 1024, 768, 390, 360]) await shot(portal, 'client-closed', width);
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('Saved DropDesk screenshots at five widths.');
} catch (error) {
  console.error(String(error).replaceAll(/\/r\/[\w-]{43}/g, '/r/[redacted]'));
  process.exitCode = 1;
} finally {
  if (workspace) await removeWorkspace(account, workspace.workspace).catch(() => {
    console.error('Visual QA workspace cleanup failed.');
    process.exitCode = 1;
  });
  await browser.close();
}

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { Client } from 'pg';
import { fromBufferPromise } from 'yauzl';
import { readFile } from 'node:fs/promises';
import { createBrandRequest, expectPreviewFits, fixture, openReview, removeWorkspace, shareRequest, signUp, uploadOne } from './support/flows.mjs';

async function requestSetup(page: Page) {
  await signUp(page);
  const path = await createBrandRequest(page);
  const link = await shareRequest(page);
  return { path, link };
}

async function anonymous(browser: Browser, baseURL: string | undefined, mobile = false) {
  const context = await browser.newContext({
    baseURL,
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  });
  return { context, client: await context.newPage() };
}

const picker = (page: Page, name: string) => page.locator('input[type="file"]').and(page.getByLabel(`Upload ${name}`, { exact: true }));
const card = (page: Page, label: string) => page.getByRole('button', { name: `Review ${label}`, exact: true });

async function checkAxe(page: Page, surface: string) {
  const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return scan.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')
    .map(({ id, nodes }) => ({ surface, id, targets: nodes.map(({ target }) => target) }));
}

test('agency collects three files, returns a version, reviews and downloads the ZIP', async ({ page, browser, baseURL }) => {
  const { context, client } = await anonymous(browser, baseURL);
  try {
    const { path, link } = await requestSetup(page);
    await client.goto(link);
    await expect(client.getByRole('heading', { name: 'Upload your files' })).toBeVisible();
    await client.getByLabel('Choose multiple files').setInputFiles([
      fixture('lumen-logo.svg'), fixture('palette.pdf'), fixture('products.zip'),
    ]);
    const assign = client.getByRole('dialog', { name: 'Assign files to slots' });
    await expect(assign).toBeVisible();
    await assign.getByLabel('palette.pdf').selectOption({ label: 'Colour guide' });
    await assign.getByRole('button', { name: 'Start uploads' }).click();
    await expect(client.getByText('Upload complete', { exact: true })).toHaveCount(3);
    for (const filename of ['lumen-logo.svg', 'palette.pdf', 'products.zip']) await expect(client.getByText(filename, { exact: true })).toBeVisible();

    await uploadOne(client, 'Signed contract', 'renamed-png.pdf');
    await uploadOne(client, 'Brand font', { name: 'client-notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Sample handoff notes') });
    await uploadOne(client, 'Signed contract', 'signed-contract.pdf');

    await page.goto(path);
    await openReview(page, 'Primary logo');
    const logoCard = page.locator('.slot-card').filter({ has: card(page, 'Primary logo') });
    await expectPreviewFits(logoCard.locator('.slot-preview img'));
    await expectPreviewFits(page.locator('.review-preview img'));
    await page.getByRole('button', { name: 'Enlarge preview of Primary logo' }).click();
    const preview = page.getByRole('dialog', { name: 'File preview' });
    await expectPreviewFits(preview.getByRole('img', { name: 'Preview of Primary logo' }));
    await page.keyboard.press('Escape');
    await expect(preview).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Primary logo', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Request changes', exact: true }).click();
    await page.getByLabel('What should change?').fill('Please include a monochrome logo.');
    await page.getByRole('button', { name: 'Send change request' }).click();
    await expect(page.locator(".slot-card").filter({ has: card(page, 'Primary logo') }).getByText('Needs changes')).toBeVisible();
    await client.reload();
    await expect(client.getByText('Please include a monochrome logo.')).toBeVisible();
    await uploadOne(client, 'Primary logo', 'logo-dark.svg');
    await expect(client.getByText('logo-dark.svg', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: /Version 2/ })).toBeVisible();
    await page.getByRole('button', { name: 'Accept file', exact: true }).click();
    await expect(page.locator(".slot-card").filter({ has: card(page, 'Primary logo') }).getByText('Accepted')).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('link', { name: 'Download accepted files (ZIP)' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('cafe-lumen-accepted.zip');
    const pathToZip = await download.path();
    expect(pathToZip).toBeTruthy();
    const zip = await fromBufferPromise(await readFile(pathToZip!), { lazyEntries: true });
    const entries: string[] = [];
    for await (const entry of zip.eachEntry()) entries.push(entry.fileName);
    expect(entries).toEqual(['cafe-lumen/primary-logo.svg']);
  } finally {
    await context.close();
    await removeWorkspace(page);
  }
});

test('client replacement defeats a stale review and revoke closes an already open client page', async ({ page, browser, baseURL }) => {
  const { context, client } = await anonymous(browser, baseURL);
  try {
    const { path, link } = await requestSetup(page);
    await client.goto(link);
    await uploadOne(client, 'Primary logo', 'lumen-logo.svg');
    await page.goto(path);
    await openReview(page, 'Primary logo');
    await expect(page.getByRole('button', { name: /Version 1/ })).toBeVisible();
    await uploadOne(client, 'Primary logo', 'logo-dark.svg');
    await expect(client.getByText('logo-dark.svg', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Accept file', exact: true }).click();
    await expect(page.getByText('John replaced this file. Review version 2 before accepting.')).toBeVisible();
    await expect(page.locator(".slot-card").filter({ has: card(page, 'Primary logo') }).getByText('Accepted')).toHaveCount(0);
    await page.getByRole('button', { name: 'Show version 2' }).click();
    await expect(page.getByRole('button', { name: /Version 2/ })).toBeVisible();
    await page.getByRole('button', { name: 'Accept file', exact: true }).click();
    await expect(page.locator(".slot-card").filter({ has: card(page, 'Primary logo') }).getByText('Accepted')).toBeVisible();
    await page.getByRole('button', { name: 'Close review' }).click();
    await page.getByRole('button', { name: 'Share request' }).click();
    await page.getByRole('button', { name: 'Revoke link' }).click();
    await expect(page.getByText('Link revoked.', { exact: true })).toBeVisible();
    await picker(client, 'Signed contract').setInputFiles(fixture('signed-contract.pdf'));
    await expect(client.getByRole('heading', { name: 'This link is closed' })).toBeVisible();
  } finally {
    await context.close();
    await removeWorkspace(page);
  }
});

test('another agency gets 404 for a request and its original, thumbnail and ZIP', async ({ page, browser, baseURL }) => {
  const { context, client } = await anonymous(browser, baseURL);
  const second = await browser.newContext({ baseURL });
  const stranger = await second.newPage();
  try {
    const { path, link } = await requestSetup(page);
    await client.goto(link);
    await uploadOne(client, 'Primary logo', 'lumen-logo.svg');
    await page.goto(path);
    await openReview(page, 'Primary logo');
    const original = await page.getByRole('link', { name: 'Download this version' }).getAttribute('href');
    expect(original).toBeTruthy();
    const version = original!.split('/').at(-1);
    await page.getByRole('button', { name: 'Accept file', exact: true }).click();
    await expect(page.locator(".slot-card").filter({ has: card(page, 'Primary logo') }).getByText('Accepted')).toBeVisible();
    await signUp(stranger, { workspace: 'Another workspace' });
    const requestResponse = await stranger.goto(path);
    expect(requestResponse?.status()).toBe(404);
    for (const endpoint of [original!, `/api/thumbs/${version}`, `/api${path}/accepted.zip`]) {
      expect((await stranger.request.get(endpoint)).status()).toBe(404);
    }
  } finally {
    await removeWorkspace(stranger, 'Another workspace');
    await second.close();
    await context.close();
    await removeWorkspace(page);
  }
});

test('keyboard-only review and mobile upload work against a production build', async ({ page, browser, baseURL }) => {
  const { context, client } = await anonymous(browser, baseURL, true);
  try {
    const { path, link } = await requestSetup(page);
    await client.goto(link);
    await uploadOne(client, 'Primary logo', 'lumen-logo.svg');
    await uploadOne(client, 'Colour guide', 'palette.pdf');
    expect(await client.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await page.goto(path);
    await card(page, 'Primary logo').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Primary logo', exact: true })).toBeVisible();
    await page.keyboard.press('j');
    await expect(page.getByRole('heading', { name: 'Colour guide', exact: true })).toBeVisible();
    await expect(page.getByText('Preview unavailable', { exact: true })).toBeVisible();
    await page.keyboard.press('k');
    await expect(page.getByRole('heading', { name: 'Primary logo', exact: true })).toBeVisible();
    await page.keyboard.press('a');
    await expect(page.locator(".slot-card").filter({ has: card(page, 'Primary logo') }).getByText('Accepted')).toBeVisible();
    await page.keyboard.press('j');
    await expect(page.getByRole('heading', { name: 'Colour guide', exact: true })).toBeVisible();
    await page.keyboard.press('c');
    await expect(page.getByLabel('What should change?')).toBeFocused();
    await page.keyboard.type('Add the print palette.');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Send change request' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator(".slot-card").filter({ has: card(page, 'Colour guide') }).getByText('Needs changes')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Colour guide', exact: true })).toHaveCount(0);
  } finally {
    await context.close();
    await removeWorkspace(page);
  }
});

test('public surfaces and authenticated pages have AA checks and share-link headers', async ({ page, browser, baseURL }) => {
  if (process.platform === 'win32') test.setTimeout(420_000);
  const { context, client } = await anonymous(browser, baseURL);
  try {
    const findings = [];
    for (const route of ['/login', '/signup', '/missing-page']) {
      await client.goto(route);
      findings.push(...await checkAxe(client, route));
    }
    const { path, link } = await requestSetup(page);
    for (const route of ['/overview', '/requests', '/requests/new', path, `${path}/edit`, '/files', '/brand-kits', '/settings', '/activity']) {
      await page.goto(route);
      findings.push(...await checkAxe(page, route.replace(path, '/requests/[id]')));
    }
    const home = await client.request.get('/', { maxRedirects: 0 });
    const homeCsp = home.headers()['content-security-policy'];
    expect(homeCsp).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
    expect(homeCsp).toContain("frame-ancestors 'none'");
    const portal = await client.goto(link);
    expect(portal?.headers()['referrer-policy']).toBe('no-referrer');
    expect(portal?.headers()['x-robots-tag']).toContain('noindex');
    expect(portal?.headers()['cache-control']).toContain('no-store');
    expect(portal?.headers()['content-security-policy']).not.toBe(homeCsp);
    findings.push(...await checkAxe(client, 'client portal'));
    await uploadOne(client, 'Primary logo', 'lumen-logo.svg');
    await page.goto(path);
    await openReview(page, 'Primary logo');
    findings.push(...await checkAxe(page, 'review panel'));
    await page.getByRole('button', { name: 'Close review' }).click();
    await page.getByRole('button', { name: 'Share request' }).click();
    findings.push(...await checkAxe(page, 'link dialog'));
    const route = new URL(link).pathname;
    const denied = await client.request.post(`/api${route}/uploads`, { headers: { Origin: 'https://example.com' }, data: {} });
    expect(denied.status()).toBe(404);
    const health = await client.request.get('/api/health');
    expect(health.status()).toBe(200);
    expect(await health.json()).toEqual({ status: 'ok', version: expect.any(String), database: 'reachable' });
    await page.getByRole('button', { name: 'Revoke link' }).click();
    await expect(page.getByText('Link revoked.', { exact: true })).toBeVisible();
    await client.reload();
    await expect(client.getByRole('heading', { name: 'This link is closed' })).toBeVisible();
    findings.push(...await checkAxe(client, 'closed link'));
    expect(findings).toEqual([]);
  } finally {
    await context.close();
    await removeWorkspace(page);
  }
});

test('a truly expired link shows the same closed screen and denies upload requests', async ({ page, browser, baseURL }) => {
  const url = new URL(baseURL!);
  test.skip(!['localhost', '127.0.0.1'].includes(url.hostname) || !process.env.DATABASE_URL, 'Requires the local Postgres fixture database');
  const { context, client } = await anonymous(browser, baseURL);
  try {
    const { path, link } = await requestSetup(page);
    const db = new Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    try {
      const changed = await db.query(`UPDATE "ShareLink" SET "createdAt" = now() - interval '2 days',
        "expiresAt" = now() - interval '1 day' WHERE "requestId" = $1::uuid AND "revokedAt" IS NULL`, [path.split('/').at(-1)]);
      expect(changed.rowCount).toBe(1);
    } finally { await db.end(); }
    await client.goto(link);
    await expect(client.getByRole('heading', { name: 'This link is closed' })).toBeVisible();
    const response = await client.request.post(`/api${new URL(link).pathname}/uploads`, { headers: { Origin: url.origin }, data: {} });
    expect(response.status()).toBe(404);
    expect(await response.json()).toMatchObject({ code: 'LINK_CLOSED' });
  } finally {
    await context.close();
    await removeWorkspace(page);
  }
});

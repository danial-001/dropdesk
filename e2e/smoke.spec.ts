import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { list } from '@vercel/blob';
import { fromBufferPromise } from 'yauzl';
import { createBrandRequest, expectPreviewFits, openReview, removeWorkspace, shareRequest, signUp, uploadOne } from './support/flows.mjs';

async function originalsFor(requestId: string, token: string) {
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: 'files/', token, cursor });
    for (const item of page.blobs) {
      if (item.pathname.split('/')[2] === requestId) keys.push(item.pathname);
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return keys;
}

async function expectNoHorizontalOverflow(page: import('@playwright/test').Page) {
  const overflow = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.documentElement.scrollWidth - window.innerWidth;
  });
  expect(overflow).toBeLessThanOrEqual(0);
}

test('production upload stays private and workspace deletion purges the objects', async ({ page, browser, baseURL }) => {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  const cron = process.env.CRON_SECRET;
  if (!baseURL || !new URL(baseURL).origin.startsWith('https://') || !token || !cron) {
    throw new Error('Set the HTTPS BASE_URL, private Blob token and cron secret before the hosted smoke test.');
  }
  const workspace = 'DropDesk deployment smoke';
  const context = await browser.newContext({ baseURL });
  const client = await context.newPage();
  let signedUp = false;
  const storageUrls = new Set<string>();
  client.on('response', async (response) => {
    const { hostname, pathname } = new URL(response.url());
    const blobApi = hostname === 'vercel.com' && pathname.startsWith('/api/blob/');
    const blobHost = hostname === 'blob.vercel-storage.com' || hostname.endsWith('.blob.vercel-storage.com');
    if (!blobApi && !blobHost) return;
    const body: unknown = await response.json().catch(() => null);
    if (!body || typeof body !== 'object' || !('url' in body) || typeof body.url !== 'string') return;
    storageUrls.add(body.url);
  });
  try {
    for (const width of [1440, 390]) {
      await client.setViewportSize({ width, height: 844 });
      await client.goto('/');
      await expect(client.getByRole('heading', { name: 'Sign in', exact: true })).toBeVisible();
      await expect.poll(() => client.locator('.auth-image img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
      await expectNoHorizontalOverflow(client);
      await client.getByRole('link', { name: 'Create account' }).click();
      await expect(client).toHaveURL('/?mode=signup');
      await expect(client.getByRole('heading', { name: 'Create your workspace', exact: true })).toBeVisible();
      await expectNoHorizontalOverflow(client);
      await client.getByRole('link', { name: 'Sign in', exact: true }).click();
      await expect(client).toHaveURL('/');
    }
    await signUp(page, { workspace, email: `smoke-${randomUUID()}@example.com`, name: 'Deployment smoke' });
    signedUp = true;
    await expectNoHorizontalOverflow(page);
    const path = await createBrandRequest(page, { title: 'Deployment smoke file request' });
    const id = path.split('/').at(-1)!;
    const link = await shareRequest(page);
    const portal = await client.goto(link);
    await expectNoHorizontalOverflow(client);
    expect(portal?.headers()['referrer-policy']).toBe('no-referrer');
    expect(portal?.headers()['x-robots-tag']).toContain('noindex');
    const root = await page.request.get('/', { maxRedirects: 0 });
    expect(root.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
    const scan = await new AxeBuilder({ page: client }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(scan.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical').map(({ id }) => id)).toEqual([]);

    const logoPicker = client.locator('input[type=file]').and(client.getByLabel('Upload Primary logo', { exact: true }));
    await expect(logoPicker).not.toHaveAttribute('accept', /.+/);
    await logoPicker.setInputFiles({ name: 'too-large.txt', mimeType: 'text/plain', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
    await expect(client.getByText(/This slot allows files up to 10 MB/)).toBeVisible();
    const sample = Buffer.from('DropDesk deployment smoke fixture');
    await uploadOne(client, 'Primary logo', { name: 'sample.txt', mimeType: 'text/plain', buffer: sample });
    await expect.poll(() => storageUrls.size).toBeGreaterThan(0);
    await uploadOne(client, 'Brand font', { name: 'multipart.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(9 * 1024 * 1024, 1) });
    await uploadOne(client, 'Logo variant', 'lumen-logo.svg');
    await expect.poll(() => storageUrls.size).toBeGreaterThan(0);
    for (const url of storageUrls) {
      expect(new URL(url).hostname.endsWith('.private.blob.vercel-storage.com')).toBe(true);
      expect((await fetch(url, { redirect: 'manual' })).ok).toBe(false);
    }
    expect((await originalsFor(id, token)).length).toBeGreaterThan(0);
    await page.goto(path);
    await openReview(page, 'Logo variant');
    const logo = page.locator('.slot-card').filter({ has: page.getByRole('button', { name: 'Review Logo variant' }) });
    await expectPreviewFits(logo.locator('.slot-preview img'));
    await expectPreviewFits(page.locator('.review-preview img'));
    await page.setViewportSize({ width: 390, height: 844 });
    await expectPreviewFits(page.getByRole('dialog', { name: 'Logo variant' }).locator('.review-preview img'));
    await page.getByRole('button', { name: 'Enlarge preview of Logo variant' }).click();
    const preview = page.getByRole('dialog', { name: 'File preview' });
    await expectPreviewFits(preview.getByRole('img', { name: 'Preview of Logo variant' }));
    await preview.getByRole('button', { name: 'Close file preview' }).click();
    await page.getByRole('button', { name: 'Close review' }).click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await openReview(page, 'Primary logo');
    const original = await page.request.get((await page.getByRole('link', { name: 'Download this version' }).getAttribute('href'))!);
    expect(original.headers()['content-disposition']).toMatch(/^attachment;/);
    expect(original.headers()['x-content-type-options']).toBe('nosniff');
    expect(await original.body()).toEqual(sample);
    await page.getByRole('button', { name: 'Accept file', exact: true }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('link', { name: 'Download accepted files (ZIP)' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('cafe-lumen-accepted.zip');
    const zip = await fromBufferPromise(await readFile((await download.path())!), { lazyEntries: true });
    const entries: string[] = [];
    for await (const entry of zip.eachEntry()) entries.push(entry.fileName);
    expect(entries).toEqual(['cafe-lumen/primary-logo.txt']);
    await page.getByRole('button', { name: 'Close review' }).click();
    await page.getByRole('button', { name: 'Share request' }).click();
    await page.getByRole('button', { name: 'Revoke link' }).click();
    await expect(page.getByText('Link revoked.', { exact: true })).toBeVisible();
    await client.reload();
    await expect(client.getByRole('heading', { name: 'This link is closed' })).toBeVisible();

    const health = await page.request.get('/api/health');
    expect(health.ok()).toBe(true);
    expect(await health.json()).toMatchObject({ status: 'ok', database: 'reachable' });
    await removeWorkspace(page, workspace);
    signedUp = false;
    expect(await originalsFor(id, token)).toHaveLength(0);
    expect((await page.request.get('/api/cron/sweep', { headers: { authorization: `Bearer ${cron}` } })).status()).toBe(200);
  } finally {
    if (signedUp) await removeWorkspace(page, workspace);
    await context.close();
  }
});

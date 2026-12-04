import { chromium, expect } from '@playwright/test';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const url = process.argv[2] ?? 'http://localhost:4173';
const folder = 'docs/launch';
await mkdir(`${folder}/cover-options`, { recursive: true });
const browser = await chromium.launch();
try {
  if (process.argv[2] === '--design') {
    if (!process.argv[3]) throw new Error('Pass the ImageGen cover source after --design.');
    await renderProductCover(browser, process.argv[3]);
  } else {
    await exportCoverLabOptions(browser, url);
  }
} finally {
  await browser.close();
}

async function exportCoverLabOptions(browser, url) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
  await context.addInitScript(() => localStorage.setItem('coverlab.hintDismissed', '1'));
  const page = await context.newPage();
  await page.goto(url);
  await page.getByRole('tab', { name: 'Templates', exact: true }).click();
  await page.getByRole('button', { name: 'Use Glow headline' }).click();
  await page.getByRole('button', { name: 'Brand kits', exact: true }).click();
  const kit = page.getByRole('dialog', { name: 'Brand kits' });
  await kit.getByRole('button', { name: 'New from this design' }).click();
  await kit.getByLabel('Kit name').fill('DropDesk');
  await kit.getByLabel('Author / brand line').fill('Danial Wajahat');
  await kit.getByRole('button', { name: 'Add a brand colour' }).click();
  await page.getByLabel('HEX colour').fill('#CFD661');
  await page.getByLabel('HEX colour').press('Enter');
  const mark = await sharp('public/brand/mark-on-tile.svg', { density: 288 }).png().toBuffer();
  await kit.getByTestId('kit-logo-input').setInputFiles({ name: 'dropdesk.png', mimeType: 'image/png', buffer: mark });
  await expect(kit.getByRole('img', { name: 'Brand logo' })).toBeVisible();
  await kit.getByRole('button', { name: 'Apply to this design' }).click();
  await page.getByRole('tab', { name: 'Content', exact: true }).click();
  await page.locator('#field-eyebrow').fill('50 Projects Challenge  /  03/50');
  await page.locator('main').click({ position: { x: 4, y: 4 } });
  await page.keyboard.press('4');

  for (const [name, headline, subtitle] of [
    ['clear-place', 'Every file. One clear place.', 'DropDesk · Private file collection for creative agencies'],
    ['scoped-link', 'A link that can only do one thing.', 'DropDesk · Collect the right files in one private place'],
    ['reviewed-version', 'Accept the file you reviewed.', 'DropDesk · One link for client uploads and agency review'],
  ]) {
    await page.locator('#field-title').fill(headline);
    await page.locator('#field-subtitle').fill(subtitle);
    await page.getByTestId('fit-status').filter({ hasText: 'All text fits' }).waitFor({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Export' });
    await dialog.getByRole('radio', { name: '2×' }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download PNG' }).click(),
    ]);
    const path = `${folder}/cover-options/${name}.png`;
    await copyFile(await download.path(), path);
    if (await dialog.isVisible()) await page.keyboard.press('Escape');
  }
  console.log('Exported three DropDesk covers from CoverLab.');
}

async function renderProductCover(browser, design) {
  const png = async (path) => `data:image/png;base64,${(await readFile(path)).toString('base64')}`;
  const [art, request, portal] = await Promise.all([
    png(design), png('docs/qa/screens/1440/request-review.png'), png('docs/qa/screens/1440/client.png'),
  ]);
  for (const [width, height, suffix] of [[1920, 1080, ''], [3840, 2160, '@2x']]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(`<!doctype html><style>
      *{box-sizing:border-box}body{margin:0;overflow:hidden;background:#1b2847}
      .art{width:100vw;height:100vh;display:block}
      .screen{position:absolute;overflow:hidden;border-radius:.8vw}
      .screen img{position:absolute;display:block;max-width:none}
      .agency{left:31.55vw;top:8.79vh;width:65.69vw;height:71.04vh}
      .agency img{width:100%;left:0;top:0}
      .client{left:10.9vw;top:40.27vh;width:29.06vw;height:54.64vh;background:#f7f7f2}
      .client img{width:46.5vw;left:-8.72vw;top:-2.95vh}
    </style><img class="art" alt="" src="${art}">
      <div class="screen agency"><img alt="DropDesk agency review" src="${request}"></div>
      <div class="screen client"><img alt="DropDesk client upload" src="${portal}"></div>`);
    await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
    await page.screenshot({ path: `${folder}/dropdesk-video-cover${suffix}.png`, animations: 'disabled' });
    await page.close();
  }
  console.log('Rendered the redesigned cover with real DropDesk screenshots.');
}

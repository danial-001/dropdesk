import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { fromBufferPromise } from 'yauzl';
import { fixture, removeWorkspace, uploadOne } from '../e2e/support/flows.mjs';
import { click, encodeScene, getDisplayFont, graphics, joinScenes, pause, point, ready, setUpCursor, strip, type } from './demo-capture.mjs';

const origin = new URL(process.env.BASE_URL ?? 'http://localhost:3000');
if (origin.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)) {
  throw new Error('Run the recording against a local DropDesk production build.');
}
const portrait = process.argv[2] === '4x5';
const viewport = portrait ? { width: 1080, height: 1350 } : { width: 1920, height: 1080 };
const folder = resolve('docs/launch');
const output = join(folder, portrait ? 'dropdesk-demo-4x5.mp4' : 'dropdesk-demo.mp4');
await mkdir(folder, { recursive: true });
await mkdir('.data', { recursive: true });
const work = await mkdtemp(resolve('.data', portrait ? 'demo-4x5-' : 'demo-wide-'));
const font = await getDisplayFont();
const mark = await readFile('public/brand/mark-light.svg', 'utf8');
const title = 'Brand kit for Café Lumen';
const workspace = 'Lumen Studio';
const note = 'Please include the monochrome logo.';
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const input = (page, slot) => page.locator('input[type=file]').and(page.getByLabel(`Upload ${slot}`, { exact: true }));
const review = (page, slot) => button(page, `Review ${slot}`);
const browser = await chromium.launch({
  args: ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
});
const context = await browser.newContext({
  baseURL: origin.origin, viewport, deviceScaleFactor: 1, bypassCSP: true,
  acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'],
});
const clientContext = await browser.newContext({ baseURL: origin.origin, viewport, deviceScaleFactor: 1, bypassCSP: true });
const artContext = await browser.newContext({ viewport, deviceScaleFactor: 1 });
await Promise.all([setUpCursor(context), setUpCursor(clientContext)]);
const agency = await context.newPage();
const client = await clientContext.newPage();
const card = await artContext.newPage();
const graphic = await artContext.newPage();
for (const page of [agency, client, card, graphic]) page.setDefaultTimeout(25_000);
const clips = [];
let last;
let signedUp = false;
let step = 'start';

async function scene(key, duration, caption, pages, action = async () => {}) {
  step = key;
  console.log(`Recording ${key}.`);
  const clip = await encodeScene({ pages, work, key, duration, viewport, graphic, font,
    split: pages.length === 2, caption, last, action });
  last = clip.tail;
  clips.push(clip.output);
}

async function openReview(slot) {
  await click(agency, review(agency, slot));
  await agency.getByRole('heading', { name: slot, exact: true }).waitFor();
}

async function accept() {
  await button(agency, 'Accept file').click();
  await agency.locator('.review-panel').getByText('Accepted', { exact: true }).waitFor();
  await button(agency, 'Close review').click();
}

async function still(page, name) {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.getElementById('recording-cursor').style.display = 'none';
  });
  await ready(page);
  await page.screenshot({ path: join(folder, name), animations: 'disabled' });
  await page.evaluate(() => { document.getElementById('recording-cursor').style.display = ''; });
}

async function showCard(end) {
  await graphics(card, font, viewport, `<main><div class="index">50 PROJECTS CHALLENGE <strong>03/50</strong></div>
    <div class="logo">${mark}<span>drop<em>desk</em></span></div>
    ${end ? `<h1>Collect. Review. Deliver.</h1><p>Each link can only fill its own slots.<br>You can only accept the version you reviewed.</p>
      <div class="urls"><span>dropdesk-danialwajahat.vercel.app</span><span>github.com/danial-001/dropdesk</span></div>`
    : '<h1>Ask for every file once.</h1><p>Private file collection for creative agencies.</p>'}
    </main>`, `
    body{background:radial-gradient(ellipse at 86% 11%,#324E90 0%,transparent 57%),#1B2847}
    main{width:min(100% - 144px, 1320px);height:${viewport.height}px;margin:auto;display:flex;flex-direction:column;justify-content:center;align-items:flex-start}
    .index{position:absolute;top:78px;display:flex;gap:18px;align-items:center;letter-spacing:.12em;color:#d4ddf1;font-size:20px}
    .index strong{background:#CFD661;color:#1B2847;border-radius:8px;padding:7px 11px;letter-spacing:.07em}
    .logo{display:flex;gap:12px;align-items:center;font-size:${portrait ? 60 : 68}px;letter-spacing:-.06em;font-weight:800}
    .logo svg{width:86px;height:86px;overflow:visible}.logo em{font-style:normal;color:#CFD661}
    .logo path:first-child{transform:translateY(-42px);opacity:0}
    .drop .logo path:first-child{animation:drop 800ms cubic-bezier(.2,.85,.23,1) forwards}
    @keyframes drop{0%{opacity:0;transform:translateY(-42px)}80%{opacity:1;transform:translateY(3px)}100%{opacity:1;transform:none}}
    h1{font-weight:800;margin:34px 0 15px;font-size:${portrait ? 92 : 108}px;line-height:.96;letter-spacing:-.06em;max-width:1000px}
    p{font-weight:500;margin:0;color:#e1e8f7;font-size:${portrait ? 33 : 39}px;line-height:1.38}
    .urls{display:flex;flex-direction:column;align-items:flex-start;gap:14px;margin-top:48px;color:#CFD661;font-size:30px}
  `);
}

try {
  await showCard(false);
  await scene('00-title', 3, null, [card], async () => {
    await card.locator('main').evaluate((el) => el.classList.add('drop'));
    await pause(900);
  });

  await agency.goto('/signup');
  await scene('01-sign-up', 6, 'An agency signs up in seconds', [agency], async () => {
    await type(agency, agency.getByLabel('Full name'), 'Isabel Moreno');
    await type(agency, agency.getByLabel('Workspace name'), workspace);
    const email = portrait ? 'isabel.moreno+mobile@example.com' : 'isabel.moreno@example.com';
    await type(agency, agency.getByLabel('Email'), email, true);
    await agency.getByLabel('Password').fill(randomUUID());
    await click(agency, button(agency, 'Create account'));
    await agency.waitForURL((url) => url.pathname === '/overview');
    signedUp = true;
  });

  await agency.goto('/requests/new');
  await scene('02-request', 10, 'Name every file you need, once', [agency], async () => {
    const kit = agency.getByLabel('Start from a brand kit');
    await point(agency, kit);
    await kit.selectOption({ label: 'Brand kit' });
    await type(agency, agency.getByLabel('Request title'), title);
    await type(agency, agency.getByLabel('Client name', { exact: true }), 'Café Lumen');
    await type(agency, agency.getByLabel('Contact name'), 'John Doe');
    await type(agency, agency.getByLabel('Message to your client'), 'Everything needed to bring the brand to life.', true);
    await agency.getByLabel('Client logo').setInputFiles(fixture('lumen-logo.png'));
    await point(agency, agency.getByLabel('Brand colour'));
    await click(agency, button(agency, 'Create request'));
    await agency.getByRole('heading', { name: title, exact: true }).waitFor();
  });
  const request = new URL(agency.url()).pathname;
  let link;
  await scene('03-share', 6, 'One private link. It expires.', [agency], async () => {
    await click(agency, button(agency, 'Share request'));
    await point(agency, agency.getByLabel('Link expiry in days'));
    await click(agency, button(agency, 'Create private link'));
    await agency.getByRole('textbox', { name: 'Private link' }).waitFor();
    link = await agency.getByRole('textbox', { name: 'Private link' }).inputValue();
    await click(agency, button(agency, 'Copy link'));
    await agency.getByText('Link copied.', { exact: true }).waitFor();
  });
  await button(agency, 'Close share dialog').click();
  await client.goto(link);
  await client.getByRole('heading', { name: 'Upload your files' }).waitFor();
  await scene('04-client', 12, 'Your client sees their own brand', [agency, client], async () => {
    await point(client, button(client, 'Upload files'));
    await client.getByLabel('Choose multiple files').setInputFiles([
      fixture('lumen-logo.svg'), fixture('palette.pdf'), fixture('products.zip'),
    ]);
    const assign = client.getByRole('dialog', { name: 'Assign files to slots' });
    await assign.waitFor();
    await assign.getByLabel('palette.pdf').selectOption({ label: 'Colour guide' });
    await click(client, button(client, 'Start uploads'));
    await expect(client.getByText('Upload complete', { exact: true })).toHaveCount(3);
    await agency.reload();
    await agency.getByText('3 of 10 received', { exact: true }).waitFor();
    await point(agency, agency.getByText('3 of 10 received', { exact: true }));
  });

  await scene('05-slot-size', 7, 'Any format, with a limit per slot', [client], async () => {
    await point(client, button(client, 'Upload Signed contract').first());
    await input(client, 'Signed contract').setInputFiles({
      name: 'large-draft.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(25 * 1024 * 1024 + 1),
    });
    await client.getByText(/This slot allows files up to 25 MB/).waitFor();
    await pause(1150);
    await uploadOne(client, 'Signed contract', 'signed-contract.pdf');
  });

  await uploadOne(client, 'Brand guide', 'brand-guide.pdf');
  await agency.goto(request);
  await scene('06-send-back', 8, 'Review one file at a time', [agency, client], async () => {
    await openReview('Brand guide');
    await click(agency, button(agency, 'Request changes'));
    await type(agency, agency.getByLabel('What should change?'), note);
    await click(agency, button(agency, 'Send change request'));
    await client.reload();
    await point(client, client.getByText(note, { exact: true }));
  });
  if (await button(agency, 'Close review').isVisible()) await button(agency, 'Close review').click();
  if (!portrait) {
    await still(agency, 'screenshot-request.png');
    await still(client, 'screenshot-client.png');
  }

  await scene('07a-replace', 5, 'Meanwhile, John replaces the logo…', [agency, client], async () => {
    await openReview('Primary logo');
    await button(agency, /Version 1/).waitFor();
    await point(client, button(client, 'Replace Primary logo').first());
    await uploadOne(client, 'Primary logo', 'logo-dark.svg');
  });
  await scene('07b-version', 6, 'Accept asks you to review version 2', [agency, client], async () => {
    await click(agency, button(agency, 'Accept file'));
    await agency.getByText(/replaced this file\. Review version 2 before accepting/).waitFor();
    await pause(900);
    await click(agency, button(agency, 'Show version 2'));
    await button(agency, /Version 2/).waitFor();
    await click(agency, button(agency, 'Accept file'));
    await agency.locator('.review-panel').getByText('Accepted', { exact: true }).waitFor();
  });
  await button(agency, 'Close review').click();

  // Stage the remaining files through the same client picker before revocation.
  await uploadOne(client, 'Brand guide', 'brand-guide.pdf');
  const brandFont = Buffer.from(font, 'base64');
  await input(client, 'Brand font').setInputFiles({ name: 'bricolage-grotesque.woff2', mimeType: 'font/woff2', buffer: brandFont });
  await client.getByText('bricolage-grotesque.woff2', { exact: true }).waitFor();
  for (const [slot, name] of [
    ['Logo variant', 'logo-dark.svg'], ['Copy deck', 'copy-deck.pdf'], ['Team photos', 'team.zip'], ['Icon set', 'icons.svg'],
  ]) await uploadOne(client, slot, name);
  await agency.goto(request);
  for (const slot of ['Brand font', 'Signed contract', 'Colour guide', 'Product photos', 'Logo variant', 'Brand guide', 'Copy deck', 'Team photos', 'Icon set']) {
    await review(agency, slot).click();
    await accept();
  }

  await agency.evaluate(() => window.scrollTo(0, 0));
  await scene('08-revoke', 7, 'Revoke the link and it closes immediately', [agency, client], async () => {
    await click(agency, button(agency, 'Share request'));
    await click(agency, button(agency, 'Revoke link'));
    await agency.getByText('Link revoked.', { exact: true }).waitFor();
    await input(client, 'Copy deck').setInputFiles(fixture('copy-deck.pdf'));
    await client.getByRole('heading', { name: 'This link is closed' }).waitFor();
    await button(agency, 'Close share dialog').click();
  });

  await scene('09-zip', 8, 'Collect. Review. Deliver.', [agency], async () => {
    await agency.getByText('10 of 10 received', { exact: true }).waitFor();
    await agency.getByText('10 accepted', { exact: true }).waitFor();
    await point(agency, agency.getByText('10 of 10 received', { exact: true }));
    const downloadLink = agency.getByRole('link', { name: 'Download accepted files (ZIP)' });
    const [download] = await Promise.all([
      agency.waitForEvent('download'), click(agency, downloadLink),
    ]);
    const zip = await fromBufferPromise(await readFile(await download.path()), { lazyEntries: true });
    const entries = [];
    for await (const entry of zip.eachEntry()) entries.push(entry.fileName);
    if (entries.length !== 10) throw new Error('Expected ten accepted files in the archive.');
    await agency.evaluate(({ filename, entries }) => {
      const box = document.createElement('aside');
      box.style.cssText = 'position:fixed;top:50%;right:76px;transform:translateY(-48%);padding:27px 36px;background:#fff;border:1px solid #d9dbe0;border-radius:20px;box-shadow:0 18px 70px #1b284740;z-index:9999;min-width:420px';
      const header = document.createElement('h2');
      header.textContent = filename;
      const list = document.createElement('ol');
      list.style.cssText = 'padding:5px 0 0 26px;margin:0;color:#324e90;font:500 17px/1.75 var(--font-mono-ui),monospace';
      for (const path of entries) {
        const item = document.createElement('li');
        item.textContent = path;
        list.append(item);
      }
      box.append(header, list);
      document.body.append(box);
      box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, fill: 'both' });
    }, { filename: download.suggestedFilename(), entries });
    await pause(1700);
  });

  await showCard(true);
  await card.locator('main').evaluate((el) => el.classList.add('drop'));
  await scene('10-end-card', 6, null, [card], async () => await pause(1100));
  await joinScenes(work, clips, output);
  console.log(`Created ${portrait ? '4:5' : '16:9'} DropDesk demo.`);
} catch (error) {
  console.error(`Recording stopped at ${step}. ${strip(error.stderr ?? error.message)}`);
  process.exitCode = 1;
} finally {
  if (signedUp) await removeWorkspace(agency, workspace).catch(() => {
    console.error('The local recording workspace requires cleanup.');
    process.exitCode = 1;
  });
  await browser.close();
}

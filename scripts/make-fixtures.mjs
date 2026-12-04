import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { ZipFile } from 'yazl';

const folder = new URL('../e2e/fixtures/cafe-lumen/', import.meta.url);
await mkdir(folder, { recursive: true });
const save = (name, value) => writeFile(new URL(name, folder), value);
const leaf = '<path d="M78 108c0-35 16-53 47-58-1 30-17 55-47 58Zm0 0c-21 0-41-13-47-40 28 0 43 13 47 40Zm0 0v25" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>';
const svg = (content, dark = false) => `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270" color="${dark ? '#0e5552' : '#fbfdd8'}"><rect width="480" height="270" rx="18" fill="${dark ? '#fbfdd8' : '#0e5552'}"/>${content}</svg>`;
const wordmark = `<g transform="translate(32,44)">${leaf}<text x="143" y="82" fill="currentColor" font-family="Georgia, serif" font-size="55" font-weight="700">Café</text><text x="143" y="142" fill="currentColor" font-family="Georgia, serif" font-size="55" font-weight="700">Lumen</text></g>`;
const logo = Buffer.from(svg(wordmark));
const iconSet = svg(`${leaf}<path d="M190 75h62v32a31 31 0 0 1-62 0Zm62 4h11a14 14 0 0 1 0 28h-11m-74 35h86m47-65 17-23h57l18 23v64h-92Zm0 3h92m-58 61v-32h23v32" stroke="currentColor" stroke-width="5" fill="none" stroke-linejoin="round"/>`, true);

function pdf(title, lines, accent = '0.054 0.33 0.32') {
  const literal = (value) => value.replace(/[()\\]/g, '\\$&');
  const content = [
    `${accent} rg 0 520 540 200 re f`,
    `1 1 1 rg BT /F1 34 Tf 46 619 Td (Cafe Lumen) Tj ET`,
    `1 1 1 rg BT /F1 23 Tf 46 566 Td (${literal(title)}) Tj ET`,
    ...lines.map((line, index) => `0.12 0.16 0.26 rg BT /F1 14 Tf 46 ${474 - index * 26} Td (${literal(line)}) Tj ET`),
  ].join('\n');
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 540 720] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`];
  let output = '%PDF-1.7\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(output));
    output += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  output += `xref\n0 ${offsets.length}\n0000000000 65535 f \n` +
    offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('') +
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${offsets.at(-1) + Buffer.byteLength(`${objects.length} 0 obj\n${objects.at(-1)}\nendobj\n`)}\n%%EOF\n`;
  return Buffer.from(output);
}

async function zip(entries) {
  const archive = new ZipFile();
  for (const [name, value] of entries) archive.addBuffer(Buffer.from(value), name, { mtime: new Date('2026-01-01T00:00:00Z') });
  archive.end();
  return Buffer.concat(await /** @type {Readable} */ (archive.outputStream).toArray());
}

const png = await sharp(logo).png().toBuffer();
// The source photographs are kept locally so ordinary test runs need no network.
const latte = await readFile(new URL('latte.jpg', folder));
const barista = await readFile(new URL('barista.jpg', folder));
await Promise.all([
  save('lumen-logo.svg', logo),
  save('logo-dark.svg', svg(wordmark, true)),
  save('lumen-logo.png', png),
  save('lumen-logo.jpg', await sharp(logo).jpeg().toBuffer()),
  save('lumen-logo.webp', await sharp(logo).webp().toBuffer()),
  save('icons.svg', iconSet),
  save('palette.pdf', pdf('Colour guide', ['Lumen green  #0E5552', 'Warm cream   #FBFDD8', 'Ink          #1F2A44'])),
  save('brand-guide.pdf', pdf('Brand guide', ['A warm welcome. A quiet place for good coffee.', 'Use the leaf and wordmark together on the primary lockup.', 'Allow enough space around both forms of the logo.'])),
  save('signed-contract.pdf', pdf('Signed project agreement', ['Sample agreement for the fictional Cafe Lumen project.', 'Agency: Lumen Studio', 'Client contact: John Doe', 'Approved for this demonstration.'])),
  save('copy-deck.pdf', pdf('Copy deck', ['A good day begins here.', 'Coffee, conversation and a place to pause.'])),
  save('renamed-png.pdf', png),
  save('products.zip', await zip([['latte.jpg', latte], ['lumen-label.png', png]])),
  save('team.zip', await zip([['barista.jpg', barista]])),
]);

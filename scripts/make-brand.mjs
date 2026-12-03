import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const directory = new URL('../public/brand/', import.meta.url);
const tile = await readFile(new URL('mark-on-tile.svg', directory));
const png = await sharp(tile).resize(64, 64).png().toBuffer();
const header = Buffer.from('00000100010040400000010020000000000016000000', 'hex');
header.writeUInt32LE(png.length, 14);
const lockup = await readFile(new URL('lockup-dark.svg', directory));
const logo = lockup.toString().slice(lockup.toString().indexOf('>', lockup.toString().indexOf('<svg')) + 1).replace('</svg>', '');
const og = `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, sans-serif">
<defs><radialGradient id="glow" cx="1" cy="1" r=".85"><stop stop-color="#324E90"/><stop offset="1" stop-color="#1B2847"/></radialGradient></defs>
<rect width="1200" height="630" fill="url(#glow)"/>
<g transform="translate(65,60) scale(1.5)">${logo}</g>
<text x="82" y="310" fill="#FFFFFF" font-size="88" font-weight="800">Every file.</text>
<text x="82" y="408" fill="#FFFFFF" font-size="88" font-weight="800">One clear place.</text>
<rect x="86" y="471" width="72" height="5" rx="2.5" fill="#CFD661"/>
<text x="84" y="544" fill="#FFFFFF" font-size="32">A calmer handoff for creative teams.</text>
</svg>`;
await Promise.all([
  writeFile(new URL('favicon.ico', directory), Buffer.concat([header, png])),
  sharp(tile).resize(180, 180).png().toFile(new URL('apple-touch-icon.png', directory).pathname.replace(/^\/(?=[A-Z]:)/i, '').replaceAll('%20', ' ')),
  writeFile(new URL('open-graph.png', directory), await sharp(Buffer.from(og)).png().toBuffer()),
]);

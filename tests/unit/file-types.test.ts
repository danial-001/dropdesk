import { Readable } from 'node:stream';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { ZipFile } from 'yazl';
import { sniff } from '@/server/files/sniff';
import { rasterPreview } from '@/server/files/thumbnails';

const logo = (content: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80">${content}</svg>`);

it.each(['png', 'jpeg', 'webp'] as const)('detects a real %s from bytes', async (format) => {
  const data = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#324E90' } }).toFormat(format).toBuffer();
  expect(await sniff(data, ['PDF'])).toBe(format.toUpperCase());
});

it('detects and rasterizes a plain svg without serving the original', async () => {
  const vector = logo('<rect width="80" height="80" fill="#324E90"/>');
  expect(await sniff(vector, ['SVG'])).toBe('SVG');
  const result = await rasterPreview(vector, 'SVG');
  expect(result?.webp.toString('ascii', 8, 12)).toBe('WEBP');
  expect(result?.width).toBe(80);
});

it.each([
  '<script/>', '<g onload=""/>', '<foreignObject/>', '<use href="https://example.com/asset.svg#logo"/>',
  '<use href="javascript:"/>', '<rect style="fill:#000"/>',
])('rejects SVG active-content markup %s', async (element) => {
  expect(await sniff(logo(element), ['SVG'])).toBeNull();
});

it.each([
  ['255044462d312e37', 'PDF'], ['774f4632', 'WOFF2'], ['774f4646', 'WOFF'],
  ['4f54544f', 'OTF'], ['00010000', 'TTF'], ['000000186674797068656963000000006d69663168656963', 'HEIF'],
  ['4d5a000000000000', null], ['7f454c46', null], ['cafebabe', null],
] as const)('matches the format signature %s', async (hex, type) => {
  expect(await sniff(Buffer.from(hex, 'hex'), [])).toBe(type);
});

it('distinguishes a Word container by its manifest and part', async () => {
  const zip = new ZipFile();
  zip.addBuffer(Buffer.from('<Types><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'), '[Content_Types].xml');
  zip.addBuffer(Buffer.from('<document/>'), 'word/document.xml');
  zip.end();
  const bytes = await (zip.outputStream as Readable).toArray().then((chunks) => Buffer.concat(chunks));
  expect(await sniff(bytes, ['DOCX'])).toBe('DOCX');
  expect(await sniff(bytes, ['ZIP'])).toBe('ZIP');
});
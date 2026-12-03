import { SaxesParser } from 'saxes';
import { fromBufferPromise, type Entry, type ZipFile } from 'yauzl';
import type { FileType } from '@/domain/slots';
import { safeSvg } from './svg-safety';

const formats = {
  DOCX: ['/word/document.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'],
  XLSX: ['/xl/workbook.xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'],
  PPTX: ['/ppt/presentation.xml', 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml'],
} as const;
const manifestLimit = 64 * 1024;

function contentTypeXml(archive: ZipFile, entry: Entry) {
  return new Promise<string>((resolve, reject) => {
    if (entry.uncompressedSize > manifestLimit || entry.isEncrypted()) return resolve('');
    archive.openReadStream(entry, (error, input) => {
      if (error) return reject(error);
      const chunks: Buffer[] = [];
      let size = 0;
      input.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > manifestLimit) input.destroy(new Error('Manifest exceeds limit'));
        else chunks.push(chunk);
      });
      input.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      input.on('error', reject);
    });
  });
}

async function inspectZip(data: Buffer, allowed: readonly FileType[]): Promise<FileType | null> {
  const zip = await fromBufferPromise(data, { lazyEntries: true, autoClose: false });
  try {
    if (!allowed.some((type) => type in formats) || zip.entryCount > 1500) return 'ZIP';
    const entries = new Set<string>();
    let manifest: Entry | undefined;
    for await (const entry of zip.eachEntry()) {
      entries.add(entry.fileName);
      if (entry.fileName === '[Content_Types].xml') manifest = entry;
    }
    if (!manifest) return 'ZIP';
    const xml = await contentTypeXml(zip, manifest);
    const types = new Map<string, string>();
    let valid = true;
    const parser = new SaxesParser();
    parser.on('error', () => { valid = false; });
    parser.on('doctype', () => { valid = false; });
    parser.on('opentag', ({ name, attributes }) => {
      if (name === 'Override' && attributes.PartName && attributes.ContentType) {
        types.set(attributes.PartName, attributes.ContentType);
      }
    });
    parser.write(xml).close();
    if (!valid) return 'ZIP';
    for (const type of Object.keys(formats) as (keyof typeof formats)[]) {
      const [part, mime] = formats[type];
      if (entries.has(part.slice(1)) && types.get(part) === mime) return type;
    }
    return 'ZIP';
  } finally {
    zip.close();
  }
}

function isHeif(data: Buffer) {
  if (data.length < 16 || data.toString('ascii', 4, 8) !== 'ftyp') return false;
  const end = Math.min(data.readUInt32BE(0), data.length, 512);
  if (end < 16) return false;
  const brands = [data.toString('ascii', 8, 12)];
  for (let i = 16; i + 4 <= end; i += 4) brands.push(data.toString('ascii', i, i + 4));
  return !brands.some((brand) => brand === 'avif' || brand === 'avis') &&
    brands.some((brand) => ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand));
}

export async function sniff(data: Buffer, allowed: readonly FileType[]): Promise<FileType | null> {
  const first = data.subarray(0, 65_536);
  const ascii = first.toString('latin1');
  const signature = data.subarray(0, 8).toString('hex');
  if (signature === '89504e470d0a1a0a') return 'PNG';
  if (signature.startsWith('ffd8ff')) return 'JPEG';
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return 'WEBP';
  if (isHeif(first)) return 'HEIF';
  if (ascii.startsWith('wOF2')) return 'WOFF2';
  if (ascii.startsWith('wOFF')) return 'WOFF';
  if (ascii.startsWith('OTTO')) return 'OTF';
  if (signature.startsWith('00010000')) return 'TTF';
  if (/^%!PS-Adobe-\d\.\d EPSF-\d\.\d/.test(ascii)) return 'EPS';
  if (/^%PDF-\d\.\d/.test(ascii)) {
    return /Adobe Illustrator|\/AIPrivateData/.test(ascii) && allowed.includes('AI') ? 'AI' : 'PDF';
  }
  if (signature.startsWith('504b0304') || signature.startsWith('504b0506')) {
    return inspectZip(data, allowed).catch(() => null);
  }
  if (/^\uFEFF?\s*</u.test(first.toString('utf8')) && safeSvg(data)) return 'SVG';
  return null;
}
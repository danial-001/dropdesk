import { SaxesParser } from 'saxes';

const namespace = 'http://www.w3.org/2000/svg';
const banned = new Set(['script', 'foreignobject', 'iframe', 'object', 'embed', 'link', 'style', 'image', 'a', 'set', 'animate', 'animatemotion', 'animatetransform']);
const localUrl = /^url\(\s*['"]?#[A-Za-z_][\w:.-]*['"]?\s*\)$/i;

export function safeSvg(bytes: Uint8Array) {
  let root = false;
  let safe = true;
  const reject = () => { safe = false; };
  const parser = new SaxesParser({ xmlns: true });
  parser.on('error', reject);
  parser.on('doctype', reject);
  parser.on('processinginstruction', reject);
  parser.on('opentag', (tag) => {
    if (!root) {
      root = tag.local === 'svg' && (tag.uri === namespace || tag.uri === '');
      if (!root) reject();
    }
    if (tag.uri !== namespace && tag.uri !== '') reject();
    if (banned.has(tag.local.toLowerCase())) reject();
    for (const attribute of Object.values(tag.attributes)) {
      const name = attribute.local.toLowerCase();
      const value = attribute.value.trim();
      if (attribute.uri === 'http://www.w3.org/2000/xmlns/') continue;
      if (name.startsWith('on') || name === 'base' || name === 'style') reject();
      if (name === 'href' && !/^#[A-Za-z_][\w:.-]*$/.test(value)) reject();
      if (/javascript\s*:|@import|\\/i.test(value)) reject();
      if (/url\s*\(/i.test(value) && !localUrl.test(value)) reject();
    }
  });
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    parser.write(text).close();
    return root && safe;
  } catch {
    return false;
  }
}
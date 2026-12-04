import type { FileType, KnownFileType } from '@/domain/slots';

const extensions: Record<KnownFileType, string> = {
  SVG: 'svg', PDF: 'pdf', EPS: 'eps', AI: 'ai', PNG: 'png', JPEG: 'jpg', WEBP: 'webp',
  HEIF: 'heic', DOCX: 'docx', XLSX: 'xlsx', PPTX: 'pptx', WOFF2: 'woff2', WOFF: 'woff',
  OTF: 'otf', TTF: 'ttf', ZIP: 'zip',
};

export function slug(value: string, fallback = 'file') {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || fallback;
}

export function originalName(value: string) {
  return value.split(/[/\\]/).pop()?.replace(/[\p{Cc}\p{Cf}\p{Cs}]/gu, '').trim().slice(0, 200).toWellFormed() || 'file';
}

export function cleanFileName(label: string, type: FileType, uploadedName = '') {
  if (type !== 'OTHER') return `${slug(label)}.${extensions[type]}`;
  const name = originalName(uploadedName);
  const extension = name.match(/^[^.].*?(\.(?:tar\.)?[a-z0-9]{1,16})$/i)?.[1].toLowerCase() ?? '';
  return slug(label) + extension;
}

export function uniqueName(name: string, used: Set<string>) {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let unique = name;
  for (let suffix = 2; used.has(unique); suffix++) unique = `${base}-${suffix}${extension}`;
  used.add(unique);
  return unique;
}

export function attachment(name: string) {
  const safe = originalName(name);
  const unicode = encodeURIComponent(safe).replace(/['()*]/g, (char) => '%' + char.charCodeAt(0).toString(16));
  const fallback = safe.replace(/[^a-z0-9_. -]/gi, '_').replace(/^\.+/, '') || 'file';
  return `attachment; filename="${fallback}"; filename*=UTF-8''${unicode}`;
}

import sharp from 'sharp';
import { DomainError } from '@/domain/errors';
import type { FileType } from '@/domain/slots';

const previewTypes = new Set<FileType>(['SVG', 'PNG', 'JPEG', 'WEBP', 'HEIF']);

export async function rasterPreview(bytes: Buffer, type: FileType, width = 480) {
  if (!previewTypes.has(type)) return null;
  try {
    const image = sharp(bytes, { limitInputPixels: 32_000_000, failOn: 'error' });
    const { width: originalWidth, height: originalHeight, autoOrient } = await image.metadata();
    const webp = await image.autoOrient().resize(width, width, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    return { webp, width: autoOrient?.width ?? originalWidth, height: autoOrient?.height ?? originalHeight };
  } catch {
    if (type === 'HEIF') return null;
    throw new DomainError('FILE_TYPE', 'That image could not be opened. Try exporting it again.');
  }
}
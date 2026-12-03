import { z } from 'zod';
import { DomainError } from './errors';
import { MiB } from './limits';

export const slotStates = ['MISSING', 'UPLOADED', 'NEEDS_CHANGES', 'ACCEPTED'] as const;
export type SlotState = (typeof slotStates)[number];

export const kinds = ['LOGO', 'IMAGE', 'DOCUMENT', 'FONT', 'ARCHIVE'] as const;
export type SlotKind = (typeof kinds)[number];

export const fileTypes = [
  'SVG', 'PDF', 'EPS', 'AI', 'PNG', 'JPEG', 'WEBP', 'HEIF', 'DOCX', 'XLSX', 'PPTX',
  'WOFF2', 'WOFF', 'OTF', 'TTF', 'ZIP',
] as const;
export type FileType = (typeof fileTypes)[number];

export const kindInfo: Record<SlotKind, { label: string; types: readonly FileType[]; limit: number }> = {
  LOGO: { label: 'Logo / vector', types: ['SVG', 'PDF', 'EPS', 'AI'], limit: 10 * MiB },
  IMAGE: { label: 'Image', types: ['PNG', 'JPEG', 'WEBP', 'HEIF'], limit: 25 * MiB },
  DOCUMENT: { label: 'Document', types: ['PDF', 'DOCX', 'XLSX', 'PPTX'], limit: 25 * MiB },
  FONT: { label: 'Font', types: ['WOFF2', 'WOFF', 'OTF', 'TTF'], limit: 10 * MiB },
  ARCHIVE: { label: 'Archive', types: ['ZIP'], limit: 50 * MiB },
};

export const slotInput = z.object({
  id: z.uuid().optional(),
  label: z.string().trim().min(1).max(80),
  hint: z.string().trim().max(240),
  kind: z.enum(kinds),
  allowedTypes: z.array(z.enum(fileTypes)).min(1).max(fileTypes.length),
  maxBytes: z.number().int().min(1).max(50 * MiB),
  required: z.boolean(),
}).refine(({ kind, allowedTypes }) =>
  new Set(allowedTypes).size === allowedTypes.length &&
  allowedTypes.every((type) => kindInfo[kind].types.includes(type)),
  { message: 'Choose file types that match the slot kind', path: ['allowedTypes'] },
);
export type SlotInput = z.infer<typeof slotInput>;

export function canUpload(state: SlotState) {
  return state !== 'ACCEPTED';
}

export function transition(state: SlotState, action: 'upload' | 'accept' | 'requestChanges') {
  if (action === 'upload') {
    if (!canUpload(state)) throw new DomainError('SLOT_LOCKED');
    return 'UPLOADED';
  }
  if (state !== 'UPLOADED') throw new DomainError('ALREADY_REVIEWED');
  return action === 'accept' ? 'ACCEPTED' : 'NEEDS_CHANGES';
}

export function progress(slots: readonly { state: SlotState }[]) {
  const counts = { MISSING: 0, UPLOADED: 0, ACCEPTED: 0, NEEDS_CHANGES: 0 };
  for (const slot of slots) counts[slot.state]++;
  return { ...counts, received: slots.length - counts.MISSING, total: slots.length };
}
import { z } from 'zod';
import { DomainError } from '@/domain/errors';
import { kinds, slotStates } from '@/domain/slots';
import { idInput, parse } from '@/domain/validation';
import { db } from '@/server/db/client';
import { liveRequestScope } from '@/server/db/scope';
import { attachment, cleanFileName, slug, uniqueName } from '@/server/files/names';
import { streamZip } from '@/server/files/zip';
import { assertCan, type Actor } from '@/server/policies';
import { storage } from '@/server/storage';
import type { FileStorage } from '@/server/storage/types';
import { assertFreshLink } from './links';

const safetyHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};
const filters = z.object({
  search: z.string().trim().max(120).optional(),
  kind: z.enum(kinds).optional(),
  state: z.enum(slotStates).optional(),
});

export function listFiles(actor: Actor, input: unknown = {}) {
  assertCan(actor, 'file:read', { workspaceId: actor.workspaceId });
  const { search, kind, state } = parse(filters, input);
  return db.slot.findMany({
    where: {
      request: { workspaceId: actor.workspaceId }, currentVersionId: { not: null }, kind, state,
      ...(search ? { OR: [
        { label: { contains: search, mode: 'insensitive' } },
        { request: { clientName: { contains: search, mode: 'insensitive' } } },
        { currentVersion: { originalName: { contains: search, mode: 'insensitive' } } },
      ] } : {}),
    },
    select: {
      id: true, label: true, state: true, kind: true, requestId: true,
      request: { select: { clientName: true } },
      currentVersion: { select: { id: true, originalName: true, bytes: true, detectedType: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });
}

export async function originalFile(actor: Actor, inputId: unknown, files: FileStorage = storage) {
  const id = parse(idInput, inputId);
  assertCan(actor, 'file:read', { workspaceId: actor.workspaceId });
  const version = await db.fileVersion.findFirst({
    where: { id, slot: { request: { workspaceId: actor.workspaceId } } },
    select: { storageKey: true, cleanName: true },
  });
  if (!version) throw new DomainError('NOT_FOUND');
  const stored = await files.get(version.storageKey);
  if (!stored) throw new DomainError('NOT_FOUND');
  return {
    stream: stored.stream,
    headers: {
      ...safetyHeaders, 'Content-Type': 'application/octet-stream',
      'Content-Length': String(stored.size), 'Content-Disposition': attachment(version.cleanName),
    },
  };
}

export async function thumbnail(actor: Actor, inputId: unknown, files: FileStorage = storage) {
  const id = parse(idInput, inputId);
  assertCan(actor, 'preview:read', { workspaceId: actor.workspaceId, requestId: actor.kind === 'link' ? actor.requestId : undefined });
  if (actor.kind === 'link') await assertFreshLink(db, actor);
  const version = await db.fileVersion.findFirst({
    where: { id, slot: { request: liveRequestScope(actor), ...(actor.kind === 'link' ? { currentVersionId: id } : {}) } },
    select: { thumbnailKey: true },
  });
  if (!version?.thumbnailKey) throw new DomainError('NOT_FOUND');
  const stored = await files.get(version.thumbnailKey);
  if (!stored) throw new DomainError('NOT_FOUND');
  return { stream: stored.stream, headers: { ...safetyHeaders, 'Content-Type': 'image/webp', 'Content-Length': String(stored.size) } };
}

export async function acceptedZip(actor: Actor, inputId: unknown, files: FileStorage = storage) {
  const id = parse(idInput, inputId);
  assertCan(actor, 'file:read', { workspaceId: actor.workspaceId, requestId: id });
  const request = await db.request.findFirst({
    where: { id, workspaceId: actor.workspaceId },
    select: { clientName: true, slots: {
      where: { state: 'ACCEPTED', acceptedVersionId: { not: null } },
      select: { label: true, acceptedVersion: { select: { storageKey: true, detectedType: true, originalName: true } } },
      orderBy: { position: 'asc' },
    } },
  });
  if (!request) throw new DomainError('NOT_FOUND');
  const folder = slug(request.clientName, 'client');
  const used = new Set<string>();
  const entries = request.slots.flatMap(({ label, acceptedVersion }) => acceptedVersion ? [{
    key: acceptedVersion.storageKey,
    name: `${folder}/${uniqueName(cleanFileName(label, acceptedVersion.detectedType, acceptedVersion.originalName), used)}`,
  }] : []);
  if (!entries.length) throw new DomainError('NOT_FOUND', 'There are no accepted files to download.');
  return {
    stream: streamZip(files, entries),
    headers: { ...safetyHeaders, 'Content-Type': 'application/zip', 'Content-Disposition': attachment(`${folder}-accepted.zip`) },
  };
}

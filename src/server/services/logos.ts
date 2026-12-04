import { randomUUID } from 'node:crypto';
import { DomainError } from '@/domain/errors';
import { MiB } from '@/domain/limits';
import { idInput, parse } from '@/domain/validation';
import { db } from '@/server/db/client';
import { lockWorkspace, requestScope } from '@/server/db/scope';
import { sniff } from '@/server/files/sniff';
import { rasterPreview } from '@/server/files/thumbnails';
import { log } from '@/server/log';
import { assertCan, memberOnly, type Actor } from '@/server/policies';
import { storage } from '@/server/storage';
import type { FileStorage } from '@/server/storage/types';
import { assertFreshLink } from './links';
import { removeQueued, scheduleRemoval } from './storage-cleanup';
import { enforceQuota } from './uploads';

const logoFormats = ['PNG', 'JPEG', 'WEBP', 'SVG'] as const;

export async function saveLogo(actor: Actor, inputId: unknown, file: File | null, files: FileStorage = storage) {
  memberOnly(actor);
  const requestId = inputId == null ? null : parse(idInput, inputId);
  assertCan(actor, requestId ? 'request:write' : 'workspace:write', { workspaceId: actor.workspaceId, requestId: requestId ?? undefined });
  if (file && (file.size < 1 || file.size > 2 * MiB)) throw new DomainError('FILE_SIZE', 'Choose a logo up to 2 MB.');
  const bytes = file ? Buffer.from(await file.arrayBuffer()) : null;
  const type = bytes ? await sniff(bytes, logoFormats) : null;
  if (file && (!type || !logoFormats.some((format) => format === type))) {
    throw new DomainError('FILE_TYPE', 'Choose a PNG, JPEG, WebP or SVG for the logo.');
  }
  const preview = bytes && type ? await rasterPreview(bytes, type, 256) : null;
  if (file && !preview) throw new DomainError('FILE_TYPE', 'That logo could not be opened. Try exporting it again.');
  const key = preview ? `logos/${actor.workspaceId}/${randomUUID()}.webp` : null;
  try {
    const removed = await db.$transaction(async (tx) => {
      await lockWorkspace(tx, actor.workspaceId);
      const request = requestId ? await tx.request.findFirst({
        where: { id: requestId, workspaceId: actor.workspaceId },
        select: { status: true, clientLogoKey: true, clientLogoBytes: true },
      }) : null;
      const workspace = !requestId ? await tx.workspace.findUnique({
        where: { id: actor.workspaceId }, select: { logoKey: true, logoBytes: true },
      }) : null;
      if (!request && !workspace) throw new DomainError('NOT_FOUND');
      if (request?.status === 'CLOSED') throw new DomainError('LINK_CLOSED');
      const size = preview?.webp.length ?? 0;
      const previousSize = request?.clientLogoBytes ?? workspace?.logoBytes ?? 0;
      await enforceQuota(tx, actor.workspaceId, size - previousSize);

      if (key && preview) await files.put(key, preview.webp);
      if (requestId) {
        await tx.request.update({ where: { id: requestId, workspaceId: actor.workspaceId }, data: { clientLogoKey: key, clientLogoBytes: size } });
      } else {
        await tx.workspace.update({ where: { id: actor.workspaceId }, data: { logoKey: key, logoBytes: size } });
      }
      return scheduleRemoval(tx, [request?.clientLogoKey ?? workspace?.logoKey ?? null]);
    }, { timeout: 30_000 });
    await removeQueued(files, removed);
  } catch (error) {
    if (key) {
      const [request, workspace] = await Promise.all([
        db.request.findFirst({ where: { workspaceId: actor.workspaceId, clientLogoKey: key }, select: { id: true } }),
        db.workspace.findFirst({ where: { id: actor.workspaceId, logoKey: key }, select: { id: true } }),
      ]);
      if (!request && !workspace) await files.remove(key).catch(() => log('error', 'storage.cleanup_failed'));
    }
    throw error;
  }
}

export async function readLogo(actor: Actor, inputId?: unknown, files: FileStorage = storage) {
  const requestId = inputId == null ? undefined : parse(idInput, inputId);
  assertCan(actor, requestId ? 'preview:read' : 'workspace:read', { workspaceId: actor.workspaceId, requestId });
  const key = await db.$transaction(async (tx) => {
    if (actor.kind === 'link') await assertFreshLink(tx, actor);
    if (requestId) {
      const row = await tx.request.findFirst({
        where: { AND: [requestScope(actor), { id: requestId }] }, select: { clientLogoKey: true },
      });
      return row?.clientLogoKey;
    }
    const workspace = await tx.workspace.findUnique({ where: { id: actor.workspaceId }, select: { logoKey: true } });
    return workspace?.logoKey;
  });
  const file = key && await files.get(key);
  if (!file) throw new DomainError('NOT_FOUND');
  return { stream: file.stream, headers: {
    'Content-Type': 'image/webp', 'Content-Length': String(file.size),
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store',
  } };
}

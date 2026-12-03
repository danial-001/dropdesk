import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Prisma } from '@/generated/prisma/client';
import { DomainError } from '@/domain/errors';
import { assertQuota, formatBytes, MiB } from '@/domain/limits';
import { transition, type FileType } from '@/domain/slots';
import { idInput, parse } from '@/domain/validation';
import { env } from '@/lib/env';
import { hashLinkToken, tokenInput } from '@/server/crypto/link-tokens';
import { db } from '@/server/db/client';
import { lockWorkspace, requestScope } from '@/server/db/scope';
import { cleanFileName, originalName } from '@/server/files/names';
import { sniff } from '@/server/files/sniff';
import { rasterPreview } from '@/server/files/thumbnails';
import { log } from '@/server/log';
import { assertCan, type Actor } from '@/server/policies';
import { storage } from '@/server/storage';
import { localSignature, validLocalSignature } from '@/server/storage/local';
import type { FileStorage } from '@/server/storage/types';
import { assertFreshLink } from './links';

const declarations = z.object({
  slotId: idInput,
  name: z.string().min(1).max(240),
  bytes: z.number().int().min(1).max(50 * MiB),
});
const versionResult = { id: true, number: true, detectedType: true } as const;

function owner(actor: Actor) {
  return actor.kind === 'link' ? { linkId: actor.linkId } : { userId: actor.userId };
}

async function uploadSlot(tx: Prisma.TransactionClient, actor: Actor, id: string) {
  const slot = await tx.slot.findFirst({
    where: { id, request: requestScope(actor) },
    include: { request: { select: { status: true } } },
  });
  if (!slot) throw new DomainError('NOT_FOUND');
  assertCan(actor, 'upload:write', { workspaceId: actor.workspaceId, requestId: slot.requestId });
  if (slot.request.status !== 'OPEN') throw new DomainError('LINK_CLOSED');
  transition(slot.state, 'upload');
  return slot;
}

function checkSize(size: number, limit: number) {
  if (size < 1 || size > limit) {
    throw new DomainError('FILE_SIZE', `That file is ${formatBytes(size)}. This slot allows up to ${formatBytes(limit)}.`);
  }
}

export async function enforceQuota(tx: Prisma.TransactionClient, workspaceId: string, incoming: number) {
  const [files, requests, workspace] = await Promise.all([
    tx.fileVersion.aggregate({ where: { slot: { request: { workspaceId } } }, _sum: { bytes: true, thumbnailBytes: true } }),
    tx.request.aggregate({ where: { workspaceId }, _sum: { clientLogoBytes: true } }),
    tx.workspace.findUnique({ where: { id: workspaceId }, select: { logoBytes: true } }),
  ]);
  const used = (files._sum.bytes ?? 0) + (files._sum.thumbnailBytes ?? 0) +
    (requests._sum.clientLogoBytes ?? 0) + (workspace?.logoBytes ?? 0);
  assertQuota(used, incoming, env.WORKSPACE_QUOTA_MB);
}

export async function readBytes(stream: ReadableStream<Uint8Array>, limit: number) {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(chunks, size);
      size += value.byteLength;
      checkSize(size, limit);
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export async function issueUpload(actor: Actor, input: unknown) {
  const { slotId, name, bytes } = parse(declarations, input);
  const pending = await db.$transaction(async (tx) => {
    await lockWorkspace(tx, actor.workspaceId);
    const now = new Date();
    const link = actor.kind === 'link' ? await assertFreshLink(tx, actor, now) : null;
    const slot = await uploadSlot(tx, actor, slotId);
    checkSize(bytes, slot.maxBytes);
    await enforceQuota(tx, actor.workspaceId, bytes);
    const id = randomUUID();
    return tx.pendingUpload.create({ data: {
      id, ...owner(actor), slotId, declaredName: originalName(name), declaredBytes: bytes,
      quarantineKey: `quarantine/${slot.requestId}/${slot.id}/${id}`,
      expiresAt: new Date(Math.min(now.getTime() + 15 * 60_000, link?.expiresAt.getTime() ?? Infinity)),
      createdAt: now,
    } });
  });
  return env.STORAGE_DRIVER === 'local'
    ? { driver: 'local' as const, id: pending.id, signature: localSignature(pending, env.CRON_SECRET) }
    : { driver: 'blob' as const, id: pending.id, pathname: pending.quarantineKey };
}

async function getPending(tx: Prisma.TransactionClient, actor: Actor, id: string) {
  const pending = await tx.pendingUpload.findFirst({
    where: { id, ...owner(actor), slot: { request: requestScope(actor) } },
  });
  if (!pending || pending.expiresAt <= new Date()) throw new DomainError('UPLOAD_EXPIRED');
  return pending;
}

export async function receiveLocalUpload(actor: Actor, inputId: unknown, signature: string | null, body: ReadableStream<Uint8Array> | null, files: FileStorage = storage) {
  if (env.STORAGE_DRIVER !== 'local') throw new DomainError('NOT_FOUND');
  const id = parse(idInput, inputId);
  if (!body) throw new DomainError('INVALID_INPUT');
  await db.$transaction(async (tx) => {
    await lockWorkspace(tx, actor.workspaceId);
    if (actor.kind === 'link') await assertFreshLink(tx, actor);
    const pending = await getPending(tx, actor, id);
    if (!validLocalSignature(pending, signature, env.CRON_SECRET)) throw new DomainError('UPLOAD_EXPIRED');
    await uploadSlot(tx, actor, pending.slotId);
    const bytes = await readBytes(body, pending.declaredBytes);
    if (bytes.length !== pending.declaredBytes) throw new DomainError('FILE_SIZE', 'The file size changed. Choose the file again.');
    if (actor.kind === 'link') await assertFreshLink(tx, actor);
    await files.put(pending.quarantineKey, bytes);
  }, { timeout: 120_000 });
}

export async function authorizeBlobUpload(actor: Actor, inputId: unknown, pathname: string) {
  const id = parse(idInput, inputId);
  return db.$transaction(async (tx) => {
    await lockWorkspace(tx, actor.workspaceId);
    if (actor.kind === 'link') await assertFreshLink(tx, actor);
    const pending = await getPending(tx, actor, id);
    await uploadSlot(tx, actor, pending.slotId);
    if (pending.quarantineKey !== pathname) throw new DomainError('NOT_FOUND');
    await enforceQuota(tx, actor.workspaceId, pending.declaredBytes);
    return {
      maximumSizeInBytes: pending.declaredBytes,
      allowedContentTypes: ['application/octet-stream'],
      validUntil: pending.expiresAt.getTime(),
      addRandomSuffix: false,
      allowOverwrite: false,
    };
  });
}

const descriptions: Partial<Record<FileType, string>> = { PNG: 'a PNG image', JPEG: 'a JPEG image', WEBP: 'a WebP image', PDF: 'a PDF', ZIP: 'a ZIP archive' };

function assertType(detected: FileType | null, allowed: readonly FileType[]): asserts detected is FileType {
  if (detected && allowed.includes(detected)) return;
  const found = detected ? `That file is ${descriptions[detected] ?? detected}.` : 'We couldn’t read that file type.';
  throw new DomainError('FILE_TYPE', `${found} This slot needs ${allowed.join(' or ')}.`);
}

async function removeQuietly(files: FileStorage, key: string) {
  try {
    await files.remove(key);
    return true;
  } catch {
    log('error', 'storage.cleanup_failed');
    return false;
  }
}

async function discardPending(id: string, where: Prisma.PendingUploadWhereInput, files: FileStorage) {
  const pending = await db.pendingUpload.findFirst({ where: { id, ...where }, select: { quarantineKey: true } });
  if (pending && await removeQuietly(files, pending.quarantineKey)) {
    await db.pendingUpload.deleteMany({ where: { id, ...where } });
  }
}

export async function discardClosedUpload(token: string, inputId: string, files: FileStorage = storage) {
  if (!tokenInput.safeParse(token).success || !idInput.safeParse(inputId).success) return;
  await discardPending(inputId, { link: { tokenHash: hashLinkToken(token) } }, files);
}

export async function finalizeUpload(
  actor: Actor,
  inputId: unknown,
  files: FileStorage = storage,
) {
  const id = parse(idInput, inputId);
  const staged: string[] = [];
  const owned = { ...owner(actor), slot: { request: requestScope(actor) } };
  let quarantine = '';
  try {
    const result = await db.$transaction(async (tx) => {
      await lockWorkspace(tx, actor.workspaceId);
      if (actor.kind === 'link') await assertFreshLink(tx, actor);
      const prior = await tx.fileVersion.findFirst({
        where: { id, slot: { request: requestScope(actor) }, ...(actor.kind === 'link' ? { linkId: actor.linkId } : { uploadedVia: 'MEMBER' }) },
        select: versionResult,
      });
      if (prior) return prior;
      const pending = await getPending(tx, actor, id);
      const slot = await uploadSlot(tx, actor, pending.slotId);
      await tx.$queryRaw`SELECT id FROM "Slot" WHERE id = ${slot.id}::uuid FOR UPDATE`;
      quarantine = pending.quarantineKey;
      const object = await files.get(quarantine);
      if (!object) throw new DomainError('UPLOAD_MISSING');
      if (object.size > slot.maxBytes || object.size !== pending.declaredBytes) {
        await object.stream.cancel();
        checkSize(object.size, slot.maxBytes);
        throw new DomainError('FILE_SIZE', 'The file size changed. Choose the file again.');
      }
      const bytes = await readBytes(object.stream, slot.maxBytes);
      if (bytes.length !== pending.declaredBytes) throw new DomainError('FILE_SIZE');
      const detected = await sniff(bytes, slot.allowedTypes);
      assertType(detected, slot.allowedTypes);
      const preview = await rasterPreview(bytes, detected);
      await enforceQuota(tx, actor.workspaceId, bytes.length + (preview?.webp.length ?? 0));
      const count = await tx.fileVersion.aggregate({ where: { slotId: slot.id }, _max: { number: true } });
      const number = (count._max.number ?? 0) + 1;
      const key = `files/${actor.workspaceId}/${slot.requestId}/${slot.id}/v${number}-${randomUUID()}`;
      const thumbnailKey = preview ? key + '.webp' : null;
      staged.push(key);
      await files.put(key, bytes);
      if (thumbnailKey && preview) {
        staged.push(thumbnailKey);
        await files.put(thumbnailKey, preview.webp);
      }
      if (actor.kind === 'link') await assertFreshLink(tx, actor);
      if (pending.expiresAt <= new Date()) throw new DomainError('UPLOAD_EXPIRED');

      const version = await tx.fileVersion.create({ data: {
        id, slotId: slot.id, number, storageKey: key, thumbnailKey, thumbnailBytes: preview?.webp.length ?? 0,
        originalName: pending.declaredName, cleanName: cleanFileName(slot.label, detected),
        detectedType: detected, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
        width: preview?.width, height: preview?.height,
        uploadedVia: actor.kind === 'link' ? 'LINK' : 'MEMBER',
        linkId: actor.kind === 'link' ? actor.linkId : null,
      }, select: versionResult });
      await tx.slot.update({
        where: { id: slot.id },
        data: { state: 'UPLOADED', currentVersionId: id, changeNote: null },
      });
      if (actor.kind === 'link') await tx.shareLink.update({ where: { id: actor.linkId }, data: { lastUsedAt: new Date() } });
      await tx.activity.create({ data: {
        workspaceId: actor.workspaceId, requestId: slot.requestId, slotId: slot.id, versionId: id,
        type: number === 1 ? 'UPLOADED' : 'REPLACED',
        actorLinkId: actor.kind === 'link' ? actor.linkId : null,
        actorUserId: actor.kind === 'member' ? actor.userId : null,
        data: { slot: slot.label, version: number },
      } });
      await tx.pendingUpload.delete({ where: { id } });
      return version;
    }, { timeout: 120_000 });
    if (quarantine) await removeQuietly(files, quarantine);
    return result;
  } catch (error) {
    try {
      const committed = staged.length ? await db.fileVersion.findFirst({
        where: { id, slot: { request: requestScope(actor) } }, select: { storageKey: true, thumbnailKey: true },
      }) : null;
      for (const key of staged) {
        if (key !== committed?.storageKey && key !== committed?.thumbnailKey) await removeQuietly(files, key);
      }
      await discardPending(id, owned, files);
    } catch {
      log('error', 'storage.cleanup_failed');
    }
    throw error;
  }
}
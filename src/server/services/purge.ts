import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { Prisma } from '@/generated/prisma/client';
import { DomainError } from '@/domain/errors';
import { dayMs } from '@/domain/limits';
import { parse } from '@/domain/validation';
import { env } from '@/lib/env';
import { db } from '@/server/db/client';
import { lockWorkspace } from '@/server/db/scope';
import { log } from '@/server/log';
import { assertCan, memberOnly, type Actor } from '@/server/policies';
import { storage } from '@/server/storage';
import type { FileStorage } from '@/server/storage/types';
import { removeQueued, scheduleRemoval } from './storage-cleanup';

async function requestKeys(tx: Prisma.TransactionClient, workspaceId: string, requestId?: string) {
  const scope = { workspaceId, id: requestId };
  const [requests, versions, pending] = await Promise.all([
    tx.request.findMany({ where: scope, select: { id: true, clientLogoKey: true } }),
    tx.fileVersion.findMany({
      where: { slot: { request: scope } },
      select: { storageKey: true, thumbnailKey: true },
    }),
    tx.pendingUpload.findMany({
      where: { slot: { request: scope } },
      select: { quarantineKey: true },
    }),
  ]);
  return {
    ids: requests.map(({ id }) => id),
    keys: [
      ...requests.map(({ clientLogoKey }) => clientLogoKey),
      ...versions.flatMap(({ storageKey, thumbnailKey }) => [storageKey, thumbnailKey]),
      ...pending.map(({ quarantineKey }) => quarantineKey),
    ],
  };
}

export async function deleteWorkspace(actor: Actor, input: unknown, files: FileStorage = storage) {
  await purgeWorkspace(actor, input, files);
}

export async function replaceWorkspace(actor: Actor, confirmation: unknown, name: unknown, files: FileStorage = storage) {
  return purgeWorkspace(actor, confirmation, files, { name });
}

async function purgeWorkspace(actor: Actor, input: unknown, files: FileStorage, replacement?: { name: unknown }) {
  memberOnly(actor);
  assertCan(actor, 'workspace:write', { workspaceId: actor.workspaceId });
  const confirmation = parse(z.string().min(1).max(80), input);
  const replacementName = replacement && parse(z.string().trim().min(1).max(80), replacement.name);
  const { queued, workspaceId } = await db.$transaction(
    async (tx) => {
      await lockWorkspace(tx, actor.workspaceId);
      const workspace = await tx.workspace.findFirst({
        where: { id: actor.workspaceId, memberships: { some: { userId: actor.userId, role: 'OWNER' } } },
        select: { name: true, logoKey: true },
      });
      if (!workspace) throw new DomainError('NOT_FOUND');
      if (workspace.name !== confirmation)
        throw new DomainError('INVALID_INPUT', 'Type the workspace name exactly.');
      const { keys, ids } = await requestKeys(tx, actor.workspaceId);
      const prefixes = [
        `files/${actor.workspaceId}/`,
        `logos/${actor.workspaceId}/`,
        ...ids.map((id) => `quarantine/${id}/`),
      ];
      for (const prefix of prefixes) {
        for await (const file of files.list(prefix)) keys.push(file.key);
      }
      const queued = await scheduleRemoval(tx, [workspace.logoKey, ...keys]);
      await tx.$executeRaw`SET LOCAL dropdesk.purge = 'on'`;
      const scope = { request: { workspaceId: actor.workspaceId } };
      await tx.activity.deleteMany({ where: { workspaceId: actor.workspaceId } });
      await tx.slot.updateMany({
        where: scope,
        data: {
          state: 'MISSING',
          currentVersionId: null,
          acceptedVersionId: null,
          reviewedVersionId: null,
          changeNote: null,
        },
      });
      await tx.fileVersion.deleteMany({ where: { slot: scope } });
      await tx.workspace.delete({ where: { id: actor.workspaceId } });
      if (replacementName) {
        const replacement = await tx.workspace.create({
          data: {
            name: replacementName,
            memberships: { create: { userId: actor.userId, role: 'OWNER' } },
          },
          select: { id: true },
        });
        return { queued, workspaceId: replacement.id };
      }
      await tx.user.deleteMany({ where: { id: actor.userId, memberships: { none: {} } } });
      return { queued, workspaceId: actor.workspaceId };
    },
    { timeout: 60_000 },
  );
  await removeQueued(files, queued);
  return workspaceId;
}

async function expireLinks(now: Date) {
  const links = await db.shareLink.findMany({
    where: { expiresAt: { lte: now }, expirationLoggedAt: null },
    select: { id: true, requestId: true, request: { select: { workspaceId: true } } },
    take: 250,
  });
  for (const { id, requestId, request } of links) {
    await db.$transaction(async (tx) => {
      const link = await tx.shareLink.findFirst({
        where: { id, request: { workspaceId: request.workspaceId }, expirationLoggedAt: null },
        select: { expiresAt: true, revokedAt: true },
      });
      if (!link || link.expiresAt > now) return;
      const updated = await tx.shareLink.updateMany({
        where: {
          id,
          request: { workspaceId: request.workspaceId },
          expirationLoggedAt: null,
          expiresAt: { lte: now },
        },
        data: { expirationLoggedAt: now },
      });
      if (updated.count && (!link.revokedAt || link.revokedAt >= link.expiresAt)) {
        await tx.activity.create({
          data: {
            workspaceId: request.workspaceId,
            requestId,
            type: 'LINK_EXPIRED',
            data: { linkId: id },
          },
        });
      }
    });
  }
}

async function applyRetention(now: Date) {
  const cutoff = new Date(now.getTime() - env.RETENTION_DAYS * dayMs);
  const candidates = await db.request.findMany({
    where: {
      status: 'CLOSED',
      closedAt: { lte: cutoff },
      OR: [{ clientLogoKey: { not: null } }, { slots: { some: { versions: { some: {} } } } }],
    },
    select: { id: true, workspaceId: true },
    take: 100,
  });
  for (const { id, workspaceId } of candidates) {
    await db.$transaction(async (tx) => {
      if (!(await tx.workspace.findUnique({ where: { id: workspaceId }, select: { id: true } })))
        return;
      await lockWorkspace(tx, workspaceId);
      const current = await tx.request.findFirst({
        where: { id, workspaceId, status: 'CLOSED', closedAt: { lte: cutoff } },
        select: { id: true },
      });
      if (!current) return;
      const { keys } = await requestKeys(tx, workspaceId, id);
      await scheduleRemoval(tx, keys);
      const scope = { requestId: id, request: { workspaceId } };
      await tx.$executeRaw`SET LOCAL dropdesk.purge = 'on'`;
      await tx.slot.updateMany({
        where: scope,
        data: {
          state: 'MISSING',
          currentVersionId: null,
          acceptedVersionId: null,
          reviewedVersionId: null,
          changeNote: null,
        },
      });
      await tx.fileVersion.deleteMany({ where: { slot: scope } });
      await tx.pendingUpload.deleteMany({ where: { slot: scope } });
      await tx.request.update({
        where: { id, workspaceId },
        data: { clientLogoKey: null, clientLogoBytes: 0 },
      });
    });
  }
}

async function clearAbandoned(files: FileStorage, cutoff: Date) {
  const pending = await db.pendingUpload.findMany({
    where: { createdAt: { lt: cutoff } },
    select: {
      id: true,
      quarantineKey: true,
      slot: { select: { request: { select: { workspaceId: true } } } },
    },
    take: 300,
  });
  await db.$transaction(async (tx) => {
    await scheduleRemoval(
      tx,
      pending.map(({ quarantineKey }) => quarantineKey),
    );
    for (const entry of pending) {
      await tx.pendingUpload.deleteMany({
        where: {
          id: entry.id,
          slot: { request: { workspaceId: entry.slot.request.workspaceId } },
          createdAt: { lt: cutoff },
        },
      });
    }
  });
  for await (const { key, modifiedAt } of files.list('quarantine/')) {
    if (modifiedAt >= cutoff) continue;
    const tracked = await db.pendingUpload.findUnique({
      where: { quarantineKey: key },
      select: { id: true },
    });
    if (!tracked) await files.remove(key).catch(() => log('error', 'storage.cleanup_failed'));
  }
}

export async function sweep(secret: string | null, files: FileStorage = storage, now = new Date()) {
  const expected = Buffer.from(env.CRON_SECRET);
  const given = Buffer.from(secret ?? '');
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    throw new DomainError('NOT_FOUND');
  await clearAbandoned(files, new Date(now.getTime() - 3_600_000));
  await expireLinks(now);
  await applyRetention(now);
  await removeQueued(files);
  await db.rateBucket.deleteMany({
    where: { windowStart: { lt: new Date(now.getTime() - dayMs) } },
  });
  log('info', 'sweep.finished');
}

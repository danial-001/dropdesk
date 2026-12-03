import { randomUUID } from 'node:crypto';
import type { Prisma } from '@/generated/prisma/client';
import { DomainError } from '@/domain/errors';
import { expiresAfter, isLinkOpen } from '@/domain/dates';
import { idInput, parse } from '@/domain/validation';
import { env } from '@/lib/env';
import { db } from '@/server/db/client';
import { lockWorkspace, requestScope } from '@/server/db/scope';
import { decryptLinkToken, encryptLinkToken, generateLinkToken, hashLinkToken, matchesTokenHash, tokenInput } from '@/server/crypto/link-tokens';
import { assertCan, memberOnly, type Actor, type LinkActor } from '@/server/policies';
import { bucketKey, rateBucket } from './rate';

export async function resolve(token: string, ip: string, now = new Date()): Promise<LinkActor> {
  const key = bucketKey('link', ip);
  const parsed = tokenInput.safeParse(token);
  const window = 10 * 60_000;
  const existing = await db.rateBucket.findUnique({ where: { key }, select: { count: true, windowStart: true } });
  if (existing && existing.count >= 30 && now.getTime() - existing.windowStart.getTime() < window) {
    throw new DomainError('THROTTLED');
  }
  const hash = parsed.success ? hashLinkToken(parsed.data) : '';
  const link = hash ? await db.shareLink.findUnique({
    where: { tokenHash: hash },
    select: { id: true, requestId: true, tokenHash: true, expiresAt: true, revokedAt: true, request: { select: { workspaceId: true, status: true } } },
  }) : null;
  if (link && matchesTokenHash(link.tokenHash, hash) && isLinkOpen(link, now) && link.request.status === 'OPEN') {
    return { kind: 'link', linkId: link.id, requestId: link.requestId, workspaceId: link.request.workspaceId };
  }
  const throttled = await db.$transaction(async (tx) => {
    const bucket = await rateBucket(tx, key, now, window);
    if (bucket.count >= 30) return true;
    await bucket.addFailure();
    return false;
  });
  throw new DomainError(throttled ? 'THROTTLED' : 'LINK_CLOSED');
}

export async function assertFreshLink(tx: Prisma.TransactionClient, actor: LinkActor, now = new Date()) {
  const link = await tx.shareLink.findFirst({
    where: { id: actor.linkId, requestId: actor.requestId, request: { workspaceId: actor.workspaceId, status: 'OPEN' } },
    select: { expiresAt: true, revokedAt: true },
  });
  if (!link || !isLinkOpen(link, now)) throw new DomainError('LINK_CLOSED');
  return link;
}

async function openRequest(tx: Prisma.TransactionClient, actor: Actor, requestId: string) {
  const request = await tx.request.findFirst({
    where: { ...requestScope(actor), id: requestId }, select: { id: true, status: true },
  });
  if (!request) throw new DomainError('NOT_FOUND');
  if (request.status !== 'OPEN') throw new DomainError('LINK_CLOSED');
}

export async function revokeActiveLinks(tx: Prisma.TransactionClient, actor: Actor, requestId: string, now: Date) {
  memberOnly(actor);
  assertCan(actor, 'share:write', { workspaceId: actor.workspaceId, requestId });
  const links = await tx.shareLink.findMany({
    where: { requestId, revokedAt: null, request: { workspaceId: actor.workspaceId } },
    select: { id: true },
  });
  for (const link of links) {
    await tx.shareLink.update({ where: { id: link.id }, data: { revokedAt: now } });
    await tx.activity.create({ data: {
      workspaceId: actor.workspaceId, requestId, type: 'LINK_REVOKED',
      actorUserId: actor.userId, data: { linkId: link.id },
    } });
  }
}

export async function createLink(actor: Actor, inputId: unknown, days: number, now = new Date()) {
  memberOnly(actor);
  const requestId = parse(idInput, inputId);
  assertCan(actor, 'share:write', { workspaceId: actor.workspaceId, requestId });
  const expiresAt = expiresAfter(now, days);
  const id = randomUUID();
  const token = generateLinkToken();
  await db.$transaction(async (tx) => {
    await lockWorkspace(tx, actor.workspaceId);
    await openRequest(tx, actor, requestId);
    await revokeActiveLinks(tx, actor, requestId, now);
    await tx.shareLink.create({ data: {
      id, requestId, createdById: actor.userId, createdAt: now, expiresAt,
      tokenHash: hashLinkToken(token), tokenCiphertext: encryptLinkToken(token, env.LINK_TOKEN_KEY, id),
    } });
    await tx.activity.create({ data: {
      workspaceId: actor.workspaceId, requestId, type: 'LINK_CREATED', actorUserId: actor.userId,
    } });
  });
  return { token, expiresAt };
}

export async function currentLink(actor: Actor, inputId: unknown, now = new Date()) {
  memberOnly(actor);
  const requestId = parse(idInput, inputId);
  assertCan(actor, 'share:write', { workspaceId: actor.workspaceId, requestId });
  const request = await db.request.findFirst({
    where: { ...requestScope(actor), id: requestId },
    select: { links: {
      where: { revokedAt: null }, take: 1,
      select: { id: true, expiresAt: true, revokedAt: true, tokenCiphertext: true },
    } },
  });
  if (!request) throw new DomainError('NOT_FOUND');
  const link = request.links[0];
  if (!link) return null;
  return {
    expiresAt: link.expiresAt,
    token: isLinkOpen(link, now) ? decryptLinkToken(link.tokenCiphertext, env.LINK_TOKEN_KEY, link.id) : null,
  };
}

export async function extendLink(actor: Actor, inputId: unknown, days: number, now = new Date()) {
  memberOnly(actor);
  const requestId = parse(idInput, inputId);
  assertCan(actor, 'share:write', { workspaceId: actor.workspaceId, requestId });
  const expiresAt = expiresAfter(now, days);
  return db.$transaction(async (tx) => {
    await lockWorkspace(tx, actor.workspaceId);
    await openRequest(tx, actor, requestId);
    const link = await tx.shareLink.findFirst({
      where: { requestId, request: { workspaceId: actor.workspaceId }, revokedAt: null, expiresAt: { gt: now } },
      select: { id: true, expiresAt: true },
    });
    if (!link) throw new DomainError('LINK_CLOSED');
    if (expiresAt <= link.expiresAt) throw new DomainError('INVALID_INPUT', 'Choose a date later than the current expiry.');
    await tx.shareLink.update({ where: { id: link.id }, data: { expiresAt } });
    await tx.activity.create({ data: {
      workspaceId: actor.workspaceId, requestId, type: 'LINK_EXTENDED', actorUserId: actor.userId,
    } });
    return { expiresAt };
  });
}

export async function revokeLink(actor: Actor, inputId: unknown, now = new Date()) {
  memberOnly(actor);
  const requestId = parse(idInput, inputId);
  assertCan(actor, 'share:write', { workspaceId: actor.workspaceId, requestId });
  await db.$transaction(async (tx) => {
    await lockWorkspace(tx, actor.workspaceId);
    await openRequest(tx, actor, requestId);
    await revokeActiveLinks(tx, actor, requestId, now);
  });
}
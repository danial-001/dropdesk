import { randomUUID } from 'node:crypto';
import type { Prisma } from '@/generated/prisma/client';
import { DomainError } from '@/domain/errors';
import { assertOpenLimit } from '@/domain/limits';
import { idInput, parse, requestInput } from '@/domain/validation';
import { env } from '@/lib/env';
import { db } from '@/server/db/client';
import { lockWorkspace, requestScope } from '@/server/db/scope';
import { assertCan, memberOnly, type Actor } from '@/server/policies';
import { z } from 'zod';
import { assertFreshLink, revokeActiveLinks } from './links';

const summary = {
  id: true, title: true, clientName: true, contactName: true, message: true, brandColor: true,
  clientLogoKey: true, dueAt: true, status: true, closedAt: true, createdAt: true,
  links: { where: { revokedAt: null }, select: { expiresAt: true }, take: 1 },
} as const satisfies Prisma.RequestSelect;
const publicVersion = {
  id: true, number: true, originalName: true, detectedType: true, bytes: true,
  width: true, height: true, createdAt: true, thumbnailKey: true,
} as const satisfies Prisma.FileVersionSelect;
const slots = {
  orderBy: { position: 'asc' },
  include: { currentVersion: { select: publicVersion } },
} as const satisfies Prisma.SlotFindManyArgs;

const filters = z.object({
  state: z.enum(['OPEN', 'CLOSED']).default('OPEN'),
  search: z.string().trim().max(120).default(''),
});

export async function listRequests(actor: Actor, input: unknown = {}) {
  assertCan(actor, 'request:list', { workspaceId: actor.workspaceId });
  const { state, search } = parse(filters, input);
  return db.request.findMany({
    where: {
      workspaceId: actor.workspaceId, status: state,
      ...(search ? { OR: [
        { clientName: { contains: search, mode: 'insensitive' } },
        { title: { contains: search, mode: 'insensitive' } },
      ] } : {}),
    },
    select: { ...summary, slots: { select: { state: true } } },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getRequest(actor: Actor, inputId: unknown) {
  const requestId = parse(idInput, inputId);
  assertCan(actor, 'request:read', { workspaceId: actor.workspaceId, requestId });
  const request = await db.$transaction(async (tx) => {
    if (actor.kind === 'link') await assertFreshLink(tx, actor);
    return tx.request.findFirst({
      where: { AND: [requestScope(actor), { id: requestId }] },
      select: { ...summary, slots },
    });
  });
  if (!request) throw new DomainError('NOT_FOUND');
  return request;
}

export async function createRequest(actor: Actor, input: unknown) {
  memberOnly(actor);
  assertCan(actor, 'request:write', { workspaceId: actor.workspaceId });
  const { slots: definitions, dueDate, ...fields } = parse(requestInput, input);
  if (definitions.some((slot) => slot.id)) throw new DomainError('INVALID_INPUT');
  return db.$transaction(async (tx) => {
    await lockWorkspace(tx, actor.workspaceId);
    const open = await tx.request.count({ where: { workspaceId: actor.workspaceId, status: 'OPEN' } });
    assertOpenLimit(open, env.MAX_OPEN_REQUESTS);
    return tx.request.create({
      data: {
        ...fields, workspaceId: actor.workspaceId, createdById: actor.userId,
        dueAt: dueDate ? new Date(dueDate) : null,
        slots: { create: definitions.map((slot, position) => ({ ...slot, id: randomUUID(), position })) },
      },
      select: { id: true },
    });
  });
}

export async function editRequest(actor: Actor, inputId: unknown, input: unknown) {
  memberOnly(actor);
  const requestId = parse(idInput, inputId);
  assertCan(actor, 'request:write', { workspaceId: actor.workspaceId, requestId });
  const { slots: definitions, dueDate, ...fields } = parse(requestInput, input);
  return db.$transaction(async (tx) => {
    await lockWorkspace(tx, actor.workspaceId);
    const current = await tx.request.findFirst({
      where: { id: requestId, workspaceId: actor.workspaceId }, include: { slots: true },
    });
    if (!current) throw new DomainError('NOT_FOUND');
    if (current.status !== 'OPEN') throw new DomainError('LINK_CLOSED');
    const byId = new Map(current.slots.map((slot) => [slot.id, slot]));
    const seen = new Set(definitions.flatMap(({ id }) => id ? [id] : []));
    for (const slot of current.slots) {
      if (seen.has(slot.id)) continue;
      if (slot.state !== 'MISSING') throw new DomainError('SLOT_LOCKED', 'Keep slots that already have a file.');
      await tx.slot.delete({ where: { id: slot.id } });
    }
    for (const [position, slot] of definitions.entries()) {
      const { id, ...data } = slot;
      if (!id) {
        await tx.slot.create({ data: { ...data, id: randomUUID(), position, requestId } });
        continue;
      }
      const previous = byId.get(id);
      if (!previous) throw new DomainError('NOT_FOUND');
      if (previous.state !== 'MISSING' && (
        previous.kind !== data.kind || previous.maxBytes !== data.maxBytes ||
        previous.allowedTypes.join(',') !== data.allowedTypes.join(',')
      )) {
        throw new DomainError('SLOT_LOCKED', 'Keep the type and size settings for slots with a file.');
      }
      await tx.slot.update({ where: { id }, data: { ...data, position } });
    }
    return tx.request.update({
      where: { id: requestId, workspaceId: actor.workspaceId },
      data: { ...fields, dueAt: dueDate ? new Date(dueDate) : null },
      select: { id: true },
    });
  });
}

export async function changeRequestStatus(actor: Actor, inputId: unknown, inputStatus: unknown, now = new Date()) {
  memberOnly(actor);
  const requestId = parse(idInput, inputId);
  const status = parse(z.enum(['OPEN', 'CLOSED']), inputStatus);
  assertCan(actor, 'request:write', { workspaceId: actor.workspaceId, requestId });
  await db.$transaction(async (tx) => {
    await lockWorkspace(tx, actor.workspaceId);
    const request = await tx.request.findFirst({
      where: { id: requestId, workspaceId: actor.workspaceId }, select: { status: true },
    });
    if (!request) throw new DomainError('NOT_FOUND');
    if (status === request.status) return;
    if (status === 'OPEN') {
      const open = await tx.request.count({ where: { workspaceId: actor.workspaceId, status: 'OPEN' } });
      assertOpenLimit(open, env.MAX_OPEN_REQUESTS);
    } else {
      await revokeActiveLinks(tx, actor, requestId, now);
    }
    await tx.request.update({
      where: { id: requestId, workspaceId: actor.workspaceId },
      data: { status, closedAt: status === 'CLOSED' ? now : null },
    });
    await tx.activity.create({ data: {
      workspaceId: actor.workspaceId, requestId, actorUserId: actor.userId,
      type: status === 'CLOSED' ? 'REQUEST_CLOSED' : 'REQUEST_REOPENED',
    } });
  });
}
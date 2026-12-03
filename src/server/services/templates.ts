import { z } from 'zod';
import { DomainError } from '@/domain/errors';
import { idInput, parse } from '@/domain/validation';
import { db } from '@/server/db/client';
import { lockWorkspace } from '@/server/db/scope';
import { assertCan, type Actor } from '@/server/policies';

const includeSlots = {
  slots: { orderBy: { position: 'asc' as const }, select: {
    label: true, hint: true, kind: true, allowedTypes: true, maxBytes: true, required: true,
  } },
};

export function listTemplates(actor: Actor) {
  assertCan(actor, 'template:read', { workspaceId: actor.workspaceId });
  return db.template.findMany({
    where: { OR: [{ workspaceId: null }, { workspaceId: actor.workspaceId }] },
    orderBy: [{ systemKey: 'asc' }, { name: 'asc' }],
    include: includeSlots,
  });
}

export async function saveTemplate(actor: Actor, inputId: unknown, inputName: unknown) {
  const requestId = parse(idInput, inputId);
  const name = parse(z.string().trim().min(1).max(80), inputName);
  assertCan(actor, 'template:write', { workspaceId: actor.workspaceId, requestId });
  return db.$transaction(async (tx) => {
    await lockWorkspace(tx, actor.workspaceId);
    const request = await tx.request.findFirst({
      where: { id: requestId, workspaceId: actor.workspaceId }, select: includeSlots,
    });
    if (!request) throw new DomainError('NOT_FOUND');
    return tx.template.create({ data: {
      name, description: 'Saved from a workspace request.', workspaceId: actor.workspaceId,
      slots: { create: request.slots.map((slot, position) => ({ ...slot, position })) },
    }, select: { id: true } });
  });
}
import { z } from 'zod';
import { DomainError } from '@/domain/errors';
import { idInput, parse } from '@/domain/validation';
import { db } from '@/server/db/client';
import { lockWorkspace } from '@/server/db/scope';
import { assertCan, memberOnly, type Actor } from '@/server/policies';

export class ReviewConflict extends DomainError {
  constructor(readonly number: number | undefined) {
    super('STALE_VERSION');
  }
}

export async function getReviewHistory(actor: Actor, inputId: unknown) {
  const id = parse(idInput, inputId);
  assertCan(actor, 'review:read', { workspaceId: actor.workspaceId });
  const slot = await db.slot.findFirst({
    where: { id, request: { workspaceId: actor.workspaceId } },
    select: {
      versions: {
        select: {
          id: true,
          number: true,
          originalName: true,
          bytes: true,
          detectedType: true,
          width: true,
          height: true,
          createdAt: true,
          thumbnailKey: true,
        },
        orderBy: { number: 'desc' },
      },
    },
  });
  if (!slot) throw new DomainError('NOT_FOUND');
  const change = await db.activity.findFirst({
    where: { workspaceId: actor.workspaceId, slotId: id, type: 'CHANGES_REQUESTED' },
    orderBy: { createdAt: 'desc' },
    select: { data: true },
  });
  const data = change?.data;
  const lastNote =
    data && typeof data === 'object' && 'note' in data && typeof data.note === 'string'
      ? data.note
      : null;
  return { versions: slot.versions, lastNote };
}

const decision = z.discriminatedUnion('action', [
  z.object({ action: z.literal('accept'), slotId: idInput, versionId: idInput }),
  z.object({
    action: z.literal('requestChanges'),
    slotId: idInput,
    versionId: idInput,
    note: z.string().trim().min(1).max(1600),
  }),
]);

export async function reviewFile(actor: Actor, input: unknown) {
  memberOnly(actor);
  const data = parse(decision, input);
  assertCan(actor, 'review:write', { workspaceId: actor.workspaceId });
  const isAccepted = data.action === 'accept';
  return db.$transaction(async (tx) => {
    await lockWorkspace(tx, actor.workspaceId);
    const scope = { id: data.slotId, request: { workspaceId: actor.workspaceId } };
    const slot = await tx.slot.findFirst({
      where: scope,
      select: { requestId: true, label: true, request: { select: { status: true } } },
    });
    if (!slot) throw new DomainError('NOT_FOUND');
    if (slot.request.status !== 'OPEN') throw new DomainError('LINK_CLOSED');
    const result = await tx.slot.updateMany({
      where: { ...scope, state: 'UPLOADED', currentVersionId: data.versionId },
      data:
        data.action === 'accept'
          ? {
              state: 'ACCEPTED',
              acceptedVersionId: data.versionId,
              reviewedVersionId: data.versionId,
            }
          : {
              state: 'NEEDS_CHANGES',
              changeNote: data.note,
              reviewedVersionId: data.versionId,
            },
    });
    if (!result.count) {
      const current = await tx.slot.findFirst({
        where: scope,
        select: { currentVersionId: true, currentVersion: { select: { number: true } } },
      });
      if (current?.currentVersionId === data.versionId) throw new DomainError('ALREADY_REVIEWED');
      throw new ReviewConflict(current?.currentVersion?.number);
    }
    await tx.activity.create({
      data: {
        workspaceId: actor.workspaceId,
        requestId: slot.requestId,
        slotId: data.slotId,
        versionId: data.versionId,
        actorUserId: actor.userId,
        type: isAccepted ? 'ACCEPTED' : 'CHANGES_REQUESTED',
        data: {
          slot: slot.label,
          ...(data.action === 'requestChanges' ? { note: data.note } : {}),
        },
      },
    });
    return { requestId: slot.requestId };
  });
}

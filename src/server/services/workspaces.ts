import { z } from 'zod';
import { DomainError } from '@/domain/errors';
import { parse } from '@/domain/validation';
import { db } from '@/server/db/client';
import { lockWorkspace } from '@/server/db/scope';
import { assertCan, memberOnly, type Actor } from '@/server/policies';

export async function getWorkspace(actor: Actor) {
  memberOnly(actor);
  assertCan(actor, 'workspace:read', { workspaceId: actor.workspaceId });
  const workspace = await db.workspace.findFirst({
    where: { id: actor.workspaceId, memberships: { some: { userId: actor.userId } } },
    select: {
      name: true,
      logoKey: true,
      memberships: { where: { userId: actor.userId }, select: { user: { select: { name: true } } } },
    },
  });
  if (!workspace) throw new DomainError('NOT_FOUND');
  return { name: workspace.name, logoKey: workspace.logoKey, userName: workspace.memberships[0].user.name };
}

export async function renameWorkspace(actor: Actor, input: unknown) {
  memberOnly(actor);
  assertCan(actor, 'workspace:write', { workspaceId: actor.workspaceId });
  const name = parse(z.string().trim().min(1).max(80), input);
  await db.$transaction(async (tx) => {
    await lockWorkspace(tx, actor.workspaceId);
    await tx.workspace.update({ where: { id: actor.workspaceId }, data: { name } });
  });
}